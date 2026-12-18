begin;
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',true);
select public.v2_create_academic_node('source','integration','Integration','oop-java');
reset role;
insert into v2_upload_private.roots select id,'syntheticRoot123' from public.v2_academic_sources where source_key='integration';
select set_config('fixture.source',(select id::text from public.v2_academic_sources where source_key='integration'),true);
set role authenticated;
select public.v2_reserve_upload('00000000-0000-4000-8000-000000000104',current_setting('fixture.source')::uuid,null,
 jsonb_build_array(jsonb_build_object('kind','file','title','one.pdf','parent_index',null,'bytes',123,'sha256',repeat('a',64))));
do $$ begin
 begin perform public.v2_claim_upload_operation(auth.uid(),null,0,'advance');raise exception 'browser claim';exception when insufficient_privilege then null;end;
end $$;
reset role;
set role service_role;
do $$ declare req uuid:='00000000-0000-4000-8000-000000000104'; actor uuid:='00000000-0000-4000-8000-000000000001'; a jsonb; d jsonb; t uuid; x jsonb;
 envelope jsonb:=jsonb_build_object('v',1,'kid','fixture','iv',repeat('a',24),'ct',repeat('b',64));
begin
 begin perform public.v2_claim_upload_operation(gen_random_uuid(),req,0,'advance');raise exception 'wrong owner';exception when insufficient_privilege then null;end;
 begin perform public.v2_allocate_upload_provider_id(req,0,'syntheticFile123');raise exception 'legacy bypass';exception when insufficient_privilege then null;end;
 a:=public.v2_claim_upload_operation(actor,req,0,'advance');t:=(a->>'token')::uuid;
 if a->>'operation'<>'allocate' then raise exception 'wrong operation';end if;
 begin perform public.v2_claim_upload_operation(actor,req,0,'advance');raise exception 'second claim';exception when object_not_in_prerequisite_state then null;end;
 begin perform public.v2_finish_upload_operation(actor,req,0,gen_random_uuid(),'{"event":"uncertain"}');raise exception 'wrong token';exception when insufficient_privilege then null;end;
 x:=public.v2_finish_upload_operation(actor,req,0,t,'{"event":"allocated","provider_id":"syntheticFile123"}');
 if x->>'state'<>'allocated' then raise exception 'allocation';end if;
 a:=public.v2_claim_upload_operation(actor,req,0,'advance');t:=(a->>'token')::uuid;
 if a->>'operation'<>'start' then raise exception 'start';end if;
 perform public.v2_finish_upload_operation(actor,req,0,t,jsonb_build_object('event','session','envelope',envelope));
 begin perform public.v2_claim_upload_operation(actor,req,0,'chunk',1,122);raise exception 'bad offset';exception when invalid_parameter_value then null;end;
 a:=public.v2_claim_upload_operation(actor,req,0,'chunk',0,123);t:=(a->>'token')::uuid;
 perform public.v2_finish_upload_operation(actor,req,0,t,'{"event":"uncertain"}');
 begin perform public.v2_claim_upload_operation(actor,req,0,'chunk',0,123);raise exception 'retry without probe';exception when invalid_parameter_value then null;end;
 a:=public.v2_claim_upload_operation(actor,req,0,'advance');t:=(a->>'token')::uuid;
 if a->>'operation'<>'probe' then raise exception 'probe required';end if;
 perform public.v2_finish_upload_operation(actor,req,0,t,'{"event":"progress","offset":0}');
 a:=public.v2_claim_upload_operation(actor,req,0,'chunk',0,123);t:=(a->>'token')::uuid;
 perform public.v2_finish_upload_operation(actor,req,0,t,'{"event":"needs_verification","offset":123}');
 a:=public.v2_claim_upload_operation(actor,req,0,'advance');t:=(a->>'token')::uuid;d:=a->'descriptor';
 if a->>'operation'<>'verify' then raise exception 'verify required';end if;
 x:=public.v2_finish_upload_operation(actor,req,0,t,jsonb_build_object('event','verified','metadata',jsonb_build_object(
 'id',d->>'provider_id','name',d->>'title','parents',jsonb_build_array(d->>'expected_parent'),'mimeType','application/pdf','trashed',false,'size','123','sha256Checksum',repeat('a',64),'appProperties',jsonb_build_object('portalNode',d->>'node_id'))));
 if x->>'state'<>'verified' or x ? 'session_envelope' then raise exception 'verification response';end if;
end $$;
reset role;
do $$ begin
 if exists(select 1 from v2_upload_private.operations) or not exists(select 1 from v2_upload_private.items where verified_at is not null and session_envelope is null) then raise exception 'final state';end if;
end $$;
rollback;
select 'V2-03C2D broker operation assertions passed' as result;
