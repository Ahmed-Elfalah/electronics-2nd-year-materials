-- Isolated candidate, not a hosted migration. Trusted service broker only.
begin;
set local lock_timeout='3s';
set local statement_timeout='15s';
alter table v2_upload_private.items add column verified_at timestamptz,
 add column verified_metadata jsonb,
 add constraint v2_upload_verified_pair check((verified_at is null)=(verified_metadata is null)),
 add constraint v2_upload_verified_allocated check(verified_at is null or provider_id is not null);

-- Derive all expected metadata server-side. The broker must independently
-- authorize caller ownership before invoking this service-only RPC.
create function public.v2_get_upload_descriptor(p_request uuid,p_ordinal integer)
returns jsonb language plpgsql security definer set search_path='' as $$
declare b v2_upload_private.batches%rowtype; i v2_upload_private.items%rowtype;
 n v2_material_private.nodes%rowtype; parent_provider text;
begin
 perform pg_catalog.pg_advisory_xact_lock(62102,1);
 select * into b from v2_upload_private.batches where request_id=p_request;
 if not found or not exists(select 1 from public.admin_users where user_id=b.actor_id)
 then raise exception using errcode='42501',message='Reservation unavailable';end if;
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

-- Trust boundary: only the backend may submit independently read provider metadata.
-- This RPC checks consistency, not the authenticity of a service-role caller's evidence.
create function public.v2_verify_upload_item(p_request uuid,p_ordinal integer,p_metadata jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare d jsonb; clean jsonb; mime text; previous jsonb;
begin
 d:=public.v2_get_upload_descriptor(p_request,p_ordinal);
 if jsonb_typeof(p_metadata) is distinct from 'object' or octet_length(p_metadata::text)>8192
 or p_metadata->>'id' is distinct from d->>'provider_id'
 or p_metadata->>'name' is distinct from d->>'title'
 or p_metadata->'parents' is distinct from jsonb_build_array(d->>'expected_parent')
 or p_metadata->'trashed' is distinct from 'false'::jsonb
 or p_metadata->'appProperties'->>'portalNode' is distinct from d->>'node_id'
 then raise exception using errcode='22023',message='Provider metadata mismatch';end if;
 mime:=p_metadata->>'mimeType';
 if d->>'kind'='folder' then
  if mime is distinct from 'application/vnd.google-apps.folder' then raise exception using errcode='22023',message='Folder mismatch';end if;
 else
  if mime is null or mime='' or mime like 'application/vnd.google-apps.%'
   or jsonb_typeof(p_metadata->'size') is distinct from 'string'
   or p_metadata->>'size' is distinct from d->>'expected_bytes'
   or p_metadata->>'sha256Checksum' is distinct from d->>'expected_sha256'
  then raise exception using errcode='22023',message='File content mismatch';end if;
 end if;
 clean:=jsonb_build_object('id',d->>'provider_id','name',d->>'title','parents',p_metadata->'parents',
  'mimeType',mime,'trashed',false,'appProperties',jsonb_build_object('portalNode',d->>'node_id'));
 if d->>'kind'='file' then clean:=clean||jsonb_build_object('size',p_metadata->>'size','sha256Checksum',p_metadata->>'sha256Checksum');end if;
 select verified_metadata into previous from v2_upload_private.items where request_id=p_request and ordinal=p_ordinal;
 if previous is not null and previous<>clean then raise exception using errcode='22023',message='Verified evidence changed';end if;
 update v2_upload_private.items set verified_at=now(),verified_metadata=clean where request_id=p_request and ordinal=p_ordinal and verified_at is null;
 return jsonb_build_object('node_id',d->>'node_id','state','verified');
end $$;
revoke all on function public.v2_get_upload_descriptor(uuid,integer),public.v2_verify_upload_item(uuid,integer,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.v2_get_upload_descriptor(uuid,integer),public.v2_verify_upload_item(uuid,integer,jsonb) to service_role;
commit;
