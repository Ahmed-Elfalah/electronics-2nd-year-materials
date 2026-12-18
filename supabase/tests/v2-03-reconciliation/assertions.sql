begin;
insert into auth.sessions values ('00000000-0000-4000-8000-000000000111','00000000-0000-4000-8000-000000000001',now()+interval '1 hour');
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',true);
select set_config('request.jwt.claims','{"session_id":"00000000-0000-4000-8000-000000000111"}',true);
select public.v2_create_academic_node('source','recover','Recovery','oop-java');
reset role;
insert into v2_upload_private.roots select id,'syntheticRoot123' from public.v2_academic_sources where source_key='recover';
select set_config('fixture.source',(select id::text from public.v2_academic_sources where source_key='recover'),true);
set role authenticated;
do $$ declare sid uuid:=current_setting('fixture.source')::uuid; req uuid; m jsonb; i integer; x jsonb;
begin
 for i in 1..5 loop
  req:=('00000000-0000-4000-8000-00000000020'||i)::uuid;
  m:=jsonb_build_array(jsonb_build_object('kind','file','title','file'||i||'.pdf','parent_index',null,'bytes',123,'sha256',repeat('a',64)));
  perform public.v2_reserve_upload(req,sid,null,m);
 end loop;
 m:=jsonb_build_array(jsonb_build_object('kind','file','title','next.pdf','parent_index',null,'bytes',123,'sha256',repeat('a',64)));
 begin perform public.v2_reserve_upload(gen_random_uuid(),sid,null,m);raise exception 'quota bypass';exception when object_not_in_prerequisite_state then null;end;
 req:='00000000-0000-4000-8000-000000000201';
 perform public.v2_control_upload(req,1,'cancel');
 x:=public.v2_get_upload_reservation(req);
 if (x->>'can_finalize')::bool is distinct from true then raise exception 'unused not finalizable';end if;
 begin perform public.v2_finalize_unused_upload(req,1);raise exception 'stale finalize';exception when serialization_failure then null;end;
 x:=public.v2_finalize_unused_upload(req,2);
 if x->>'finalized_at' is null or x->>'state'<>'cancel_requested' or (x->>'can_finalize')::bool then raise exception 'finalization response';end if;
 if x<>public.v2_finalize_unused_upload(req,2) then raise exception 'finalization replay';end if;
 perform public.v2_reserve_upload('00000000-0000-4000-8000-000000000206',sid,null,m);
 begin perform v2_upload_private.operator_finalize_cancelled(req,3,'fixture-evidence',true);raise exception 'browser operator allowed';exception when insufficient_privilege then null;end;
end $$;
reset role;
set role service_role;
select set_config('fixture.claim',(public.v2_claim_upload_operation('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000202',0,'advance')->>'token'),true);
reset role;
do $$ begin
 begin perform v2_upload_private.operator_recover_claim('00000000-0000-4000-8000-000000000202',0,current_setting('fixture.claim')::uuid,'fixture-evidence',false);raise exception 'no quiescence accepted';exception when invalid_parameter_value then null;end;
 begin perform v2_upload_private.operator_recover_claim('00000000-0000-4000-8000-000000000202',0,gen_random_uuid(),'fixture-evidence',true);raise exception 'wrong claim accepted';exception when object_not_in_prerequisite_state then null;end;
 perform v2_upload_private.operator_recover_claim('00000000-0000-4000-8000-000000000202',0,current_setting('fixture.claim')::uuid,'fixture-evidence',true);
end $$;
set role service_role;
do $$ declare a jsonb; req uuid:='00000000-0000-4000-8000-000000000202'; actor uuid:='00000000-0000-4000-8000-000000000001';
begin
 begin perform public.v2_finish_upload_operation(actor,req,0,current_setting('fixture.claim')::uuid,'{"event":"uncertain"}');raise exception 'late finish accepted';exception when insufficient_privilege then null;end;
 a:=public.v2_claim_upload_operation(actor,req,0,'advance');
 perform public.v2_finish_upload_operation(actor,req,0,(a->>'token')::uuid,'{"event":"allocated","provider_id":"syntheticFile123"}');
 a:=public.v2_claim_upload_operation(actor,req,0,'advance');
 if a->>'operation'<>'start' then raise exception 'start expected';end if;
 perform set_config('fixture.claim2',a->>'token',true);
end $$;
reset role;
select v2_upload_private.operator_recover_claim('00000000-0000-4000-8000-000000000202',0,current_setting('fixture.claim2')::uuid,'fixture-evidence',true);
set role service_role;
do $$ declare a jsonb;begin
 a:=public.v2_claim_upload_operation('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000202',0,'advance');
 if a->>'operation'<>'verify' then raise exception 'blind start after uncertainty';end if;
end $$;
reset role;
set role authenticated;
select public.v2_control_upload('00000000-0000-4000-8000-000000000202',1,'cancel');
do $$ begin
 begin perform public.v2_finalize_unused_upload('00000000-0000-4000-8000-000000000202',2);raise exception 'allocated batch owner-finalized';exception when object_not_in_prerequisite_state then null;end;
end $$;
reset role;
select v2_upload_private.operator_finalize_cancelled('00000000-0000-4000-8000-000000000202',2,'fixture-review',true);
set role authenticated;
do $$ begin
 if public.v2_get_upload_reservation('00000000-0000-4000-8000-000000000202')->>'finalized_at' is null then raise exception 'quarantine status';end if;
end $$;
reset role;
do $$ begin
 if (select count(*) from v2_upload_private.reconciliation_audit)<>4 then raise exception 'audit count';end if;
 if (select count(*) from v2_material_private.nodes)<>6 or (select count(*) from v2_upload_private.items)<>6 then raise exception 'records lost';end if;
 if not exists(select 1 from v2_upload_private.items where provider_id='syntheticFile123') then raise exception 'provider evidence lost';end if;
 if exists(select 1 from v2_upload_private.operations) then raise exception 'claim remains';end if;
end $$;
rollback;
select 'V2 reconciliation assertions passed' as result;
