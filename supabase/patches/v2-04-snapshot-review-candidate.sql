-- Candidate only. Review evidence, not an import/publish/delete API.
begin;
set local lock_timeout='3s';
set local statement_timeout='20s';
create schema v2_sync_private;
revoke all on schema v2_sync_private from public,anon,authenticated,service_role;
-- Operator-reviewed configuration only. No root seeded automatically.
create table v2_sync_private.scopes(
 scope_key text primary key check(scope_key ~ '^[a-z0-9][a-z0-9_-]{0,79}$'),
 root_id text not null unique check(root_id ~ '^[A-Za-z0-9_-]{10,150}$'),
 generation bigint not null default 0
);
create table v2_sync_private.snapshots(
 id uuid primary key,
 scope_key text not null references v2_sync_private.scopes(scope_key) on delete restrict,
 generation bigint not null,
 root_id text not null,
 captured_at timestamptz not null,
 recorded_at timestamptz not null default now(),
 baseline_ref text not null check(baseline_ref ~ '^[0-9a-f]{40}$'),
 complete boolean not null,
 inventory jsonb not null,
 baseline jsonb not null,
 unique(scope_key,generation)
);
create table v2_sync_private.proposals(
 id bigint generated always as identity primary key,
 snapshot_id uuid not null references v2_sync_private.snapshots(id) on delete restrict,
 drive_id text not null check(drive_id ~ '^[A-Za-z0-9_-]{10,150}$'),
 kind text not null check(kind in ('new_folder','new_file','unsupported_review','move_candidate','rename_candidate','content_change_candidate','shared_identity_review','not_observed_review','duplicate_review')),
 details jsonb not null,
 decision text not null default 'pending' check(decision in ('pending','reviewed','deferred')),
 revision integer not null default 1,
 unique(snapshot_id,drive_id,kind)
);
create table v2_sync_private.audit(
 id bigint generated always as identity primary key,
 proposal_id bigint not null references v2_sync_private.proposals(id) on delete restrict,
 actor_id uuid not null,
 prior_decision text not null,
 next_decision text not null,
 revision integer not null,
 occurred_at timestamptz not null default now()
);
alter table v2_sync_private.scopes enable row level security;
alter table v2_sync_private.snapshots enable row level security;
alter table v2_sync_private.proposals enable row level security;
alter table v2_sync_private.audit enable row level security;
revoke all on all tables in schema v2_sync_private from public,anon,authenticated,service_role;
revoke all on all sequences in schema v2_sync_private from public,anon,authenticated,service_role;

-- Trusted scanner submits normalized observation + explicitly scoped baseline.
-- SQL verifies structural consistency, not authenticity of provider evidence.
create function public.v2_record_drive_snapshot(p_id uuid,p_scope text,p_captured_at timestamptz,p_baseline_ref text,p_inventory jsonb,p_baseline jsonb,p_proposals jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare s v2_sync_private.scopes%rowtype; prior v2_sync_private.snapshots%rowtype;
 complete boolean; n integer; gen bigint;
begin
 if p_id is null or p_scope is null or p_captured_at is null or p_captured_at>clock_timestamp()+interval '1 minute'
 or p_baseline_ref is null or p_baseline_ref !~ '^[0-9a-f]{40}$'
 or jsonb_typeof(p_inventory) is distinct from 'object'
 or jsonb_typeof(p_inventory->'entries') is distinct from 'array'
 or jsonb_typeof(p_inventory->'complete') is distinct from 'boolean'
 or jsonb_typeof(p_inventory->'errors') is distinct from 'array'
 or jsonb_typeof(p_baseline) is distinct from 'array'
 or jsonb_typeof(p_proposals) is distinct from 'array'
 then raise exception using errcode='22023',message='Invalid snapshot';end if;
 if octet_length(p_inventory::text)>8000000 or octet_length(p_baseline::text)>4000000 or octet_length(p_proposals::text)>8000000
 or jsonb_array_length(p_inventory->'entries')>10000 or jsonb_array_length(p_baseline)>10000 or jsonb_array_length(p_proposals)>30000
 then raise exception using errcode='22023',message='Snapshot limit';end if;
 select * into s from v2_sync_private.scopes where scope_key=p_scope for update;
 if not found or p_inventory->>'rootId' is distinct from s.root_id then raise exception using errcode='55000',message='Unapproved scope';end if;
 select * into prior from v2_sync_private.snapshots where id=p_id;
 if found then
  if prior.scope_key<>p_scope or prior.captured_at<>p_captured_at or prior.baseline_ref<>p_baseline_ref or prior.inventory<>p_inventory or prior.baseline<>p_baseline
   or (select coalesce(jsonb_agg(q.details order by q.id),'[]'::jsonb) from v2_sync_private.proposals q where q.snapshot_id=p_id)<>p_proposals
  then raise exception using errcode='22023',message='Snapshot ID already bound';end if;
  return jsonb_build_object('id',prior.id,'generation',prior.generation,'complete',prior.complete);
 end if;
 if exists(select 1 from v2_sync_private.snapshots where scope_key=p_scope and captured_at>=p_captured_at)
 then raise exception using errcode='40001',message='Older observation';end if;
 complete:=(p_inventory->>'complete')::boolean;
 if complete<>(jsonb_array_length(p_inventory->'errors')=0) then raise exception using errcode='22023',message='Inconsistent completeness';end if;
 if exists(select 1 from jsonb_array_elements(p_inventory->'entries') e where jsonb_typeof(e) is distinct from 'object'
  or coalesce(e->>'id','') !~ '^[A-Za-z0-9_-]{10,150}$' or coalesce(e->>'kind','') not in ('folder','file','native','shortcut')
  or jsonb_typeof(e->'name') is distinct from 'string' or length(e->>'name') not between 1 and 4096)
 or (select count(distinct e->>'id') from jsonb_array_elements(p_inventory->'entries') e)<>jsonb_array_length(p_inventory->'entries')
 then raise exception using errcode='22023',message='Invalid inventory entries';end if;
 if complete and not exists(select 1 from jsonb_array_elements(p_inventory->'entries') e where e->>'id'=s.root_id and e->>'kind'='folder' and e->'parentId'='null'::jsonb)
 then raise exception using errcode='22023',message='Complete root missing';end if;
 if exists(select 1 from jsonb_array_elements(p_baseline) e where jsonb_typeof(e) is distinct from 'object'
  or coalesce(e->>'id','') !~ '^[A-Za-z0-9_-]{10,150}$' or jsonb_typeof(e->'resourceKeys') is distinct from 'array')
 or (select count(distinct e->>'id') from jsonb_array_elements(p_baseline) e)<>jsonb_array_length(p_baseline)
 then raise exception using errcode='22023',message='Invalid baseline';end if;
 -- Hash candidates are review evidence; proposals must refer to an observed
 -- object, or to a scoped baseline ID absent from a complete observation.
 if exists(
  with observed as (select e->>'id' id from jsonb_array_elements(p_inventory->'entries') e),
  known as (select e->>'id' id from jsonb_array_elements(p_baseline) e)
  select 1 from jsonb_array_elements(p_proposals) e
  left join observed o on o.id=e->>'driveId' left join known k on k.id=e->>'driveId'
  where jsonb_typeof(e) is distinct from 'object' or e->>'driveId' is null or e->>'driveId'=s.root_id
  or (case when e->>'type'='not_observed_review' then not complete or k.id is null or o.id is not null else o.id is null end)
 ) then raise exception using errcode='22023',message='Invalid proposal scope';end if;
 gen:=s.generation+1;
 insert into v2_sync_private.snapshots(id,scope_key,generation,root_id,captured_at,baseline_ref,complete,inventory,baseline)
 values(p_id,p_scope,gen,s.root_id,p_captured_at,p_baseline_ref,complete,p_inventory,p_baseline);
 insert into v2_sync_private.proposals(snapshot_id,drive_id,kind,details)
 select p_id,e->>'driveId',e->>'type',e from jsonb_array_elements(p_proposals) with ordinality as a(e,ord) order by ord;
 update v2_sync_private.scopes set generation=gen where scope_key=p_scope;
 return jsonb_build_object('id',p_id,'generation',gen,'complete',complete);
end $$;

create function public.v2_list_drive_review_scopes() returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
 if v2_upload_private.current_actor() is null then raise exception using errcode='42501',message='Admin session required';end if;
 return (select coalesce(jsonb_agg(jsonb_build_object('scope_key',s.scope_key,'generation',s.generation,'snapshot_id',n.id,'captured_at',n.captured_at,'complete',n.complete) order by s.scope_key),'[]'::jsonb)
 from v2_sync_private.scopes s left join v2_sync_private.snapshots n on n.scope_key=s.scope_key and n.generation=s.generation);
end $$;
create function public.v2_list_drive_review(p_snapshot uuid,p_after bigint default 0,p_limit integer default 100) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare n v2_sync_private.snapshots%rowtype; g bigint; result jsonb;
begin
 if v2_upload_private.current_actor() is null then raise exception using errcode='42501',message='Admin session required';end if;
 if p_limit is null or p_limit not between 1 and 100 or p_after is null or p_after<0 then raise exception using errcode='22023',message='Invalid page';end if;
 select * into n from v2_sync_private.snapshots where id=p_snapshot;
 if not found then raise exception using errcode='55000',message='Snapshot unavailable';end if;
 select generation into g from v2_sync_private.scopes where scope_key=n.scope_key;
 select coalesce(jsonb_agg(to_jsonb(x) order by x.id::bigint),'[]'::jsonb) into result from (
 select id::text id,drive_id,kind,details,decision,revision from v2_sync_private.proposals
 where snapshot_id=p_snapshot and id>p_after order by v2_sync_private.proposals.id limit p_limit
 ) x;
 -- The UI must use the last numeric-string cursor, not lexicographic order.
 return jsonb_build_object('snapshot_id',n.id,'generation',n.generation,'current',g=n.generation,'complete',n.complete,'items',result);
end $$;
create function public.v2_review_drive_proposal(p_snapshot uuid,p_proposal bigint,p_revision integer,p_decision text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor uuid:=v2_upload_private.current_actor(); n v2_sync_private.snapshots%rowtype; s v2_sync_private.scopes%rowtype; q v2_sync_private.proposals%rowtype;
begin
 if actor is null then raise exception using errcode='42501',message='Admin session required';end if;
 if p_decision is null or p_decision not in ('reviewed','deferred','pending') then raise exception using errcode='22023',message='Invalid review decision';end if;
 select * into n from v2_sync_private.snapshots where id=p_snapshot;
 if not found then raise exception using errcode='55000',message='Snapshot unavailable';end if;
 select * into s from v2_sync_private.scopes where scope_key=n.scope_key for update;
 if s.generation<>n.generation then raise exception using errcode='40001',message='Snapshot superseded';end if;
 select * into q from v2_sync_private.proposals where id=p_proposal and snapshot_id=p_snapshot for update;
 if not found then raise exception using errcode='55000',message='Proposal unavailable';end if;
 if q.revision is distinct from p_revision then raise exception using errcode='40001',message='Stale revision';end if;
 if q.decision in ('applied','restored') then raise exception using errcode='55000',message='Use restore or rescan';end if;
 if q.decision<>p_decision then
  update v2_sync_private.proposals set decision=p_decision,revision=revision+1 where id=q.id;
  insert into v2_sync_private.audit(proposal_id,actor_id,prior_decision,next_decision,revision)
  values(q.id,actor,q.decision,p_decision,q.revision+1);
 end if;
 return (select jsonb_build_object('id',id::text,'decision',decision,'revision',revision) from v2_sync_private.proposals where id=q.id);
end $$;
revoke all on function public.v2_record_drive_snapshot(uuid,text,timestamptz,text,jsonb,jsonb,jsonb),public.v2_list_drive_review_scopes(),public.v2_list_drive_review(uuid,bigint,integer),public.v2_review_drive_proposal(uuid,bigint,integer,text) from public,anon,authenticated,service_role;
grant execute on function public.v2_record_drive_snapshot(uuid,text,timestamptz,text,jsonb,jsonb,jsonb) to service_role;
grant execute on function public.v2_list_drive_review_scopes(),public.v2_list_drive_review(uuid,bigint,integer),public.v2_review_drive_proposal(uuid,bigint,integer,text) to authenticated;
commit;
