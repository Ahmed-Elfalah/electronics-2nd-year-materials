begin;
insert into auth.sessions values ('00000000-0000-4000-8000-000000000111','00000000-0000-4000-8000-000000000001',now()+interval '1 hour');
insert into v2_sync_private.scopes(scope_key,root_id) values ('fixture','syntheticRoot123');
select set_config('fixture.inventory','{"rootId":"syntheticRoot123","complete":true,"errors":[],"entries":[{"id":"syntheticRoot123","name":"Root","kind":"folder","parentId":null},{"id":"syntheticFile123","name":"File","kind":"file","parentId":"syntheticRoot123"}]}',true);
select set_config('fixture.baseline','[{"id":"syntheticMissing123","name":null,"resourceKeys":["stable-key"]}]',true);
select set_config('fixture.proposals','[{"type":"new_file","driveId":"syntheticFile123"},{"type":"not_observed_review","driveId":"syntheticMissing123","resourceKeys":["stable-key"]}]',true);
set role service_role;
do $$ declare id uuid:='00000000-0000-4000-8000-000000000401'; inv jsonb:=current_setting('fixture.inventory')::jsonb; b jsonb:=current_setting('fixture.baseline')::jsonb; p jsonb:=current_setting('fixture.proposals')::jsonb; t timestamptz:=now()-interval '2 minutes'; a jsonb;
begin
 a:=public.v2_record_drive_snapshot(id,'fixture',t,repeat('a',40),inv,b,p);
 if a<>public.v2_record_drive_snapshot(id,'fixture',t,repeat('a',40),inv,b,p) then raise exception 'replay changed';end if;
 begin perform public.v2_record_drive_snapshot(id,'fixture',t,repeat('b',40),inv,b,p);raise exception 'id reused';exception when invalid_parameter_value then null;end;
 begin perform public.v2_record_drive_snapshot(gen_random_uuid(),'fixture',t-interval '1 minute',repeat('a',40),inv,b,p);raise exception 'stale scan accepted';exception when serialization_failure then null;end;
 begin perform public.v2_record_drive_snapshot(gen_random_uuid(),'fixture',now(),repeat('a',40),jsonb_set(jsonb_set(inv,'{complete}','false'),'{errors}','["HTTP_403"]'),b,p);raise exception 'absence from partial scan accepted';exception when invalid_parameter_value then null;end;
 begin perform public.v2_list_drive_review_scopes();raise exception 'service review exposed';exception when insufficient_privilege then null;end;
end $$;
reset role;
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',true);
select set_config('request.jwt.claims','{"session_id":"00000000-0000-4000-8000-000000000111"}',true);
do $$ declare sid uuid:='00000000-0000-4000-8000-000000000401'; result jsonb; pid bigint;
begin
 if jsonb_array_length(public.v2_list_drive_review_scopes())<>1 then raise exception 'scope list';end if;
 result:=public.v2_list_drive_review(sid,0,1);
 if jsonb_array_length(result->'items')<>1 then raise exception 'page size';end if;
 pid:=(result->'items'->0->>'id')::bigint;
 if jsonb_array_length(public.v2_list_drive_review(sid,pid,1)->'items')<>1 then raise exception 'cursor';end if;
 result:=public.v2_review_drive_proposal(sid,pid,1,'reviewed');
 if result->>'decision'<>'reviewed' then raise exception 'decision';end if;
 begin perform public.v2_review_drive_proposal(sid,pid,1,'deferred');raise exception 'stale edit';exception when serialization_failure then null;end;
 begin perform public.v2_record_drive_snapshot(null,null,null,null,null,null,null);raise exception 'browser ingest';exception when insufficient_privilege then null;end;
 begin perform * from v2_sync_private.snapshots;raise exception 'private data';exception when insufficient_privilege then null;end;
end $$;
reset role;
set role service_role;
select public.v2_record_drive_snapshot('00000000-0000-4000-8000-000000000402','fixture',now(),repeat('a',40),
 jsonb_set(jsonb_set(current_setting('fixture.inventory')::jsonb,'{complete}','false'),'{errors}','["HTTP_403"]'),current_setting('fixture.baseline')::jsonb,'[]');
reset role;
set role authenticated;
do $$ declare sid uuid:='00000000-0000-4000-8000-000000000401'; pid bigint;
begin
 if (public.v2_list_drive_review(sid)->>'current')::boolean then raise exception 'old snapshot current';end if;
 pid:=(public.v2_list_drive_review(sid)->'items'->0->>'id')::bigint;
 begin perform public.v2_review_drive_proposal(sid,pid,2,'deferred');raise exception 'superseded decision';exception when serialization_failure then null;end;
end $$;
reset role;
delete from auth.sessions where id='00000000-0000-4000-8000-000000000111';
set role authenticated;
do $$ begin
 begin perform public.v2_list_drive_review_scopes();raise exception 'revoked session';exception when insufficient_privilege then null;end;
end $$;
reset role;
do $$ begin
 if (select count(*) from v2_sync_private.snapshots)<>2 or (select count(*) from v2_sync_private.audit)<>1 then raise exception 'audit/snapshot mismatch';end if;
 if (select count(*) from v2_material_private.nodes)<>0 then raise exception 'material mutated';end if;
end $$;
rollback;
select 'V2-04 snapshot and review assertions passed' as result;
