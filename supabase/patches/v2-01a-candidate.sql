-- V2-01A candidate: NOT an applied migration.
-- Only for a disposable fixture until target, baseline, backup, authorization
-- and deployment approval gates are satisfied. No data deletion or default ACL edits.
begin;
set local lock_timeout = '3s';
set local statement_timeout = '15s';

do $preflight$
declare t oid := to_regclass('public._test_table');
        f oid := to_regprocedure('public.is_admin()');
begin
  if t is null or f is null then
    raise exception 'V2_PREFLIGHT: expected reviewed objects missing';
  end if;
  if not exists (select 1 from pg_class where oid=t and relkind='r'
    and pg_get_userbyid(relowner)='postgres') then
    raise exception 'V2_PREFLIGHT: unexpected table kind or owner';
  end if;
  if not exists (select 1 from pg_proc where oid=f and prosecdef
      and pg_get_userbyid(proowner)='postgres' and provolatile='s'
      and prorettype='boolean'::regtype
      and proconfig @> array['search_path=""']::text[]
      and regexp_replace(lower(prosrc),'[[:space:]]','','g')
        = 'selectexists(select1frompublic.admin_usersauwhereau.user_id=(selectauth.uid()));') then
    raise exception 'V2_PREFLIGHT: reviewed authorization helper has changed';
  end if;
  if not has_function_privilege('authenticated',f,'EXECUTE')
     or not has_function_privilege('service_role',f,'EXECUTE') then
    raise exception 'V2_PREFLIGHT: trusted helper grants differ from review';
  end if;
  if exists (select 1 from pg_depend d join pg_policy p on p.oid=d.objid
      where d.classid='pg_policy'::regclass and d.refclassid='pg_proc'::regclass
        and d.refobjid=f and (0=any(p.polroles) or 'anon'::regrole::oid=any(p.polroles))) then
    raise exception 'V2_PREFLIGHT: anonymous policy depends on authorization helper';
  end if;
end
$preflight$;

lock table public._test_table in access exclusive mode nowait;
do $guard$
declare t oid := 'public._test_table'::regclass;
begin
  if exists (select 1 from public._test_table)
     or exists (select 1 from pg_policy where polrelid=t)
     or exists (select 1 from pg_trigger where tgrelid=t and not tgisinternal)
     or exists (select 1 from pg_constraint where conrelid=t or confrelid=t)
     or exists (select 1 from pg_depend where refclassid='pg_class'::regclass
                and refobjid=t and deptype='n') then
    raise exception 'V2_PREFLIGHT: table data or dependencies differ from reviewed state';
  end if;
end
$guard$;

alter table public._test_table enable row level security;
revoke all privileges on table public._test_table from public, anon, authenticated;
revoke execute on function public.is_admin() from public, anon;

-- Abort the transaction if inherited/column grants survive or trusted grants change.
do $verify$
declare role_name text; privilege_name text;
begin
  if not (select relrowsecurity from pg_class where oid='public._test_table'::regclass) then
    raise exception 'V2_VERIFY: RLS not enabled';
  end if;
  foreach role_name in array array['anon','authenticated'] loop
    foreach privilege_name in array array['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER','MAINTAIN'] loop
      if has_table_privilege(role_name,'public._test_table',privilege_name) then
        raise exception 'V2_VERIFY: unexpected effective table grant';
      end if;
    end loop;
    if has_any_column_privilege(role_name,'public._test_table','SELECT,INSERT,UPDATE,REFERENCES') then
      raise exception 'V2_VERIFY: unexpected effective column grant';
    end if;
  end loop;
  if has_function_privilege('anon','public.is_admin()','EXECUTE')
     or not has_function_privilege('authenticated','public.is_admin()','EXECUTE')
     or not has_function_privilege('service_role','public.is_admin()','EXECUTE')
     or not has_table_privilege('service_role','public._test_table','SELECT') then
    raise exception 'V2_VERIFY: unexpected effective privilege change';
  end if;
end
$verify$;
commit;
