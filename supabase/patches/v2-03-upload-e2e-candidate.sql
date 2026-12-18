-- Candidate only: successful folder creation requires readback, not a user restart.
begin;
set local lock_timeout='3s';
set local statement_timeout='15s';
create or replace function public.v2_finish_upload_operation(p_actor uuid,p_request uuid,p_ordinal integer,p_token uuid,p_result jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare o v2_upload_private.operations%rowtype; i v2_upload_private.items%rowtype; b v2_upload_private.batches%rowtype;
 ev text; off bigint; ignored jsonb;
begin
 perform pg_catalog.pg_advisory_xact_lock(62102,1);
 select * into o from v2_upload_private.operations where request_id=p_request and ordinal=p_ordinal and actor_id=p_actor and token=p_token;
 if not found then raise exception using errcode='42501',message='Operation unavailable';end if;
 select * into b from v2_upload_private.batches where request_id=p_request and actor_id=p_actor;
 if not found or b.control_state<>'active' or not exists(select 1 from public.admin_users where user_id=p_actor)
 then raise exception using errcode='55000',message='Reconciliation required';end if;
 perform v2_material_private.assert_source(b.source_id);
 if not exists(select 1 from v2_upload_private.roots where source_id=b.source_id and drive_root=b.root_id)
 then raise exception using errcode='55000',message='Root changed';end if;
 select * into i from v2_upload_private.items where request_id=p_request and ordinal=p_ordinal;
 if jsonb_typeof(p_result) is distinct from 'object' or octet_length(p_result::text)>32768 then raise exception using errcode='22023',message='Invalid result';end if;
 ev:=p_result->>'event';
 if ev='uncertain' then
  if i.provider_id is not null and i.transfer_state<>'needs_verification' then
   update v2_upload_private.items set transfer_state='reconcile',transfer_revision=transfer_revision+1 where request_id=p_request and ordinal=p_ordinal;
  end if;
 elsif o.operation='allocate' and ev='allocated' then
  ignored:=public.v2_allocate_upload_provider_id(p_request,p_ordinal,p_result->>'provider_id');
 elsif o.operation='start' and ev='session' then
  ignored:=public.v2_save_upload_checkpoint(p_actor,p_request,p_ordinal,i.transfer_revision,'session',0,p_result->'envelope');
 elsif o.operation='folder' and ev='readback' then
  update v2_upload_private.items set transfer_state='needs_verification',transfer_revision=transfer_revision+1 where request_id=p_request and ordinal=p_ordinal;
 elsif o.operation in ('probe','chunk') and ev in ('progress','needs_verification') then
  if jsonb_typeof(p_result->'offset') is distinct from 'number' or (p_result->>'offset') !~ '^[0-9]{1,8}$' then raise exception using errcode='22023',message='Invalid offset';end if;
  off:=(p_result->>'offset')::bigint;
  if o.operation='chunk' and off>least(i.expected_bytes,i.acknowledged_bytes+1048576) then raise exception using errcode='22023',message='Offset exceeds chunk';end if;
  ignored:=public.v2_save_upload_checkpoint(p_actor,p_request,p_ordinal,i.transfer_revision,ev,off,null);
 elsif o.operation in ('probe','chunk') and ev='expired' then
  update v2_upload_private.items set transfer_state='reconcile',session_envelope=null,transfer_revision=transfer_revision+1 where request_id=p_request and ordinal=p_ordinal;
 elsif o.operation='verify' and ev='verified' then
  ignored:=public.v2_verify_upload_item(p_request,p_ordinal,p_result->'metadata');
 elsif o.operation='verify' and ev='missing' then
  -- 404 is not proof of absence. No new provider object is created.
  null;
 else raise exception using errcode='22023',message='Invalid operation result';end if;
 delete from v2_upload_private.operations where request_id=p_request and ordinal=p_ordinal and token=p_token;
 select * into i from v2_upload_private.items where request_id=p_request and ordinal=p_ordinal;
 return jsonb_build_object('node_id',i.node_id,'state',case when i.verified_at is not null then 'verified' when i.transfer_state='idle' then case when i.provider_id is null then 'reserved' else 'allocated' end else i.transfer_state end,
 'acknowledged_bytes',i.acknowledged_bytes,'expected_bytes',i.expected_bytes);
end $$;
revoke all on function public.v2_finish_upload_operation(uuid,uuid,integer,uuid,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.v2_finish_upload_operation(uuid,uuid,integer,uuid,jsonb) to service_role;
commit;
