-- Candidate only. Never apply to hosted database before release review.
begin;
set local lock_timeout='3s';
set local statement_timeout='15s';
alter table v2_upload_private.batches add column finalized_at timestamptz,
 add column finalization_kind text check(finalization_kind in ('never_started','operator_quarantine')),
 add constraint v2_upload_finalization_pair check((finalized_at is null)=(finalization_kind is null)),
 add constraint v2_upload_finalization_cancelled check(finalized_at is null or control_state='cancel_requested');
create table v2_upload_private.reconciliation_audit(
 id uuid primary key default gen_random_uuid(),
 request_id uuid not null references v2_upload_private.batches(request_id) on delete restrict,
 actor_id uuid not null,
 operation_ordinal integer,
 action text not null check(action in ('owner_finalize','operator_recover','operator_quarantine')),
 evidence_ref text,
 prior_state jsonb not null,
 occurred_at timestamptz not null default now()
);
alter table v2_upload_private.reconciliation_audit enable row level security;
revoke all on v2_upload_private.reconciliation_audit from public,anon,authenticated,service_role;

-- Only a never-started cancelled batch can be finalized by the owner.
-- No names/IDs are recycled, no metadata or provider object is deleted.
create function public.v2_finalize_unused_upload(p_request uuid,p_revision integer) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor uuid:=v2_upload_private.current_actor(); b v2_upload_private.batches%rowtype;
begin
 if actor is null then raise exception using errcode='42501',message='Admin session required';end if;
 perform pg_catalog.pg_advisory_xact_lock(62102,1);
 select * into b from v2_upload_private.batches where request_id=p_request and actor_id=actor for update;
 if not found then raise exception using errcode='55000',message='Reservation unavailable';end if;
 if b.finalization_kind='never_started' then return public.v2_get_upload_reservation(p_request);end if;
 if b.finalized_at is not null or b.control_state<>'cancel_requested' then raise exception using errcode='55000',message='Cancellation required';end if;
 if p_revision is distinct from b.control_revision then raise exception using errcode='40001',message='Stale revision';end if;
 if exists(select 1 from v2_upload_private.operations where request_id=p_request)
 or exists(select 1 from v2_upload_private.items where request_id=p_request and
 (provider_id is not null or verified_at is not null or session_envelope is not null or acknowledged_bytes<>0 or transfer_state<>'idle'))
 then raise exception using errcode='55000',message='Operator reconciliation required';end if;
 update v2_upload_private.batches set finalized_at=clock_timestamp(),finalization_kind='never_started',control_revision=control_revision+1 where request_id=p_request;
 insert into v2_upload_private.reconciliation_audit(request_id,actor_id,action,prior_state)
 values(p_request,actor,'owner_finalize',jsonb_build_object('revision',b.control_revision,'state',b.control_state));
 return public.v2_get_upload_reservation(p_request);
end $$;

-- Owner-only status retains original state contract plus safe finalization fields.
create or replace function public.v2_get_upload_reservation(p_request uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor uuid:=v2_upload_private.current_actor(); b v2_upload_private.batches%rowtype; result jsonb;
begin
 if actor is null then raise exception using errcode='42501',message='Admin session required';end if;
 result:=public.v2_get_upload_reservation_internal(p_request);
 select * into b from v2_upload_private.batches where request_id=p_request and actor_id=actor;
 return result||jsonb_build_object('finalized_at',b.finalized_at,'can_finalize',
 b.finalized_at is null and b.control_state='cancel_requested'
 and not exists(select 1 from v2_upload_private.operations where request_id=p_request)
 and not exists(select 1 from v2_upload_private.items where request_id=p_request and
 (provider_id is not null or verified_at is not null or session_envelope is not null or acknowledged_bytes<>0 or transfer_state<>'idle')));
end $$;

-- Keep unresolved requests at the top of the bounded recovery list.
create or replace function public.v2_list_upload_reservations(p_source uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare actor uuid:=v2_upload_private.current_actor(); result jsonb;
begin
 if actor is null then raise exception using errcode='42501',message='Admin session required';end if;
 select coalesce(jsonb_agg(to_jsonb(x) order by x.outstanding desc,x.created_at desc,x.request_id),'[]'::jsonb) into result from (
 select b.request_id,b.created_at,b.finalized_at,
 case when not exists(select 1 from v2_upload_private.items i where i.request_id=b.request_id and i.verified_at is null) then 'verified' else b.control_state end state,
 b.finalized_at is null and exists(select 1 from v2_upload_private.items i where i.request_id=b.request_id and i.verified_at is null) outstanding
 from v2_upload_private.batches b where b.actor_id=actor and b.source_id=p_source
 order by outstanding desc,b.created_at desc,b.request_id limit 50
 ) x;
 return result;
end $$;

create or replace function public.v2_reserve_upload_internal(p_request uuid,p_source uuid,p_parent uuid,p_manifest jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); b v2_upload_private.batches%rowtype; root_id text;
 e jsonb; k text; nm text; idx integer:=0; pi integer; pid uuid; nid uuid;
 sz bigint; hs text; total bigint:=0; file_count integer:=0;
begin
 if actor is null or public.is_admin() is distinct from true then raise exception using errcode='42501',message='Admin required';end if;
 if p_request is null or p_source is null or jsonb_typeof(p_manifest) is distinct from 'array'
 then raise exception using errcode='22023',message='Invalid manifest';end if;
 if jsonb_array_length(p_manifest) not between 1 and 500 or octet_length(p_manifest::text)>524288
 then raise exception using errcode='22023',message='Manifest limit';end if;
 perform pg_catalog.pg_advisory_xact_lock(62102,1);
 select * into b from v2_upload_private.batches where request_id=p_request;
 if found then
  if b.actor_id<>actor then raise exception using errcode='42501',message='Reservation unavailable';end if;
  if b.source_id<>p_source or b.parent_id is distinct from p_parent or b.manifest<>p_manifest
  then raise exception using errcode='22023',message='Request ID already bound';end if;
  return public.v2_get_upload_reservation(p_request);
 end if;
 perform v2_material_private.assert_source(p_source);
 perform v2_material_private.parent_depth(p_source,p_parent);
 select drive_root into root_id from v2_upload_private.roots where source_id=p_source;
 if not found then raise exception using errcode='55000',message='No approved storage root';end if;
 -- Only root or a future verified folder mapping can be a target. C2A supports root only.
 if p_parent is not null then raise exception using errcode='55000',message='Verified folder mapping not available';end if;
 if (select count(*) from v2_upload_private.batches where actor_id=actor and finalized_at is null and exists(select 1 from v2_upload_private.items i where i.request_id=batches.request_id and i.verified_at is null))>=5
 then raise exception using errcode='55000',message='Outstanding reservation limit';end if;
 insert into v2_upload_private.batches(request_id,actor_id,source_id,parent_id,root_id,manifest)
 values(p_request,actor,p_source,p_parent,root_id,p_manifest);
 for e in select value from jsonb_array_elements(p_manifest) loop
  if jsonb_typeof(e) is distinct from 'object' or not(e ?& array['kind','title','parent_index','bytes','sha256'])
   or e - array['kind','title','parent_index','bytes','sha256'] <> '{}'::jsonb
  then raise exception using errcode='22023',message='Invalid manifest item';end if;
  k:=e->>'kind';nm:=e->>'title';hs:=e->>'sha256';
  if jsonb_typeof(e->'kind') is distinct from 'string' or k not in ('folder','file')
   or jsonb_typeof(e->'title') is distinct from 'string' or nm<>btrim(nm)
   or length(nm) not between 1 and 200 or nm in ('.','..') or nm ~ '[[:cntrl:]/]' or position(chr(92) in nm)>0
   or jsonb_typeof(e->'bytes') is distinct from 'number' or (e->>'bytes') !~ '^[0-9]{1,8}$'
  then raise exception using errcode='22023',message='Invalid name, kind or size';end if;
  sz:=(e->>'bytes')::bigint;
  if k='file' then
   if sz not between 1 and 52428800 or jsonb_typeof(e->'sha256') is distinct from 'string' or hs !~ '^[0-9a-f]{64}$'
    or lower(nm) !~ '\.(pdf|doc|docx|ppt|pptx|xls|xlsx|txt|csv|jpg|jpeg|png|java|zip)$'
   then raise exception using errcode='22023',message='Invalid file declaration';end if;
   file_count:=file_count+1;total:=total+sz;
   if file_count>100 or total>262144000 then raise exception using errcode='22023',message='Batch quota';end if;
  elsif sz<>0 or jsonb_typeof(e->'sha256') is distinct from 'null'
  then raise exception using errcode='22023',message='Folder cannot declare content';end if;
  pi:=null;pid:=p_parent;
  if jsonb_typeof(e->'parent_index') is distinct from 'null' then
   if jsonb_typeof(e->'parent_index') is distinct from 'number' or (e->>'parent_index') !~ '^[0-9]{1,3}$'
   then raise exception using errcode='22023',message='Invalid parent index';end if;
   pi:=(e->>'parent_index')::integer;
   if pi>=idx then raise exception using errcode='22023',message='Parent must precede child';end if;
   select i.node_id into pid from v2_upload_private.items i join v2_material_private.nodes n on n.id=i.node_id
    where i.request_id=p_request and i.ordinal=pi and n.kind='folder';
   if not found then raise exception using errcode='22023',message='Parent must be folder';end if;
  end if;
  if exists(select 1 from v2_material_private.nodes n where n.source_id=p_source and n.parent_id is not distinct from pid
    and lower(normalize(n.title))=lower(normalize(nm)))
  then raise exception using errcode='23505',message='Sibling name already reserved';end if;
  if v2_material_private.parent_depth(p_source,pid)+1>12 then raise exception using errcode='22023',message='Depth limit';end if;
  insert into v2_material_private.nodes(source_id,parent_id,kind,title,sort_order)
   values(p_source,pid,k,nm,0) returning id into nid;
  insert into v2_material_private.audit(node_id,actor_id,action,after_state)
   select id,actor,'create',to_jsonb(n) from v2_material_private.nodes n where id=nid;
  insert into v2_upload_private.items(request_id,ordinal,parent_ordinal,node_id,expected_bytes,expected_sha256)
  values(p_request,idx,pi,nid,sz,hs);
  idx:=idx+1;
 end loop;
 if file_count=0 then raise exception using errcode='22023',message='Batch must include a file';end if;
 return public.v2_get_upload_reservation(p_request);
end $$;

-- Explicit maintenance-only recovery, not an API exposed to browser/service.
-- Operator must disable ingress, drain/stop workers, independently reconcile
-- provider state, record external evidence, and identify exact abandoned token.
-- Time alone is not proof of quiescence. No provider call is made here.
create function v2_upload_private.operator_recover_claim(p_request uuid,p_ordinal integer,p_token uuid,p_evidence text,p_quiesced boolean)
returns void language plpgsql security invoker set search_path='' as $$
declare o v2_upload_private.operations%rowtype; b v2_upload_private.batches%rowtype; i v2_upload_private.items%rowtype;
begin
 if current_user<>'postgres' then raise exception using errcode='42501',message='Operator required';end if;
 if p_quiesced is distinct from true or p_evidence is null or p_evidence !~ '^[A-Za-z0-9_-]{8,100}$'
 then raise exception using errcode='22023',message='Maintenance evidence required';end if;
 perform pg_catalog.pg_advisory_xact_lock(62102,1);
 select * into o from v2_upload_private.operations where request_id=p_request and ordinal=p_ordinal and token=p_token;
 if not found then raise exception using errcode='55000',message='Claim changed';end if;
 select * into b from v2_upload_private.batches where request_id=p_request;
 if b.control_state<>'active' or b.finalized_at is not null then raise exception using errcode='55000',message='Active unresolved batch required';end if;
 select * into i from v2_upload_private.items where request_id=p_request and ordinal=p_ordinal;
 if i.verified_at is not null then raise exception using errcode='55000',message='Verified item cannot be reopened';end if;
 -- An abandoned allocation cannot have created an external object via the
 -- broker contract. Every other operation must reconcile/probe before writes.
 if i.provider_id is null and o.operation<>'allocate' then raise exception using errcode='55000',message='Unexpected allocation state';end if;
 if i.provider_id is not null and i.transfer_state<>'needs_verification' then
  update v2_upload_private.items set transfer_state='reconcile',transfer_revision=transfer_revision+1 where request_id=p_request and ordinal=p_ordinal;
 end if;
 insert into v2_upload_private.reconciliation_audit(request_id,actor_id,operation_ordinal,action,evidence_ref,prior_state)
 values(p_request,b.actor_id,p_ordinal,'operator_recover',p_evidence,jsonb_build_object('operation',o.operation,'started_at',o.started_at,'claim_token',o.token,'state',i.transfer_state,'offset',i.acknowledged_bytes));
 delete from v2_upload_private.operations where request_id=p_request and ordinal=p_ordinal and token=p_token;
end $$;

-- Quarantine a cancelled batch after explicit maintenance review. This releases
-- only the outstanding-batch counter, NOT name/path locks, bytes or permissions.
-- Existing provider objects, ciphertext, metadata, and claim evidence remain.
create function v2_upload_private.operator_finalize_cancelled(p_request uuid,p_revision integer,p_evidence text,p_quiesced boolean)
returns void language plpgsql security invoker set search_path='' as $$
declare b v2_upload_private.batches%rowtype; claims jsonb;
begin
 if current_user<>'postgres' then raise exception using errcode='42501',message='Operator required';end if;
 if p_quiesced is distinct from true or p_evidence is null or p_evidence !~ '^[A-Za-z0-9_-]{8,100}$'
 then raise exception using errcode='22023',message='Maintenance evidence required';end if;
 perform pg_catalog.pg_advisory_xact_lock(62102,1);
 select * into b from v2_upload_private.batches where request_id=p_request;
 if not found or b.control_state<>'cancel_requested' or b.finalized_at is not null then raise exception using errcode='55000',message='Unresolved cancelled batch required';end if;
 if p_revision is distinct from b.control_revision then raise exception using errcode='40001',message='Stale revision';end if;
 select coalesce(jsonb_agg(jsonb_build_object('ordinal',o.ordinal,'operation',o.operation,'token',o.token,'started_at',o.started_at) order by o.ordinal),'[]'::jsonb)
 into claims from v2_upload_private.operations o where o.request_id=p_request;
 insert into v2_upload_private.reconciliation_audit(request_id,actor_id,action,evidence_ref,prior_state)
 values(p_request,b.actor_id,'operator_quarantine',p_evidence,jsonb_build_object('revision',b.control_revision,'claims',claims));
 delete from v2_upload_private.operations where request_id=p_request;
 update v2_upload_private.batches set finalized_at=clock_timestamp(),finalization_kind='operator_quarantine',control_revision=control_revision+1 where request_id=p_request;
end $$;
revoke all on function v2_upload_private.operator_recover_claim(uuid,integer,uuid,text,boolean),v2_upload_private.operator_finalize_cancelled(uuid,integer,text,boolean) from public,anon,authenticated,service_role;
revoke all on function public.v2_finalize_unused_upload(uuid,integer),public.v2_reserve_upload_internal(uuid,uuid,uuid,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.v2_finalize_unused_upload(uuid,integer) to authenticated;
commit;
