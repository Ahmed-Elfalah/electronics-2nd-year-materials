-- Candidate only. No automatic expiry/takeover of an ambiguous external operation.
begin;
set local lock_timeout='3s';
set local statement_timeout='15s';
create table v2_upload_private.operations(
 request_id uuid not null, ordinal integer not null,
 token uuid not null unique default gen_random_uuid(),
 actor_id uuid not null,
 operation text not null check(operation in ('allocate','folder','start','probe','chunk','verify')),
 started_at timestamptz not null default now(),
 primary key(request_id,ordinal),
 foreign key(request_id,ordinal) references v2_upload_private.items(request_id,ordinal) on delete restrict
);
alter table v2_upload_private.operations enable row level security;
revoke all on v2_upload_private.operations from public,anon,authenticated,service_role;
-- Only server code can claim. An abandoned claim deliberately blocks all future
-- writes until a separately reviewed operator reconciliation.
create function public.v2_claim_upload_operation(p_actor uuid,p_request uuid,p_ordinal integer,p_mode text,
 p_offset bigint default null,p_length integer default null) returns jsonb
language plpgsql security definer set search_path='' as $$
declare b v2_upload_private.batches%rowtype; i v2_upload_private.items%rowtype;
 d jsonb; op text; t uuid;
begin
 perform pg_catalog.pg_advisory_xact_lock(62102,1);
 if p_mode is null or p_mode not in ('advance','chunk') then raise exception using errcode='22023',message='Invalid mode';end if;
 select * into b from v2_upload_private.batches where request_id=p_request and actor_id=p_actor;
 if not found or not exists(select 1 from public.admin_users where user_id=p_actor)
 then raise exception using errcode='42501',message='Reservation unavailable';end if;
 if b.control_state<>'active' then raise exception using errcode='55000',message='Batch not active';end if;
 perform v2_material_private.assert_source(b.source_id);
 if not exists(select 1 from v2_upload_private.roots where source_id=b.source_id and drive_root=b.root_id)
 then raise exception using errcode='55000',message='Root changed';end if;
 select * into i from v2_upload_private.items where request_id=p_request and ordinal=p_ordinal;
 if not found or i.verified_at is not null then raise exception using errcode='55000',message='Item unavailable';end if;
 if exists(select 1 from v2_upload_private.operations where request_id=p_request and ordinal=p_ordinal)
 then raise exception using errcode='55000',message='Operation already in flight or requires reconciliation';end if;
 if i.parent_ordinal is not null and not exists(select 1 from v2_upload_private.items where request_id=p_request and ordinal=i.parent_ordinal and verified_at is not null)
 then raise exception using errcode='55000',message='Verify parent first';end if;
 if i.provider_id is null then
  if p_mode<>'advance' then raise exception using errcode='55000',message='Allocate first';end if;
  op:='allocate';d:=jsonb_build_object('node_id',i.node_id);
 else
  d:=public.v2_read_upload_checkpoint(p_actor,p_request,p_ordinal);
  if p_mode='chunk' then
   if i.transfer_state<>'session' or i.session_envelope is null or p_offset is distinct from i.acknowledged_bytes
    or p_length is distinct from least(1048576::bigint,i.expected_bytes-i.acknowledged_bytes)::integer
    or p_length<=0 then raise exception using errcode='22023',message='Invalid chunk checkpoint';end if;
   op:='chunk';
  elsif i.transfer_state='idle' then
   op:=case when d->>'kind'='folder' then 'folder' else 'start' end;
  elsif i.session_envelope is not null and i.transfer_state in ('session','reconcile') then op:='probe';
  else op:='verify';end if;
 end if;
 if p_mode='advance' and (p_offset is not null or p_length is not null)
 then raise exception using errcode='22023',message='Unexpected payload';end if;
 insert into v2_upload_private.operations(request_id,ordinal,actor_id,operation)
 values(p_request,p_ordinal,p_actor,op) returning token into t;
 return jsonb_build_object('token',t,'operation',op,'descriptor',d);
end $$;
-- Finish accepts evidence only from trusted broker and matching claim. No client
-- input is passed through as evidence. Unknown external outcomes become reconcile.
create function public.v2_finish_upload_operation(p_actor uuid,p_request uuid,p_ordinal integer,p_token uuid,p_result jsonb)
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
  update v2_upload_private.items set transfer_state='reconcile',transfer_revision=transfer_revision+1 where request_id=p_request and ordinal=p_ordinal;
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
-- Remove direct service-role access to lower-level writes/secret reads.
-- These remain callable internally by the SECURITY DEFINER owner.
revoke execute on function public.v2_allocate_upload_provider_id(uuid,integer,text),public.v2_get_upload_descriptor(uuid,integer),public.v2_verify_upload_item(uuid,integer,jsonb),public.v2_read_upload_checkpoint(uuid,uuid,integer),public.v2_save_upload_checkpoint(uuid,uuid,integer,integer,text,bigint,jsonb) from service_role;
revoke all on function public.v2_claim_upload_operation(uuid,uuid,integer,text,bigint,integer),public.v2_finish_upload_operation(uuid,uuid,integer,uuid,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.v2_claim_upload_operation(uuid,uuid,integer,text,bigint,integer),public.v2_finish_upload_operation(uuid,uuid,integer,uuid,jsonb) to service_role;
commit;
