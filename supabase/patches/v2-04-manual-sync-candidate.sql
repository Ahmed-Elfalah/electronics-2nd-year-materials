-- Disposable only. Install after v2-04-drive-sync-candidate.sql.
begin;
create table v2_sync_private.requests (
 id uuid primary key default gen_random_uuid(),
 scope_key text not null references v2_sync_private.scope_terms(scope_key),
 generation bigint not null,
 actor uuid not null,
 requested_at timestamptz not null default clock_timestamp(),
 deadline timestamptz not null default clock_timestamp()+interval '5 minutes',
 state text not null default 'queued' check(state in ('queued','running','failed','complete','partial','expired')),
 token uuid,
 ended_at timestamptz
);
alter table v2_sync_private.requests enable row level security;
revoke all on v2_sync_private.requests from public,anon,authenticated,service_role;
create unique index one_active_scan on v2_sync_private.requests(scope_key) where state in ('queued','running');
create index latest_request on v2_sync_private.requests(scope_key,requested_at desc);

create or replace function public.v2_list_drive_review_scopes() returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
 if v2_upload_private.current_actor() is null then raise exception using errcode='42501',message='Admin required';end if;
 return (select coalesce(jsonb_agg(jsonb_build_object('scope_key',s.scope_key,'generation',s.generation,
   'snapshot_id',n.id,'captured_at',n.captured_at,'complete',n.complete,
   'manual',case when t.term_key is null then null
     when j.state in ('queued','running') and j.deadline<=now() then 'expired'
     else coalesce(j.state,'idle') end) order by s.scope_key),'[]'::jsonb)
 from v2_sync_private.scopes s left join v2_sync_private.scope_terms t using(scope_key)
 left join v2_sync_private.snapshots n on n.scope_key=s.scope_key and n.generation=s.generation
 left join lateral (select * from v2_sync_private.requests r where r.scope_key=s.scope_key
   and (r.generation=s.generation or r.id=n.id) order by requested_at desc limit 1) j on true);
end $$;

create function public.v2_request_drive_scan(p_scope text,p_generation bigint) returns jsonb
language plpgsql security definer set search_path='' as $$
declare a uuid:=v2_upload_private.current_actor(); j v2_sync_private.requests%rowtype;
begin
 if a is null then raise exception using errcode='42501',message='Admin required';end if;
 perform 1 from v2_sync_private.scopes s join v2_sync_private.scope_terms t using(scope_key)
 where s.scope_key=p_scope and s.generation=p_generation for update of s;
 if not found then raise exception using errcode='40001',message='Refresh scope';end if;
 update v2_sync_private.requests set state='expired',ended_at=clock_timestamp(),token=null
 where scope_key=p_scope and state in ('queued','running') and (deadline<=clock_timestamp() or generation<>p_generation);
 select * into j from v2_sync_private.requests where scope_key=p_scope and state in ('queued','running');
 if not found then
   insert into v2_sync_private.requests(scope_key,generation,actor) values(p_scope,p_generation,a) returning * into j;
 end if;
 return jsonb_build_object('id',j.id,'state',j.state);
end $$;

create function public.v2_claim_drive_scan(p_scope text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare j v2_sync_private.requests%rowtype;
begin
 update v2_sync_private.requests r set state='running',token=gen_random_uuid()
 from v2_sync_private.scopes s where s.scope_key=p_scope and r.scope_key=s.scope_key
 and r.generation=s.generation and r.state='queued' and r.deadline>clock_timestamp()
 returning r.* into j;
 if not found then return null;end if;
 return jsonb_build_object('id',j.id,'token',j.token);
end $$;

-- Only the worker holding the live claim can atomically record and finish.
create function public.v2_finish_drive_scan(p_scope text,p_id uuid,p_token uuid,p_payload jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare j v2_sync_private.requests%rowtype; g bigint; receipt jsonb; outcome text:='failed';
begin
 select generation into g from v2_sync_private.scopes where scope_key=p_scope for update;
 select * into j from v2_sync_private.requests where id=p_id and scope_key=p_scope for update;
 if not found or j.state<>'running' or p_token is null or j.token is distinct from p_token
 or j.generation<>g or j.deadline<=clock_timestamp()
 then raise exception using errcode='40001',message='Claim expired';end if;
 if p_payload is not null then
   receipt:=public.v2_commit_drive_scan(j.id,j.scope_key,(p_payload->>'p_captured_at')::timestamptz,
     p_payload->>'p_baseline_ref',p_payload->'p_inventory',p_payload->'p_baseline',
     p_payload->'p_proposals',p_payload->>'p_fingerprint');
   outcome:=case when (receipt->>'complete')::boolean then 'complete' else 'partial' end;
 end if;
 update v2_sync_private.requests set state=outcome,token=null,ended_at=clock_timestamp() where id=j.id;
 return jsonb_build_object('state',outcome,'receipt',receipt);
end $$;

-- A staged approval is tied to one immutable proposal revision. Never apply content.
alter table v2_sync_private.proposals drop constraint proposals_decision_check;
alter table v2_sync_private.proposals add constraint proposals_decision_check
 check(decision in ('pending','reviewed','deferred','approved'));
create function public.v2_approve_drive_proposal(p_snapshot uuid,p_proposal bigint,p_revision integer)
returns jsonb language plpgsql security definer set search_path='' as $$
declare a uuid:=v2_upload_private.current_actor(); n v2_sync_private.snapshots%rowtype; ctx jsonb; expected text;
begin
 if a is null then raise exception using errcode='42501',message='Admin required';end if;
 select x.* into n from v2_sync_private.snapshots x join v2_sync_private.scopes s
 on s.scope_key=x.scope_key and s.generation=x.generation where x.id=p_snapshot and x.complete for update of s;
 if not found then raise exception using errcode='40001',message='Complete current scan required';end if;
 ctx:=public.v2_drive_sync_context(n.scope_key);
 expected:=encode(sha256(convert_to(jsonb_build_array(n.scope_key,n.root_id,ctx->>'term',
   n.generation-1,ctx->'resources')::text,'UTF8')),'hex');
 if n.inventory->>'mappingFingerprint' is distinct from expected or ctx->>'rootId' is distinct from n.root_id
 or exists(select 1 from v2_sync_private.requests where scope_key=n.scope_key and generation=n.generation
   and state in ('queued','running','expired','failed'))
 then raise exception using errcode='40001',message='Fresh scan required';end if;
 update v2_sync_private.proposals set decision='approved',revision=revision+1
 where id=p_proposal and snapshot_id=n.id and revision=p_revision and decision='reviewed';
 if not found then raise exception using errcode='40001',message='Reviewed revision required';end if;
 insert into v2_sync_private.audit(proposal_id,actor_id,prior_decision,next_decision,revision)
 values(p_proposal,a,'reviewed','approved',p_revision+1);
 return jsonb_build_object('id',p_proposal::text,'decision','approved','revision',p_revision+1);
end $$;

revoke all on function public.v2_request_drive_scan(text,bigint),public.v2_approve_drive_proposal(uuid,bigint,integer),
 public.v2_claim_drive_scan(text),public.v2_finish_drive_scan(text,uuid,uuid,jsonb)
 from public,anon,authenticated,service_role;
grant execute on function public.v2_request_drive_scan(text,bigint),public.v2_approve_drive_proposal(uuid,bigint,integer) to authenticated;
grant execute on function public.v2_claim_drive_scan(text),public.v2_finish_drive_scan(text,uuid,uuid,jsonb) to service_role;
commit;
