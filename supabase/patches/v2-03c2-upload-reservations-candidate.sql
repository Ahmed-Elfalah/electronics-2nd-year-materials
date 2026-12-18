-- Candidate only; disposable PG17 fixture, never apply to hosted project yet.
begin;
set local lock_timeout='3s';
set local statement_timeout='15s';
create schema v2_upload_private;
revoke all on schema v2_upload_private from public,anon,authenticated,service_role;
-- Provision only by reviewed operator SQL, not by a browser or a public RPC.
create table v2_upload_private.roots(
 source_id uuid primary key references public.v2_academic_sources(id) on delete restrict,
 drive_root text not null unique check(drive_root ~ '^[A-Za-z0-9_-]{10,150}$')
);
create table v2_upload_private.batches(
 request_id uuid primary key,
 actor_id uuid not null,
 source_id uuid not null references public.v2_academic_sources(id) on delete restrict,
 parent_id uuid references v2_material_private.nodes(id) on delete restrict,
 root_id text not null,
 manifest jsonb not null,
 created_at timestamptz not null default now()
);
create table v2_upload_private.items(
 request_id uuid not null references v2_upload_private.batches(request_id) on delete restrict,
 ordinal integer not null check(ordinal>=0),
 parent_ordinal integer,
 node_id uuid not null unique references v2_material_private.nodes(id) on delete restrict,
 expected_bytes bigint not null check(expected_bytes between 0 and 52428800),
 expected_sha256 text check(expected_sha256 ~ '^[0-9a-f]{64}$'),
 provider_id text unique check(provider_id ~ '^[A-Za-z0-9_-]{10,150}$'),
 allocated_at timestamptz,
 primary key(request_id,ordinal),
 foreign key(request_id,parent_ordinal) references v2_upload_private.items(request_id,ordinal),
 check(parent_ordinal is null or parent_ordinal<ordinal),
 check((provider_id is null)=(allocated_at is null))
);
alter table v2_upload_private.roots enable row level security;
alter table v2_upload_private.batches enable row level security;
alter table v2_upload_private.items enable row level security;
revoke all on v2_upload_private.roots,v2_upload_private.batches,v2_upload_private.items from public,anon,authenticated,service_role;

-- Preserve reserved paths until provider verification and cancellation are designed.
create function v2_upload_private.guard_reserved_path() returns trigger
language plpgsql set search_path='' as $$
begin
 if exists(
  with recursive descendants(id,depth) as (
   select old.id,1 union all
   select n.id,d.depth+1 from v2_material_private.nodes n join descendants d on n.parent_id=d.id where d.depth<13
  )
  select 1 from descendants d join v2_upload_private.items i on i.node_id=d.id
 ) then raise exception using errcode='55000',message='Upload reservation locks this path';end if;
 if tg_op='DELETE' then return old;end if;
 return new;
end $$;
revoke all on function v2_upload_private.guard_reserved_path() from public,anon,authenticated,service_role;
create trigger v2_upload_guard_path before update or delete on v2_material_private.nodes
 for each row execute function v2_upload_private.guard_reserved_path();

create function public.v2_get_upload_reservation(p_request uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare b v2_upload_private.batches%rowtype; result jsonb;
begin
 if auth.uid() is null or public.is_admin() is distinct from true then raise exception using errcode='42501',message='Admin required';end if;
 select * into b from v2_upload_private.batches where request_id=p_request and actor_id=auth.uid();
 if not found then raise exception using errcode='55000',message='Reservation unavailable';end if;
 select jsonb_build_object('request_id',b.request_id,'source_id',b.source_id,'parent_id',b.parent_id,
  'items',coalesce(jsonb_agg(jsonb_build_object('ordinal',i.ordinal,'node_id',i.node_id,
  'state',case when i.provider_id is null then 'reserved' else 'allocated' end) order by i.ordinal),'[]'::jsonb))
 into result from v2_upload_private.items i where i.request_id=b.request_id;
 return result;
end $$;

-- Manifest: [{kind,title,parent_index,bytes,sha256}], parent index is zero-based.
-- Same request UUID, actor, target and exact JSONB manifest returns existing reservation.
create function public.v2_reserve_upload(p_request uuid,p_source uuid,p_parent uuid,p_manifest jsonb)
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
 if (select count(*) from v2_upload_private.batches where actor_id=actor)>=5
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
  nid:=(public.v2_create_material_node(p_source,pid,k,nm,0)->>'id')::uuid;
  insert into v2_upload_private.items(request_id,ordinal,parent_ordinal,node_id,expected_bytes,expected_sha256)
  values(p_request,idx,pi,nid,sz,hs);
  idx:=idx+1;
 end loop;
 if file_count=0 then raise exception using errcode='22023',message='Batch must include a file';end if;
 return public.v2_get_upload_reservation(p_request);
end $$;

-- Internal future broker only: reserve provider-generated ID before any external creation.
-- Not proof of creation, content, parent existence or upload completion.
create function public.v2_allocate_upload_provider_id(p_request uuid,p_ordinal integer,p_provider_id text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare b v2_upload_private.batches%rowtype; i v2_upload_private.items%rowtype; parent_provider text;
begin
 if p_provider_id is null or p_provider_id !~ '^[A-Za-z0-9_-]{10,150}$' then raise exception using errcode='22023',message='Invalid provider ID';end if;
 perform pg_catalog.pg_advisory_xact_lock(62102,1);
 select * into b from v2_upload_private.batches where request_id=p_request;
 if not found or not exists(select 1 from public.admin_users where user_id=b.actor_id)
 then raise exception using errcode='42501',message='Reservation unavailable';end if;
 perform v2_material_private.assert_source(b.source_id);
 if not exists(select 1 from v2_upload_private.roots where source_id=b.source_id and drive_root=b.root_id)
 then raise exception using errcode='55000',message='Root changed';end if;
 select * into i from v2_upload_private.items where request_id=p_request and ordinal=p_ordinal;
 if not found then raise exception using errcode='55000',message='Item unavailable';end if;
 parent_provider:=b.root_id;
 if i.parent_ordinal is not null then
  select provider_id into parent_provider from v2_upload_private.items where request_id=p_request and ordinal=i.parent_ordinal;
  if parent_provider is null then raise exception using errcode='55000',message='Allocate parent first';end if;
 end if;
 if exists(select 1 from v2_upload_private.roots where drive_root=p_provider_id)
 then raise exception using errcode='22023',message='Provider ID collides with root';end if;
 if i.provider_id is not null and i.provider_id<>p_provider_id
 then raise exception using errcode='22023',message='Provider ID already bound';end if;
 if i.provider_id is null then
  update v2_upload_private.items set provider_id=p_provider_id,allocated_at=now()
  where request_id=p_request and ordinal=p_ordinal;
 end if;
 return jsonb_build_object('node_id',i.node_id,'provider_id',p_provider_id,'expected_parent',parent_provider,
  'expected_bytes',i.expected_bytes,'expected_sha256',i.expected_sha256,'state','allocated');
end $$;
revoke all on function public.v2_get_upload_reservation(uuid),public.v2_reserve_upload(uuid,uuid,uuid,jsonb),public.v2_allocate_upload_provider_id(uuid,integer,text) from public,anon,authenticated,service_role;
grant execute on function public.v2_get_upload_reservation(uuid),public.v2_reserve_upload(uuid,uuid,uuid,jsonb) to authenticated;
grant execute on function public.v2_allocate_upload_provider_id(uuid,integer,text) to service_role;
commit;
