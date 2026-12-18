-- Candidate only. Tighten existing browser upload entry points and add owner list.
begin;
set local lock_timeout='3s';
set local statement_timeout='15s';
alter function public.v2_reserve_upload(uuid,uuid,uuid,jsonb) rename to v2_reserve_upload_internal;
alter function public.v2_get_upload_reservation(uuid) rename to v2_get_upload_reservation_internal;
alter function public.v2_control_upload(uuid,integer,text) rename to v2_control_upload_internal;
revoke all on function public.v2_reserve_upload_internal(uuid,uuid,uuid,jsonb),public.v2_get_upload_reservation_internal(uuid),public.v2_control_upload_internal(uuid,integer,text) from public,anon,authenticated,service_role;
create function public.v2_reserve_upload(p_request uuid,p_source uuid,p_parent uuid,p_manifest jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
begin
 if v2_upload_private.current_actor() is null then raise exception using errcode='42501',message='Admin session required';end if;
 return public.v2_reserve_upload_internal(p_request,p_source,p_parent,p_manifest);
end $$;
create function public.v2_get_upload_reservation(p_request uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
begin
 if v2_upload_private.current_actor() is null then raise exception using errcode='42501',message='Admin session required';end if;
 return public.v2_get_upload_reservation_internal(p_request);
end $$;
create function public.v2_control_upload(p_request uuid,p_revision integer,p_action text) returns jsonb
language plpgsql security definer set search_path='' as $$
begin
 if v2_upload_private.current_actor() is null then raise exception using errcode='42501',message='Admin session required';end if;
 return public.v2_control_upload_internal(p_request,p_revision,p_action);
end $$;
create function public.v2_list_upload_reservations(p_source uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare actor uuid:=v2_upload_private.current_actor(); result jsonb;
begin
 if actor is null then raise exception using errcode='42501',message='Admin session required';end if;
 select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at desc,x.request_id),'[]'::jsonb) into result from (
 select b.request_id,b.created_at,case when not exists(select 1 from v2_upload_private.items i where i.request_id=b.request_id and i.verified_at is null) then 'verified' else b.control_state end state
 from v2_upload_private.batches b where b.actor_id=actor and b.source_id=p_source order by b.created_at desc,b.request_id limit 50
 ) x;
 return result;
end $$;
revoke all on function public.v2_reserve_upload(uuid,uuid,uuid,jsonb),public.v2_get_upload_reservation(uuid),public.v2_control_upload(uuid,integer,text),public.v2_list_upload_reservations(uuid) from public,anon,authenticated,service_role;
grant execute on function public.v2_reserve_upload(uuid,uuid,uuid,jsonb),public.v2_get_upload_reservation(uuid),public.v2_control_upload(uuid,integer,text),public.v2_list_upload_reservations(uuid) to authenticated;
commit;
