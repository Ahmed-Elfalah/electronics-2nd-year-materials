begin;
insert into auth.sessions values ('00000000-0000-4000-8000-000000000111','00000000-0000-4000-8000-000000000001',now()+interval '1 hour');
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',true);
select set_config('request.jwt.claims','{"session_id":"00000000-0000-4000-8000-000000000111"}',true);
select public.v2_create_academic_node('source','ui','UI','oop-java');
reset role;
insert into v2_upload_private.roots select id,'syntheticRoot123' from public.v2_academic_sources where source_key='ui';
select set_config('fixture.source',(select id::text from public.v2_academic_sources where source_key='ui'),true);
set role authenticated;
select public.v2_reserve_upload('00000000-0000-4000-8000-000000000112',current_setting('fixture.source')::uuid,null,jsonb_build_array(jsonb_build_object('kind','file','title','one.pdf','parent_index',null,'bytes',123,'sha256',repeat('a',64))));
do $$ begin
 if jsonb_array_length(public.v2_list_upload_reservations(current_setting('fixture.source')::uuid))<>1 then raise exception 'owner list missing';end if;
 if public.v2_get_upload_reservation('00000000-0000-4000-8000-000000000112')->>'state'<>'active' then raise exception 'status failed';end if;
 perform public.v2_control_upload('00000000-0000-4000-8000-000000000112',1,'pause');
 begin perform public.v2_get_upload_reservation_internal('00000000-0000-4000-8000-000000000112');raise exception 'internal bypass';exception when insufficient_privilege then null;end;
end $$;
reset role;
delete from auth.sessions where id='00000000-0000-4000-8000-000000000111';
set role authenticated;
do $$ begin
 begin perform public.v2_get_upload_reservation('00000000-0000-4000-8000-000000000112');raise exception 'revoked session status allowed';exception when insufficient_privilege then null;end;
 begin perform public.v2_control_upload('00000000-0000-4000-8000-000000000112',2,'resume');raise exception 'revoked session control allowed';exception when insufficient_privilege then null;end;
 begin perform public.v2_list_upload_reservations(current_setting('fixture.source')::uuid);raise exception 'revoked session list allowed';exception when insufficient_privilege then null;end;
end $$;
reset role;
rollback;
select 'V2 upload UI session assertions passed' as result;
