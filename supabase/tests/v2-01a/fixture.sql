-- Disposable PostgreSQL 17 fixture only. Never run on the hosted project.
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
grant usage on schema public to anon, authenticated, service_role;
create schema auth;
create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;
grant usage on schema auth to anon, authenticated, service_role;
create table public.admin_users(user_id uuid primary key);
insert into public.admin_users values ('00000000-0000-4000-8000-000000000001');
create function public.is_admin() returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from public.admin_users au
    where au.user_id = (select auth.uid())
  );
$$;
revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to anon, authenticated, service_role;
create table public._test_table (id integer);
grant all on public._test_table to anon, authenticated, service_role;
create table public.fixture_catalog(id integer primary key, is_active boolean not null);
insert into public.fixture_catalog values (1,true),(2,false);
alter table public.fixture_catalog enable row level security;
grant select on public.fixture_catalog to anon,authenticated;
create policy catalog_anon on public.fixture_catalog for select to anon using (is_active);
create policy catalog_auth on public.fixture_catalog for select to authenticated using (is_active or (select public.is_admin()));
-- Synthetic stand-ins: check EXECUTE preservation, not real tracking implementation.
create function public.start_anonymous_visitor_session(uuid,uuid,text) returns boolean language sql as $$ select true $$;
create function public.track_anonymous_visitor_event(uuid,uuid,text,uuid,uuid,text,jsonb) returns boolean language sql as $$ select true $$;
create function public.heartbeat_anonymous_visitor_session(uuid,uuid) returns boolean language sql as $$ select true $$;
create function public.end_anonymous_visitor_session(uuid,uuid) returns boolean language sql as $$ select true $$;
revoke all on function public.start_anonymous_visitor_session(uuid,uuid,text), public.track_anonymous_visitor_event(uuid,uuid,text,uuid,uuid,text,jsonb), public.heartbeat_anonymous_visitor_session(uuid,uuid), public.end_anonymous_visitor_session(uuid,uuid) from public;
grant execute on function public.start_anonymous_visitor_session(uuid,uuid,text), public.track_anonymous_visitor_event(uuid,uuid,text,uuid,uuid,text,jsonb), public.heartbeat_anonymous_visitor_session(uuid,uuid), public.end_anonymous_visitor_session(uuid,uuid) to anon,authenticated;
