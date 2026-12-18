begin;
set role anon;
do $$ begin
 begin perform public.v2_change_academic_node('level','year-2',1,'archive');raise exception 'anon allowed';exception when insufficient_privilege then null;end;
end $$;
reset role;
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000002',true);
do $$ begin
 begin perform public.v2_change_academic_node('level','year-2',1,'archive');raise exception 'student allowed';exception when insufficient_privilege then null;end;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',true);
do $$ declare result jsonb; begin
 begin perform public.v2_change_academic_node('level','year-2',1,'edit','Changed',1);raise exception 'legacy editable';exception when object_not_in_prerequisite_state then null;end;
 perform public.v2_create_academic_node('level','year-4','Fourth',null,4);
 perform public.v2_create_academic_node('term','year-4-t1','First','year-4',0,1);
 perform public.v2_create_academic_node('course','java','Java','year-4-t1',1);
 perform public.v2_create_academic_node('source','lectures','Lecturer','year-4-t1-java',1);
 result:=public.v2_change_academic_node('course','year-4-t1-java',1,'edit','Java OOP',8);
 if (result->>'revision')::int<>2 then raise exception 'revision failed';end if;
 begin perform public.v2_change_academic_node('course','year-4-t1-java',1,'edit','Stale',9);raise exception 'stale allowed';exception when serialization_failure then null;end;
 begin perform public.v2_change_academic_node('course','year-4-t1-java',2,'archive');raise exception 'parent archive allowed';exception when object_not_in_prerequisite_state then null;end;
 perform public.v2_change_academic_node('source','year-4-t1-java:lectures',1,'archive');
 perform public.v2_change_academic_node('course','year-4-t1-java',2,'archive');
 begin perform public.v2_create_academic_node('source','new','New','year-4-t1-java');raise exception 'archived parent creation';exception when object_not_in_prerequisite_state then null;end;
 begin perform public.v2_change_academic_node('source','year-4-t1-java:lectures',2,'restore');raise exception 'restore before parent';exception when object_not_in_prerequisite_state then null;end;
 perform public.v2_change_academic_node('term','year-4-t1',1,'archive');
 perform public.v2_change_academic_node('level','year-4',1,'archive');
 perform public.v2_change_academic_node('level','year-4',2,'restore');
 perform public.v2_change_academic_node('term','year-4-t1',2,'restore');
 perform public.v2_change_academic_node('course','year-4-t1-java',3,'restore');
 perform public.v2_change_academic_node('source','year-4-t1-java:lectures',2,'restore');
 result:=public.v2_list_academic_nodes('course');
 if not exists(select 1 from jsonb_array_elements(result) x where x->>'key'='year-4-t1-java' and x->>'title'='Java OOP' and (x->>'revision')::int=4 and not (x->>'archived')::bool and not (x->>'is_active')::bool and (x->>'editable')::bool) then raise exception 'list state failed';end if;
 begin perform public.v2_change_academic_node('course','year-4-t1-java',4,'publish');raise exception 'publication allowed';exception when invalid_parameter_value then null;end;
 begin perform * from v2_academic_private.lifecycle;raise exception 'direct read allowed';exception when insufficient_privilege then null;end;
end $$;
reset role;
do $$ begin
 if (select count(*) from public.v2_academic_audit)<>13 then raise exception 'audit count';end if;
 if (select count(*) from public.v2_academic_audit where action<>'create' and before_state is not null and after_state is not null)<>9 then raise exception 'audit snapshots';end if;
 if exists(select 1 from public.courses where slug='year-4-t1-java' and is_active) then raise exception 'draft published';end if;
 if not exists(select 1 from public.courses where slug='oop-java' and is_active and title='Java') then raise exception 'legacy changed';end if;
end $$;
rollback;
select 'V2-02B lifecycle assertions passed' as result;
