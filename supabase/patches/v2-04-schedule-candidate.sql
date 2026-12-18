-- Opt-in only. No seed or hosted scheduler registration.
begin;
create table v2_sync_private.schedules(
 scope_key text primary key references v2_sync_private.scope_terms,
 enabled boolean not null default false,
 minutes integer not null default 15 check(minutes between 5 and 1440),
 due timestamptz not null default now(),
 retries integer not null default 0 check(retries between 0 and 2),
 blocked boolean not null default false,
 reason text,
 heartbeat timestamptz,
 last_success timestamptz,
 last_end timestamptz
);
alter table v2_sync_private.schedules enable row level security;
revoke all on v2_sync_private.schedules from public,anon,authenticated,service_role;
alter table v2_sync_private.requests alter column actor drop not null,
 add column scheduled boolean not null default false,
 add column attempt integer not null default 0 check(attempt between 0 and 2),
 add constraint request_actor check(scheduled=(actor is null));

-- Update backoff in the same transaction as the terminal status.
create function v2_sync_private.schedule_result() returns trigger
language plpgsql security definer set search_path='' as $$
declare code text; transient boolean;
begin
 if new.state='partial' then
   select inventory->'errors'->>0 into code from v2_sync_private.snapshots where id=new.id;
 elsif new.state='expired' then code:='EXPIRED';
 elsif new.state='failed' then code:='FAILED';
 end if;
 transient:=coalesce(code in ('NETWORK','DEADLINE','EXPIRED','HTTP_408','HTTP_429','HTTP_500','HTTP_502','HTTP_503','HTTP_504'),false);
 if not transient and new.state<>'complete' and coalesce(code,'') not in ('HTTP_401','HTTP_403') then code:='CHECK_REQUIRED';end if;
 update v2_sync_private.schedules set
   last_end=new.ended_at,
   last_success=case when new.state='complete' then new.ended_at else last_success end,
   reason=code,blocked=new.state<>'complete' and not transient,
   retries=case when transient and new.attempt<2 then new.attempt+1 else 0 end,
   due=new.ended_at+make_interval(mins=>case when transient and new.attempt=0 then 1
     when transient and new.attempt=1 then 5 else minutes end)
 where scope_key=new.scope_key;
 return new;
end $$;
revoke all on function v2_sync_private.schedule_result() from public,anon,authenticated,service_role;
create trigger schedule_result after update of state on v2_sync_private.requests
 for each row when (old.state in ('queued','running') and new.state in ('failed','expired','complete','partial'))
 execute function v2_sync_private.schedule_result();

create function public.v2_tick_drive_schedule(p_scope text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare s v2_sync_private.schedules%rowtype; g bigint; j v2_sync_private.requests%rowtype;
begin
 select generation into g from v2_sync_private.scopes where scope_key=p_scope for update;
 if not found then raise exception using errcode='55000';end if;
 update v2_sync_private.requests set state='expired',token=null,ended_at=clock_timestamp()
 where scope_key=p_scope and state in ('queued','running') and (deadline<=clock_timestamp() or generation<>g);
 update v2_sync_private.schedules set heartbeat=clock_timestamp() where scope_key=p_scope returning * into s;
 select * into j from v2_sync_private.requests where scope_key=p_scope and state in ('queued','running');
 if found then return jsonb_build_object('state',j.state);end if;
 if s.enabled is not true or s.blocked or s.due>clock_timestamp() then return jsonb_build_object('state','idle');end if;
 insert into v2_sync_private.requests(scope_key,generation,scheduled,attempt) values(p_scope,g,true,s.retries);
 return jsonb_build_object('state','queued');
end $$;
revoke all on function public.v2_tick_drive_schedule(text) from public,anon,authenticated,service_role;
grant execute on function public.v2_tick_drive_schedule(text) to service_role;

alter function public.v2_list_drive_review_scopes() rename to v2_scope_heads;
revoke all on function public.v2_scope_heads() from public,anon,authenticated,service_role;
create function public.v2_list_drive_review_scopes() returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
 if v2_upload_private.current_actor() is null then raise exception using errcode='42501';end if;
 return (select coalesce(jsonb_agg(h || jsonb_build_object('schedule',case when s.scope_key is null then null else
   jsonb_build_object('enabled',s.enabled,'minutes',s.minutes,'blocked',s.blocked,'reason',s.reason,
     'retries',s.retries,'lastSuccess',s.last_success,'lastEnd',s.last_end,
     'late',s.heartbeat is null or s.heartbeat<now()-interval '3 minutes',
     'active',case when j.scheduled then 'scheduled' when j.id is not null then 'manual' end,
     'due',case when s.enabled and not s.blocked and j.id is null then s.due end) end)
   order by h->>'scope_key'),'[]'::jsonb)
 from jsonb_array_elements(public.v2_scope_heads()) h
 left join v2_sync_private.schedules s on s.scope_key=h->>'scope_key'
 left join v2_sync_private.requests j on j.scope_key=s.scope_key and j.state in ('queued','running'));
end $$;
revoke all on function public.v2_list_drive_review_scopes() from public,anon,authenticated,service_role;
grant execute on function public.v2_list_drive_review_scopes() to authenticated;
commit;
