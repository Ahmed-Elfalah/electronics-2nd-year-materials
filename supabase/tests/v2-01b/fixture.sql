-- Disposable fixture. No real student data.
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
create role other_creator nologin;
create role external_consumer nologin;
create schema storage;
create schema auxiliary;
grant usage on schema public,storage,auxiliary to anon,authenticated,service_role,external_consumer;
grant usage,create on schema auxiliary to other_creator;
alter default privileges for role postgres in schema public grant all on tables to anon,authenticated,service_role;
alter default privileges for role postgres in schema public grant all on sequences to anon,authenticated,service_role;
alter default privileges for role postgres in schema public grant execute on functions to anon,authenticated,service_role;
alter default privileges for role postgres in schema storage grant all on tables to anon,authenticated,service_role;
alter default privileges for role postgres in schema storage grant all on sequences to anon,authenticated,service_role;
alter default privileges for role postgres in schema storage grant execute on functions to anon,authenticated,service_role;
create table public.existing_table(id integer);
create sequence public.existing_seq;
create function public.existing_function() returns integer language sql as $$ select 1 $$;
create function auxiliary.existing_function() returns integer language sql as $$ select 1 $$;
create table public.acl_snapshot as
  select defaclrole,defaclnamespace,defaclobjtype,defaclacl::text as acl from pg_default_acl
  where defaclnamespace='storage'::regnamespace or defaclrole<>'postgres'::regrole;
