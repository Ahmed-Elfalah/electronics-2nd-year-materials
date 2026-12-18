-- Run inside a transaction on disposable fixture, rollback all probes.
begin;
create table public.new_table(id integer,visible boolean);
create sequence public.new_seq;
create function public.new_function() returns integer language sql as $$ select 7 $$;
create function auxiliary.new_function() returns integer language sql as $$ select 7 $$;
create function storage.new_function() returns integer language sql as $$ select 7 $$;
create table storage.new_table(id integer);
create sequence storage.new_seq;
set role other_creator;
create function auxiliary.other_function() returns integer language sql as $$ select 7 $$;
reset role;
do $$
declare rn text; pn text;
begin
  foreach rn in array array['anon','authenticated','external_consumer'] loop
    foreach pn in array array['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER','MAINTAIN'] loop
      if has_table_privilege(rn,'public.new_table',pn) then
        raise exception 'V2B_RED_EXPECTED: new table privilege % %',rn,pn;
      end if;
    end loop;
    foreach pn in array array['SELECT','UPDATE','USAGE'] loop
      if has_sequence_privilege(rn,'public.new_seq',pn) then raise exception 'New sequence privilege % %',rn,pn; end if;
    end loop;
    if has_function_privilege(rn,'public.new_function()','EXECUTE') then raise exception 'New function exposed %',rn; end if;
    if has_function_privilege(rn,'auxiliary.new_function()','EXECUTE') then raise exception 'Global PUBLIC grant survives %',rn; end if;
  end loop;
  foreach rn in array array['anon','authenticated','service_role'] loop
    if not has_function_privilege(rn,'public.existing_function()','EXECUTE')
       or not has_table_privilege(rn,'public.existing_table','SELECT')
       or not has_sequence_privilege(rn,'public.existing_seq','USAGE') then raise exception 'Existing access changed %',rn; end if;
    if not has_function_privilege(rn,'storage.new_function()','EXECUTE')
       or not has_table_privilege(rn,'storage.new_table','SELECT')
       or not has_sequence_privilege(rn,'storage.new_seq','USAGE') then raise exception 'Explicit storage defaults changed %',rn; end if;
  end loop;
  if not has_table_privilege('service_role','public.new_table','SELECT')
     or not has_sequence_privilege('service_role','public.new_seq','USAGE')
     or not has_function_privilege('service_role','public.new_function()','EXECUTE') then raise exception 'Service role defaults changed'; end if;
  if not has_function_privilege('external_consumer','auxiliary.existing_function()','EXECUTE')
     or not has_function_privilege('external_consumer','auxiliary.other_function()','EXECUTE') then raise exception 'Existing function or other creator changed'; end if;
  if exists (
    (select * from public.acl_snapshot except select defaclrole,defaclnamespace,defaclobjtype,defaclacl::text from pg_default_acl)
    union all
    (select defaclrole,defaclnamespace,defaclobjtype,defaclacl::text from pg_default_acl
      where defaclnamespace='storage'::regnamespace or defaclrole<>'postgres'::regrole
      except select * from public.acl_snapshot)
  ) then raise exception 'Unrelated explicit ACL changed'; end if;
end $$;
insert into public.new_table values (1,true),(2,false);
alter table public.new_table enable row level security;
create policy intended_read on public.new_table for select to authenticated using (visible);
grant select on public.new_table to authenticated;
grant execute on function public.new_function() to authenticated;
set role authenticated;
do $$ begin
  if (select count(*) from public.new_table) <> 1 or public.new_function() <> 7 then
    raise exception 'Explicit allowlist or RLS failed'; end if;
end $$;
reset role;
set role anon;
do $$ begin
  begin perform * from public.new_table; raise exception 'Anon read allowed';
  exception when insufficient_privilege then null; end;
  begin perform public.new_function(); raise exception 'Anon execute allowed';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
rollback;
select 'V2-01B assertions passed' as result;
