begin;
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',true);
select public.v2_create_academic_node('source','broker','Broker','oop-java');
reset role;
insert into v2_upload_private.roots select id,'syntheticRoot123' from public.v2_academic_sources where source_key='broker';
select set_config('fixture.source',(select id::text from public.v2_academic_sources where source_key='broker'),true);
set role authenticated;
select public.v2_reserve_upload('00000000-0000-4000-8000-000000000102',current_setting('fixture.source')::uuid,null,
 jsonb_build_array(jsonb_build_object('kind','folder','title','Lectures','parent_index',null,'bytes',0,'sha256',null),
 jsonb_build_object('kind','file','title','one.pdf','parent_index',0,'bytes',123,'sha256',repeat('a',64))));
do $$ begin
 begin perform public.v2_verify_upload_item(null,null,null);raise exception 'browser verification permitted';exception when insufficient_privilege then null;end;
 begin perform public.v2_get_upload_descriptor(null,null);raise exception 'browser descriptor permitted';exception when insufficient_privilege then null;end;
end $$;
reset role;
set role service_role;
do $$ declare req uuid:='00000000-0000-4000-8000-000000000102'; d jsonb;m jsonb; result jsonb;
begin
 perform public.v2_allocate_upload_provider_id(req,0,'syntheticFolder123');
 perform public.v2_allocate_upload_provider_id(req,1,'syntheticFile123');
 begin perform public.v2_get_upload_descriptor(req,1);raise exception 'unverified parent accepted';exception when object_not_in_prerequisite_state then null;end;
 d:=public.v2_get_upload_descriptor(req,0);
 m:=jsonb_build_object('id',d->>'provider_id','name',d->>'title','parents',jsonb_build_array(d->>'expected_parent'),'mimeType','application/vnd.google-apps.folder','trashed',false,'appProperties',jsonb_build_object('portalNode',d->>'node_id'));
 perform public.v2_verify_upload_item(req,0,m);
 d:=public.v2_get_upload_descriptor(req,1);
 m:=jsonb_build_object('id',d->>'provider_id','name',d->>'title','parents',jsonb_build_array(d->>'expected_parent'),'mimeType','application/pdf','trashed',false,'size','123','sha256Checksum',repeat('a',64),'appProperties',jsonb_build_object('portalNode',d->>'node_id'));
 begin perform public.v2_verify_upload_item(req,1,jsonb_set(m,'{size}','"124"'));raise exception 'wrong size accepted';exception when invalid_parameter_value then null;end;
 begin perform public.v2_verify_upload_item(req,1,m-'sha256Checksum');raise exception 'missing hash accepted';exception when invalid_parameter_value then null;end;
 begin perform public.v2_verify_upload_item(req,1,jsonb_set(m,'{parents}','["wrongParent"]'));raise exception 'wrong parent accepted';exception when invalid_parameter_value then null;end;
 begin perform public.v2_verify_upload_item(req,1,jsonb_set(m,'{appProperties}','{}'));raise exception 'wrong marker accepted';exception when invalid_parameter_value then null;end;
 result:=public.v2_verify_upload_item(req,1,m);
 if result->>'state'<>'verified' or result<>public.v2_verify_upload_item(req,1,m) then raise exception 'verification replay failed';end if;
 if public.v2_get_upload_descriptor(req,1)->>'state'<>'verified' then raise exception 'not verified';end if;
end $$;
reset role;
do $$ begin
 if (select count(*) from v2_upload_private.items where verified_at is not null)<>2 then raise exception 'verification count';end if;
 if exists(select 1 from v2_upload_private.items where verified_metadata is null) then raise exception 'missing evidence';end if;
end $$;
rollback;
select 'V2-03C2B verification assertions passed' as result;
