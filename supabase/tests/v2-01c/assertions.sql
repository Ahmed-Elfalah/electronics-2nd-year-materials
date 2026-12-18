-- Synthetic real PostgreSQL role enforcement, not hosted JWT verification.
begin;
set role anon;
do $$ begin
 begin perform public.v2_list_academic_nodes('level'); raise exception 'anon list permitted'; exception when insufficient_privilege then null; end;
 begin perform public.v2_create_academic_node('level','year-4','Fourth'); raise exception 'anon create permitted'; exception when insufficient_privilege then null; end;
 begin perform * from public.v2_academic_sources; raise exception 'anon direct source read permitted'; exception when insufficient_privilege then null; end;
 if (select count(*) from public.courses)<>1 then raise exception 'legacy catalog changed'; end if;
end $$;
reset role;
set role authenticated;
select set_config('request.jwt.claim.sub','',true);
do $$ begin
 begin perform public.v2_create_academic_node('level','year-4','Fourth'); raise exception 'missing identity permitted'; exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000002',true);
do $$ begin
 begin perform public.v2_list_academic_nodes('level'); raise exception 'student list permitted'; exception when insufficient_privilege then null; end;
 begin perform public.v2_create_academic_node('level','year-4','Fourth'); raise exception 'student create permitted'; exception when insufficient_privilege then null; end;
 begin perform * from public.v2_academic_audit; raise exception 'student audit read permitted'; exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',true);
do $$ begin
 perform public.v2_create_academic_node('level','year-4','الفرقة الرابعة',null,4);
 perform public.v2_create_academic_node('term','year-4-t1','First term','year-4',0,1);
 perform public.v2_create_academic_node('term','year-4-t2','Second term','year-4',0,2);
 perform public.v2_create_academic_node('course','java','Java','year-4-t1',1);
 perform public.v2_create_academic_node('course','java','Java','year-4-t2',1);
 perform public.v2_create_academic_node('source','lectures','Lecturer','year-4-t1-java',1);
 if jsonb_array_length(public.v2_list_academic_nodes('level','',1))<>1
 or jsonb_array_length(public.v2_list_academic_nodes('level','year-2',100))<>1
 or jsonb_array_length(public.v2_list_academic_nodes('term'))<>3
 or jsonb_array_length(public.v2_list_academic_nodes('course'))<>3
 or jsonb_array_length(public.v2_list_academic_nodes('source'))<>1 then raise exception 'list or paging failed'; end if;
 begin perform public.v2_create_academic_node('level','year-4','Duplicate'); raise exception 'duplicate accepted'; exception when unique_violation then null; end;
 begin perform public.v2_create_academic_node('term','wrong','Bad','year-4',0,3); raise exception 'wrong key accepted'; exception when invalid_parameter_value then null; end;
 begin perform public.v2_create_academic_node('term','missing-t1','Bad','missing',0,1); raise exception 'missing parent accepted'; exception when foreign_key_violation then null; end;
 begin perform public.v2_create_academic_node('course','java','Bad','missing-t1'); raise exception 'missing term accepted'; exception when foreign_key_violation then null; end;
 begin perform public.v2_create_academic_node('source','lectures','Bad','missing'); raise exception 'missing course accepted'; exception when foreign_key_violation then null; end;
 begin perform public.v2_create_academic_node('level','INVALID','Bad'); raise exception 'bad key accepted'; exception when invalid_parameter_value then null; end;
 begin perform public.v2_create_academic_node('level','year-5','   '); raise exception 'empty title accepted'; exception when invalid_parameter_value then null; end;
 begin perform public.v2_list_academic_nodes('term','',101); raise exception 'unbounded list accepted'; exception when invalid_parameter_value then null; end;
 begin insert into public.v2_academic_sources(course_id,source_key,title) values ('00000000-0000-4000-8000-000000000010','direct','Direct'); raise exception 'admin direct insert allowed'; exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000003',true);
do $$ begin
 if (select count(*) from public.courses)<>1 then raise exception 'draft course visible to student'; end if;
 begin perform public.v2_create_academic_node('source','x','X','year-4-t1-java'); raise exception 'second student permitted'; exception when insufficient_privilege then null; end;
end $$;
reset role;
do $$ begin
 if (select count(*) from public.v2_academic_audit)<>6 then raise exception 'audit atomicity failed'; end if;
 if exists(select 1 from public.v2_academic_audit where actor_id<>'00000000-0000-4000-8000-000000000001') then raise exception 'actor attribution failed'; end if;
 if (select count(*) from public.portal_terms where status='planned')<>2
 or (select count(*) from public.courses where not is_active)<>2
 or (select count(*) from public.v2_academic_sources where status='draft')<>1 then raise exception 'new nodes not draft'; end if;
 if not exists(select 1 from public.courses where id='00000000-0000-4000-8000-000000000010' and slug='oop-java' and is_active) then raise exception 'legacy identity changed'; end if;
 if not (select relrowsecurity from pg_class where oid='public.v2_academic_sources'::regclass)
 or not (select relrowsecurity from pg_class where oid='public.v2_academic_audit'::regclass) then raise exception 'RLS missing'; end if;
 if has_function_privilege('anon','public.v2_create_academic_node(text,text,text,text,integer,integer)','EXECUTE')
 or has_function_privilege('service_role','public.v2_create_academic_node(text,text,text,text,integer,integer)','EXECUTE')
 or has_table_privilege('authenticated','public.v2_academic_sources','INSERT')
 or has_table_privilege('authenticated','public.v2_academic_audit','SELECT') then raise exception 'unexpected grant'; end if;
end $$;
rollback;
select 'V2-01C assertions passed' as result;
