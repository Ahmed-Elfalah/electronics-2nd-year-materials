begin;
insert into public.admin_users values ('00000000-0000-4000-8000-000000000004');
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',true);
select public.v2_create_academic_node('source','lifecycle','Lifecycle','oop-java');
reset role;
insert into v2_upload_private.roots select id,'syntheticRoot123' from public.v2_academic_sources where source_key='lifecycle';
select set_config('fixture.source',(select id::text from public.v2_academic_sources where source_key='lifecycle'),true);
set role authenticated;
do $$ declare a jsonb; sid uuid:=current_setting('fixture.source')::uuid; req uuid:='00000000-0000-4000-8000-000000000103'; folder uuid; outside_node uuid;
begin
 a:=public.v2_reserve_upload(req,sid,null,jsonb_build_array(
 jsonb_build_object('kind','folder','title','Lectures','parent_index',null,'bytes',0,'sha256',null),
 jsonb_build_object('kind','file','title','one.pdf','parent_index',0,'bytes',123,'sha256',repeat('a',64))));
 folder:=(a->'items'->0->>'node_id')::uuid;
 outside_node:=(public.v2_create_material_node(sid,null,'folder','Outside')->>'id')::uuid;
 begin perform public.v2_create_material_node(sid,folder,'file','Bypass.pdf');raise exception 'insert under reserved folder';exception when object_not_in_prerequisite_state then null;end;
 begin perform public.v2_change_material_node(outside_node,1,'move',null,null,folder);raise exception 'move into reserved folder';exception when object_not_in_prerequisite_state then null;end;
 begin perform public.v2_read_upload_checkpoint(auth.uid(),req,0);raise exception 'browser checkpoint access';exception when insufficient_privilege then null;end;
end $$;
reset role;
set role service_role;
do $$ declare req uuid:='00000000-0000-4000-8000-000000000103'; actor uuid:='00000000-0000-4000-8000-000000000001'; d jsonb; x jsonb;
 envelope jsonb:=jsonb_build_object('v',1,'kid','fixture','iv',repeat('a',24),'ct',repeat('b',64));
begin
 perform public.v2_allocate_upload_provider_id(req,0,'syntheticFolder123');
 d:=public.v2_get_upload_descriptor(req,0);
 perform public.v2_verify_upload_item(req,0,jsonb_build_object('id',d->>'provider_id','name',d->>'title','parents',jsonb_build_array(d->>'expected_parent'),'mimeType','application/vnd.google-apps.folder','trashed',false,'appProperties',jsonb_build_object('portalNode',d->>'node_id')));
 perform public.v2_allocate_upload_provider_id(req,1,'syntheticFile123');
 begin perform public.v2_read_upload_checkpoint('00000000-0000-4000-8000-000000000004',req,1);raise exception 'wrong owner';exception when insufficient_privilege then null;end;
 begin perform public.v2_save_upload_checkpoint(actor,req,1,1,'session',0,'{"uri":"https://example.invalid"}');raise exception 'plaintext accepted';exception when invalid_parameter_value then null;end;
 x:=public.v2_save_upload_checkpoint(actor,req,1,1,'session',0,envelope);
 if (x->>'transfer_revision')::int<>2 then raise exception 'bad revision';end if;
 x:=public.v2_save_upload_checkpoint(actor,req,1,2,'progress',50);
 begin perform public.v2_save_upload_checkpoint(actor,req,1,2,'progress',60);raise exception 'stale accepted';exception when serialization_failure then null;end;
 begin perform public.v2_save_upload_checkpoint(actor,req,1,3,'progress',20);raise exception 'offset regression';exception when invalid_parameter_value then null;end;
 x:=public.v2_save_upload_checkpoint(actor,req,1,3,'uncertain');
 if x->>'transfer_state'<>'reconcile' or (x->>'acknowledged_bytes')::int<>50 or x->'session_envelope'<>envelope then raise exception 'recovery checkpoint lost';end if;
end $$;
reset role;
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000004',true);
do $$ begin
 begin perform public.v2_control_upload('00000000-0000-4000-8000-000000000103',1,'pause');raise exception 'other admin control';exception when object_not_in_prerequisite_state then null;end;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',true);
do $$ declare req uuid:='00000000-0000-4000-8000-000000000103'; x jsonb;
begin
 x:=public.v2_control_upload(req,1,'pause');
 if x->>'state'<>'paused' or x::text like '%session_envelope%' or x->'items'->0->>'state'<>'verified' then raise exception 'bad safe status';end if;
 begin perform public.v2_control_upload(req,1,'resume');raise exception 'stale control';exception when serialization_failure then null;end;
end $$;
reset role;
set role service_role;
do $$ begin
 begin perform public.v2_read_upload_checkpoint('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000103',1);raise exception 'paused checkpoint allowed';exception when object_not_in_prerequisite_state then null;end;
end $$;
reset role;
set role authenticated;
select public.v2_control_upload('00000000-0000-4000-8000-000000000103',2,'resume');
reset role;
set role service_role;
do $$ declare req uuid:='00000000-0000-4000-8000-000000000103'; actor uuid:='00000000-0000-4000-8000-000000000001'; x jsonb;
begin
 x:=public.v2_read_upload_checkpoint(actor,req,1);
 if (x->>'acknowledged_bytes')::int<>50 or x->>'transfer_state'<>'reconcile' then raise exception 'resume lost checkpoint';end if;
 x:=public.v2_save_upload_checkpoint(actor,req,1,4,'progress',100);
end $$;
reset role;
set role authenticated;
select public.v2_control_upload('00000000-0000-4000-8000-000000000103',3,'cancel');
do $$ begin
 begin perform public.v2_control_upload('00000000-0000-4000-8000-000000000103',4,'resume');raise exception 'cancelled resumed';exception when object_not_in_prerequisite_state then null;end;
end $$;
reset role;
set role service_role;
do $$ begin
 begin perform public.v2_save_upload_checkpoint('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000103',1,5,'needs_verification',123);raise exception 'cancelled progress allowed';exception when object_not_in_prerequisite_state then null;end;
end $$;
reset role;
do $$ begin
 if (select count(*) from v2_upload_private.control_audit)<>3 or (select count(*) from v2_upload_private.items)<>2 then raise exception 'control audit or preservation';end if;
 if not exists(select 1 from v2_upload_private.items where ordinal=1 and acknowledged_bytes=100 and session_envelope is not null) then raise exception 'reconciliation evidence lost';end if;
end $$;
rollback;
select 'V2-03C2C lifecycle assertions passed' as result;
