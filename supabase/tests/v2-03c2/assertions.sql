-- Synthetic IDs and hashes only; no provider network calls.
begin;
insert into public.admin_users values ('00000000-0000-4000-8000-000000000004');
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',true);
select public.v2_create_academic_node('source','upload','Upload','oop-java');
reset role;
insert into v2_upload_private.roots select id,'syntheticRoot123' from public.v2_academic_sources where source_key='upload';
select set_config('fixture.source',(select id::text from public.v2_academic_sources where source_key='upload'),true);
select set_config('fixture.manifest',jsonb_build_array(
 jsonb_build_object('kind','folder','title','Lectures','parent_index',null,'bytes',0,'sha256',null),
 jsonb_build_object('kind','file','title','one.pdf','parent_index',0,'bytes',123,'sha256',repeat('a',64))
 )::text,true);
set role anon;
do $$ begin
 begin perform public.v2_reserve_upload(null,null,null,null);raise exception 'anon permitted';exception when insufficient_privilege then null;end;
end $$;
reset role;
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000002',true);
do $$ begin
 begin perform public.v2_reserve_upload(null,null,null,null);raise exception 'student permitted';exception when insufficient_privilege then null;end;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',true);
do $$ declare sid uuid:=current_setting('fixture.source')::uuid; req uuid:='00000000-0000-4000-8000-000000000101'; m jsonb:=current_setting('fixture.manifest')::jsonb; a jsonb; b jsonb; folder uuid;
begin
 a:=public.v2_reserve_upload(req,sid,null,m);
 b:=public.v2_reserve_upload(req,sid,null,m);
 if a<>b or jsonb_array_length(a->'items')<>2 then raise exception 'idempotency failed';end if;
 folder:=(a->'items'->0->>'node_id')::uuid;
 begin perform public.v2_reserve_upload(req,sid,null,jsonb_set(m,'{1,bytes}','124'));raise exception 'request drift accepted';exception when invalid_parameter_value then null;end;
 begin perform public.v2_reserve_upload(gen_random_uuid(),sid,null,m);raise exception 'duplicate accepted';exception when unique_violation then null;end;
 begin perform public.v2_reserve_upload(gen_random_uuid(),sid,null,jsonb_set(jsonb_set(m,'{0,title}','"Other"'),'{1,parent_index}','1'));raise exception 'forward parent accepted';exception when invalid_parameter_value then null;end;
 begin perform public.v2_change_material_node(folder,1,'edit','Renamed',0);raise exception 'reserved path changed';exception when object_not_in_prerequisite_state then null;end;
 begin perform public.v2_allocate_upload_provider_id(req,0,'syntheticFolder123');raise exception 'browser allocation permitted';exception when insufficient_privilege then null;end;
 begin perform * from v2_upload_private.items;raise exception 'private table accessible';exception when insufficient_privilege then null;end;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000004',true);
do $$ begin
 begin perform public.v2_get_upload_reservation('00000000-0000-4000-8000-000000000101');raise exception 'cross-admin read permitted';exception when object_not_in_prerequisite_state then null;end;
end $$;
reset role;
set role service_role;
do $$ declare req uuid:='00000000-0000-4000-8000-000000000101'; a jsonb;
begin
 begin perform public.v2_allocate_upload_provider_id(req,1,'syntheticFile123');raise exception 'child before parent';exception when object_not_in_prerequisite_state then null;end;
 a:=public.v2_allocate_upload_provider_id(req,0,'syntheticFolder123');
 if a->>'expected_parent'<>'syntheticRoot123' then raise exception 'wrong root';end if;
 if a<>public.v2_allocate_upload_provider_id(req,0,'syntheticFolder123') then raise exception 'allocation replay changed';end if;
 begin perform public.v2_allocate_upload_provider_id(req,0,'differentFolder123');raise exception 'ID replacement accepted';exception when invalid_parameter_value then null;end;
 a:=public.v2_allocate_upload_provider_id(req,1,'syntheticFile123');
 if a->>'expected_parent'<>'syntheticFolder123' or a->>'expected_sha256'<>repeat('a',64) or a->>'state'<>'allocated' then raise exception 'allocation mismatch';end if;
end $$;
reset role;
do $$ begin
 if (select count(*) from v2_upload_private.batches)<>1 or (select count(*) from v2_upload_private.items)<>2 or (select count(*) from v2_material_private.nodes)<>2 then raise exception 'failed reservation left records';end if;
 if exists(select 1 from v2_upload_private.items where provider_id is null) then raise exception 'allocation missing';end if;
end $$;
rollback;
select 'V2-03C2A reservation assertions passed' as result;
