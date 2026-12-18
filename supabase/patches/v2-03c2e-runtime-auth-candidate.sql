-- Candidate only. Auth schema confirmed by read-only metadata inspection.
begin;
set local lock_timeout='3s';
set local statement_timeout='15s';
create table v2_upload_private.admission (
 actor_id uuid primary key,
 window_start timestamptz not null,
 admitted integer not null check(admitted between 1 and 60)
);
alter table v2_upload_private.admission enable row level security;
revoke all on v2_upload_private.admission from public,anon,authenticated,service_role;

-- JWT claims are supplied by the verified Supabase Data API, not browser JSON.
-- This checks current session existence and explicit not_after, not every
-- configurable Auth timeout policy. Confirm target settings before activation.
create function v2_upload_private.current_actor() returns uuid
language plpgsql stable security definer set search_path='' as $$
declare actor uuid:=auth.uid(); sid text:=auth.jwt()->>'session_id';
begin
 if actor is null or public.is_admin() is distinct from true
 or auth.jwt()->>'is_anonymous'='true'
 or sid is null or sid !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
 then return null;end if;
 if not exists(select 1 from auth.sessions s where s.id=sid::uuid and s.user_id=actor
  and (s.not_after is null or s.not_after>now())) then return null;end if;
 return actor;
end $$;
revoke all on function v2_upload_private.current_actor() from public,anon,authenticated,service_role;

-- Called with the user's bearer, never a service key. Rate admission is a
-- separate committed transaction before the provider claim.
create function public.v2_upload_authorize(p_admit boolean) returns uuid
language plpgsql security definer set search_path='' as $$
declare actor uuid:=v2_upload_private.current_actor(); w timestamptz:=date_trunc('minute',clock_timestamp()); n integer;
begin
 if actor is null then return null;end if;
 if p_admit is null then raise exception using errcode='22023',message='Invalid admission';end if;
 if p_admit then
  insert into v2_upload_private.admission(actor_id,window_start,admitted) values(actor,w,1)
  on conflict(actor_id) do update set
   window_start=greatest(v2_upload_private.admission.window_start,excluded.window_start),
   admitted=case when v2_upload_private.admission.window_start<excluded.window_start then 1 else v2_upload_private.admission.admitted+1 end
  where v2_upload_private.admission.window_start<excluded.window_start or v2_upload_private.admission.admitted<60
  returning admitted into n;
  if n is null then raise exception using errcode='PT429',message='Upload rate limit';end if;
 end if;
 return actor;
end $$;
-- Safe, owner-only diagnostic. It never exposes claim tokens, provider IDs,
-- encrypted session envelopes or a way to release ambiguous claims.
create function public.v2_list_upload_blockers(p_request uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare actor uuid:=v2_upload_private.current_actor(); result jsonb;
begin
 if actor is null then raise exception using errcode='42501',message='Admin session required';end if;
 if not exists(select 1 from v2_upload_private.batches b where b.request_id=p_request and b.actor_id=actor)
 then raise exception using errcode='55000',message='Reservation unavailable';end if;
 select coalesce(jsonb_agg(jsonb_build_object('ordinal',o.ordinal,'operation',o.operation,'started_at',o.started_at) order by o.ordinal),'[]'::jsonb)
 into result from v2_upload_private.operations o where o.request_id=p_request and o.actor_id=actor;
 return result;
end $$;
revoke all on function public.v2_upload_authorize(boolean),public.v2_list_upload_blockers(uuid) from public,anon,authenticated,service_role;
grant execute on function public.v2_upload_authorize(boolean),public.v2_list_upload_blockers(uuid) to authenticated;
commit;
