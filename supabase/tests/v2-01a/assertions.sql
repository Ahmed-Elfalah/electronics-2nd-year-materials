-- Run against the disposable fixture only. Every failure aborts the test.
do $$
declare role_name text; privilege_name text;
begin
  if not (select relrowsecurity from pg_class where oid='public._test_table'::regclass) then
    raise exception 'V2_RED_EXPECTED: fixture table RLS is disabled';
  end if;
  foreach role_name in array array['anon','authenticated'] loop
    foreach privilege_name in array array['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER','MAINTAIN'] loop
      if has_table_privilege(role_name,'public._test_table',privilege_name) then
        raise exception 'Browser table privilege remains: % %', role_name, privilege_name;
      end if;
    end loop;
    if has_any_column_privilege(role_name,'public._test_table','SELECT,INSERT,UPDATE,REFERENCES') then
      raise exception 'Browser column privilege remains: %', role_name;
    end if;
  end loop;
  if has_function_privilege('anon','public.is_admin()','EXECUTE') then
    raise exception 'Anonymous helper access remains';
  end if;
  if not has_function_privilege('authenticated','public.is_admin()','EXECUTE')
     or not has_function_privilege('service_role','public.is_admin()','EXECUTE')
     or not has_table_privilege('service_role','public._test_table','SELECT') then
    raise exception 'Required trusted access lost';
  end if;
end $$;
set role anon;
do $$ begin
  if (select count(*) from public.fixture_catalog) <> 1 then raise exception 'Anon catalog regression'; end if;
  begin perform * from public._test_table; raise exception 'Anon table read allowed';
  exception when insufficient_privilege then null; end;
  begin perform public.is_admin(); raise exception 'Anon helper allowed';
  exception when insufficient_privilege then null; end;
  if not public.start_anonymous_visitor_session(null,null,null)
     or not public.track_anonymous_visitor_event(null::uuid,null::uuid,null::text,null::uuid,null::uuid,null::text,null::jsonb)
     or not public.heartbeat_anonymous_visitor_session(null,null)
     or not public.end_anonymous_visitor_session(null,null) then raise exception 'Anon tracking fixture grant regression'; end if;
end $$;
reset role;
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000002',false);
do $$ begin
  if public.is_admin() or (select count(*) from public.fixture_catalog) <> 1 then raise exception 'Student authorization regression'; end if;
  begin perform * from public._test_table; raise exception 'Student table read allowed';
  exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',false);
do $$ begin
  if not public.is_admin() or (select count(*) from public.fixture_catalog) <> 2 then raise exception 'Admin authorization regression'; end if;
end $$;
reset role;
set role service_role;
select count(*) from public._test_table;
reset role;
select 'V2-01A fixture assertions passed' as result;
