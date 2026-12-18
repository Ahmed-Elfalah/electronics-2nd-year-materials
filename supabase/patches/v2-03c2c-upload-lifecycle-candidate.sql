-- Candidate only. Do not install on hosted Supabase.
begin;
set local lock_timeout='3s';
set local statement_timeout='15s';
alter table v2_upload_private.batches add column control_state text not null default 'active' check(control_state in ('active','paused','cancel_requested')),
 add column control_revision integer not null default 1 check(control_revision>0);
alter table v2_upload_private.items add column transfer_revision integer not null default 1 check(transfer_revision>0),
 add column acknowledged_bytes bigint not null default 0 check(acknowledged_bytes>=0 and acknowledged_bytes<=expected_bytes),
 add column transfer_state text not null default 'idle' check(transfer_state in ('idle','session','reconcile','needs_verification','verified')),
 add column session_envelope jsonb;
-- Existing verified items, if any, get a consistent terminal checkpoint.
update v2_upload_private.items set transfer_state='verified',acknowledged_bytes=expected_bytes where verified_at is not null;
create function v2_upload_private.valid_envelope(e jsonb) returns boolean language sql immutable set search_path='' as $$
 select coalesce(jsonb_typeof(e)='object' and e ?& array['v','kid','iv','ct']
  and e-array['v','kid','iv','ct']='{}'::jsonb and e->'v'='1'::jsonb
  and jsonb_typeof(e->'kid')='string' and e->>'kid' ~ '^[A-Za-z0-9_-]{1,40}$'
  and jsonb_typeof(e->'iv')='string' and e->>'iv' ~ '^[0-9a-f]{24}$'
  and jsonb_typeof(e->'ct')='string' and length(e->>'ct') between 32 and 16384
  and length(e->>'ct')%2=0 and e->>'ct' ~ '^[0-9a-f]+$',false)
$$;
revoke all on function v2_upload_private.valid_envelope(jsonb) from public,anon,authenticated,service_role;
alter table v2_upload_private.items add constraint v2_upload_envelope_format check(session_envelope is null or v2_upload_private.valid_envelope(session_envelope));
alter table v2_upload_private.items add constraint v2_upload_verified_state check((verified_at is not null)=(transfer_state='verified'));
create table v2_upload_private.control_audit(
 id uuid primary key default gen_random_uuid(),
 request_id uuid not null references v2_upload_private.batches(request_id) on delete restrict,
 actor_id uuid not null, action text not null check(action in ('pause','resume','cancel')),
 prior_state text not null, next_state text not null, revision integer not null,
 occurred_at timestamptz not null default now()
);
alter table v2_upload_private.control_audit enable row level security;
revoke all on v2_upload_private.control_audit from public,anon,authenticated,service_role;

-- Covers old allocation/verification RPCs as well as checkpoints.
create function v2_upload_private.guard_item_update() returns trigger language plpgsql set search_path='' as $$
begin
 if not exists(select 1 from v2_upload_private.batches b where b.request_id=old.request_id and b.control_state='active')
 then raise exception using errcode='55000',message='Batch not active';end if;
 if old.verified_at is not null then raise exception using errcode='55000',message='Verified item immutable';end if;
 if new.verified_at is not null then
  new.transfer_state:='verified';new.acknowledged_bytes:=new.expected_bytes;
  new.session_envelope:=null;new.transfer_revision:=old.transfer_revision+1;
 end if;
 return new;
end $$;
revoke all on function v2_upload_private.guard_item_update() from public,anon,authenticated,service_role;
create trigger v2_upload_guard_item_update before update on v2_upload_private.items
 for each row execute function v2_upload_private.guard_item_update();

create or replace function public.v2_get_upload_reservation(p_request uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare b v2_upload_private.batches%rowtype; result jsonb;
begin
 if auth.uid() is null or public.is_admin() is distinct from true then raise exception using errcode='42501',message='Admin required';end if;
 select * into b from v2_upload_private.batches where request_id=p_request and actor_id=auth.uid();
 if not found then raise exception using errcode='55000',message='Reservation unavailable';end if;
 select jsonb_build_object('request_id',b.request_id,'source_id',b.source_id,'parent_id',b.parent_id,
 'control_revision',b.control_revision,'state',case when bool_and(i.verified_at is not null) then 'verified' else b.control_state end,
 'items',coalesce(jsonb_agg(jsonb_build_object('ordinal',i.ordinal,'node_id',i.node_id,
 'state',case when i.verified_at is not null then 'verified' when i.transfer_state<>'idle' then i.transfer_state
 when i.provider_id is null then 'reserved' else 'allocated' end,
 'acknowledged_bytes',i.acknowledged_bytes,'expected_bytes',i.expected_bytes) order by i.ordinal),'[]'::jsonb))
 into result from v2_upload_private.items i where i.request_id=b.request_id;
 return result;
end $$;

create function public.v2_control_upload(p_request uuid,p_revision integer,p_action text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare b v2_upload_private.batches%rowtype; target text;
begin
 if auth.uid() is null or public.is_admin() is distinct from true then raise exception using errcode='42501',message='Admin required';end if;
 perform pg_catalog.pg_advisory_xact_lock(62102,1);
 select * into b from v2_upload_private.batches where request_id=p_request and actor_id=auth.uid();
 if not found then raise exception using errcode='55000',message='Reservation unavailable';end if;
 if p_revision is distinct from b.control_revision then raise exception using errcode='PT409',message='Stale control revision';end if;
 if not exists(select 1 from v2_upload_private.items where request_id=p_request and verified_at is null)
 then raise exception using errcode='55000',message='Batch already verified';end if;
 target:=case when p_action='pause' and b.control_state='active' then 'paused'
 when p_action='resume' and b.control_state='paused' then 'active'
 when p_action='cancel' and b.control_state in ('active','paused') then 'cancel_requested' end;
 if target is null then raise exception using errcode='55000',message='Invalid control transition';end if;
 if target='active' then
  perform v2_material_private.assert_source(b.source_id);
  if not exists(select 1 from v2_upload_private.roots where source_id=b.source_id and drive_root=b.root_id)
  then raise exception using errcode='55000',message='Root changed';end if;
 end if;
 update v2_upload_private.batches set control_state=target,control_revision=control_revision+1 where request_id=p_request;
 insert into v2_upload_private.control_audit(request_id,actor_id,action,prior_state,next_state,revision)
 values(p_request,auth.uid(),p_action,b.control_state,target,b.control_revision+1);
 return public.v2_get_upload_reservation(p_request);
end $$;

create or replace function public.v2_reserve_upload(p_request uuid,p_source uuid,p_parent uuid,p_manifest jsonb)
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
 if (select count(*) from v2_upload_private.batches where actor_id=actor and exists(select 1 from v2_upload_private.items i where i.request_id=batches.request_id and i.verified_at is null))>=5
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
create or replace function public.v2_create_material_node(p_source uuid,p_parent uuid,p_kind text,p_title text,p_sort_order integer default 0)
returns jsonb language plpgsql security definer set search_path='' as $$
declare n v2_material_private.nodes%rowtype; actor uuid:=auth.uid();
begin
 if actor is null or public.is_admin() is distinct from true then raise exception using errcode='42501',message='Admin required';end if;
 if p_kind is null or p_kind not in ('folder','file') or p_title is null or p_sort_order is null
 then raise exception using errcode='22023',message='Invalid material';end if;
 perform pg_catalog.pg_advisory_xact_lock(62102,1);
 perform v2_material_private.assert_source(p_source);
 if exists(select 1 from v2_upload_private.items where node_id=p_parent) then raise exception using errcode='55000',message='Reserved folder locked';end if;
 if v2_material_private.parent_depth(p_source,p_parent)+1>12 then raise exception using errcode='22023',message='Depth limit';end if;
 insert into v2_material_private.nodes(source_id,parent_id,kind,title,sort_order)
 values(p_source,p_parent,p_kind,btrim(p_title),p_sort_order) returning * into n;
 insert into v2_material_private.audit(node_id,actor_id,action,after_state) values(n.id,actor,'create',to_jsonb(n));
 return to_jsonb(n);
end $$;
create or replace function public.v2_change_material_node(p_id uuid,p_revision integer,p_action text,
 p_title text default null,p_sort_order integer default null,p_parent uuid default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare n v2_material_private.nodes%rowtype; actor uuid:=auth.uid(); prev jsonb; subtree_depth integer;
begin
 if actor is null or public.is_admin() is distinct from true then raise exception using errcode='42501',message='Admin required';end if;
 if p_action is null or p_action not in ('edit','move','archive','restore') or p_revision is null or p_revision<1
 then raise exception using errcode='22023',message='Invalid action';end if;
 perform pg_catalog.pg_advisory_xact_lock(62102,1);
 select * into n from v2_material_private.nodes where id=p_id for update;
 if not found then raise exception using errcode='55000',message='Material missing';end if;
 perform v2_material_private.assert_source(n.source_id);
 if n.revision<>p_revision then raise exception using errcode='PT409',message='Stale revision';end if;
 prev:=to_jsonb(n);
 if p_action='edit' then
  if n.archived or p_title is null or p_sort_order is null or p_parent is not null then raise exception using errcode='22023',message='Invalid edit';end if;
  perform v2_material_private.parent_depth(n.source_id,n.parent_id,n.id);
  n.title:=btrim(p_title);n.sort_order:=p_sort_order;
 elsif p_action='move' then
  if exists(select 1 from v2_upload_private.items where node_id=p_parent) then raise exception using errcode='55000',message='Reserved folder locked';end if;
  if n.archived or p_title is not null or p_sort_order is not null then raise exception using errcode='22023',message='Invalid move';end if;
  -- Descendant height includes archived nodes so restoring cannot exceed depth limit.
  with recursive descendants(id,depth) as (
   select n.id,1 union all
   select m.id,d.depth+1 from v2_material_private.nodes m join descendants d on m.parent_id=d.id
   where m.source_id=n.source_id and d.depth<13
  ) select max(depth) into subtree_depth from descendants;
  if v2_material_private.parent_depth(n.source_id,p_parent,n.id)+subtree_depth>12
  then raise exception using errcode='22023',message='Depth limit';end if;
  n.parent_id:=p_parent;
 else
  if p_title is not null or p_sort_order is not null or p_parent is not null then raise exception using errcode='22023',message='Invalid archive or restore';end if;
  if p_action='archive' then
   if n.archived or exists(select 1 from v2_material_private.nodes where parent_id=n.id and not archived)
    then raise exception using errcode='55000',message='Archive children first';end if;
   n.archived:=true;
  else
   if not n.archived then raise exception using errcode='55000',message='Not archived';end if;
   perform v2_material_private.parent_depth(n.source_id,n.parent_id,n.id);
   n.archived:=false;
  end if;
 end if;
 update v2_material_private.nodes set title=n.title,sort_order=n.sort_order,parent_id=n.parent_id,archived=n.archived,revision=revision+1
 where id=n.id returning * into n;
 insert into v2_material_private.audit(node_id,actor_id,action,before_state,after_state) values(n.id,actor,p_action,prev,to_jsonb(n));
 return to_jsonb(n);
end $$;
create or replace function public.v2_get_upload_descriptor(p_request uuid,p_ordinal integer)
returns jsonb language plpgsql security definer set search_path='' as $$
declare b v2_upload_private.batches%rowtype; i v2_upload_private.items%rowtype;
 n v2_material_private.nodes%rowtype; parent_provider text;
begin
 perform pg_catalog.pg_advisory_xact_lock(62102,1);
 select * into b from v2_upload_private.batches where request_id=p_request;
 if not found or not exists(select 1 from public.admin_users where user_id=b.actor_id)
 then raise exception using errcode='42501',message='Reservation unavailable';end if;
 if b.control_state<>'active' then raise exception using errcode='55000',message='Batch not active';end if;
 perform v2_material_private.assert_source(b.source_id);
 if not exists(select 1 from v2_upload_private.roots where source_id=b.source_id and drive_root=b.root_id)
 then raise exception using errcode='55000',message='Root changed';end if;
 select * into i from v2_upload_private.items where request_id=p_request and ordinal=p_ordinal;
 if not found or i.provider_id is null then raise exception using errcode='55000',message='Item not allocated';end if;
 select * into n from v2_material_private.nodes where id=i.node_id and source_id=b.source_id and not archived;
 if not found then raise exception using errcode='55000',message='Node unavailable';end if;
 parent_provider:=b.root_id;
 if i.parent_ordinal is not null then
  select provider_id into parent_provider from v2_upload_private.items
   where request_id=p_request and ordinal=i.parent_ordinal and verified_at is not null;
  if parent_provider is null then raise exception using errcode='55000',message='Verify parent first';end if;
 end if;
 return jsonb_build_object('node_id',i.node_id,'provider_id',i.provider_id,'expected_parent',parent_provider,
 'kind',n.kind,'title',n.title,'expected_bytes',i.expected_bytes,'expected_sha256',i.expected_sha256,
 'state',case when i.verified_at is null then 'allocated' else 'verified' end);
end $$;

-- Private service-only checkpoint read; actor is the verified caller identity
-- supplied by the future broker, not an arbitrary browser request field.
create function public.v2_read_upload_checkpoint(p_actor uuid,p_request uuid,p_ordinal integer) returns jsonb
language plpgsql security definer set search_path='' as $$
declare d jsonb; i v2_upload_private.items%rowtype;
begin
 perform pg_catalog.pg_advisory_xact_lock(62102,1);
 if not exists(select 1 from v2_upload_private.batches where request_id=p_request and actor_id=p_actor)
 then raise exception using errcode='42501',message='Reservation unavailable';end if;
 d:=public.v2_get_upload_descriptor(p_request,p_ordinal);
 select * into i from v2_upload_private.items where request_id=p_request and ordinal=p_ordinal;
 return d||jsonb_build_object('transfer_revision',i.transfer_revision,'transfer_state',i.transfer_state,
 'acknowledged_bytes',i.acknowledged_bytes,'session_envelope',i.session_envelope);
end $$;
create function public.v2_save_upload_checkpoint(p_actor uuid,p_request uuid,p_ordinal integer,p_revision integer,
 p_event text,p_offset bigint default null,p_envelope jsonb default null) returns jsonb
language plpgsql security definer set search_path='' as $$
declare d jsonb; i v2_upload_private.items%rowtype;
begin
 d:=public.v2_read_upload_checkpoint(p_actor,p_request,p_ordinal);
 select * into i from v2_upload_private.items where request_id=p_request and ordinal=p_ordinal;
 if i.verified_at is not null or d->>'kind'<>'file' then raise exception using errcode='55000',message='Not a pending file';end if;
 if i.transfer_revision is distinct from p_revision then raise exception using errcode='PT409',message='Stale checkpoint';end if;
 if p_event='session' then
  if i.transfer_state<>'idle' or p_offset is distinct from 0::bigint or not v2_upload_private.valid_envelope(p_envelope)
  then raise exception using errcode='22023',message='Invalid session checkpoint';end if;
  i.session_envelope:=p_envelope;i.transfer_state:='session';
 elsif p_event='progress' then
  if i.transfer_state not in ('session','reconcile') or i.session_envelope is null or p_envelope is not null
   or p_offset is null or p_offset<i.acknowledged_bytes or p_offset>=i.expected_bytes
  then raise exception using errcode='22023',message='Invalid acknowledged offset';end if;
  i.acknowledged_bytes:=p_offset;i.transfer_state:='session';
 elsif p_event='needs_verification' then
  if i.transfer_state not in ('session','reconcile') or p_envelope is not null or p_offset is distinct from i.expected_bytes
  then raise exception using errcode='22023',message='Invalid completion checkpoint';end if;
  i.acknowledged_bytes:=p_offset;i.transfer_state:='needs_verification';i.session_envelope:=null;
 elsif p_event='uncertain' then
  if i.transfer_state not in ('idle','session','reconcile') or p_offset is not null or p_envelope is not null
  then raise exception using errcode='22023',message='Invalid reconciliation checkpoint';end if;
  i.transfer_state:='reconcile';
 else raise exception using errcode='22023',message='Unknown checkpoint event';end if;
 update v2_upload_private.items set acknowledged_bytes=i.acknowledged_bytes,transfer_state=i.transfer_state,
 session_envelope=i.session_envelope,transfer_revision=transfer_revision+1
 where request_id=p_request and ordinal=p_ordinal;
 return public.v2_read_upload_checkpoint(p_actor,p_request,p_ordinal);
end $$;
revoke all on function public.v2_control_upload(uuid,integer,text),public.v2_read_upload_checkpoint(uuid,uuid,integer),public.v2_save_upload_checkpoint(uuid,uuid,integer,integer,text,bigint,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.v2_control_upload(uuid,integer,text) to authenticated;
grant execute on function public.v2_read_upload_checkpoint(uuid,uuid,integer),public.v2_save_upload_checkpoint(uuid,uuid,integer,integer,text,bigint,jsonb) to service_role;
commit;
