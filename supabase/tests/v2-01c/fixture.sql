-- Synthetic minimal legacy schema, based on migrations 001 and 014.
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
grant usage on schema public to anon,authenticated,service_role;
create schema auth;
grant usage on schema auth to anon,authenticated,service_role;
create function auth.uid() returns uuid language sql stable as $$
 select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid
$$;
create table public.admin_users(user_id uuid primary key);
insert into public.admin_users values ('00000000-0000-4000-8000-000000000001');
create function public.is_admin() returns boolean language sql stable security definer set search_path='' as $$
 select exists (select 1 from public.admin_users au where au.user_id=(select auth.uid()));
$$;
revoke all on function public.is_admin() from public,anon;
grant execute on function public.is_admin() to authenticated,service_role;
create table public.study_levels(key text primary key check(key ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),name text not null,sort_order integer not null);
create table public.portal_terms(key text primary key,level_key text not null references public.study_levels(key),number integer not null check(number>0),title text not null,status text not null check(status in ('planned','published')),unique(level_key,number),check(key=level_key||'-t'||number::text));
create table public.courses(id uuid primary key default gen_random_uuid(),slug text not null unique,title text not null,sort_order integer not null default 0,is_active boolean not null default true,created_at timestamptz not null default now(),updated_at timestamptz not null default now(),term_key text references public.portal_terms(key));
alter table public.study_levels enable row level security;
alter table public.portal_terms enable row level security;
alter table public.courses enable row level security;
grant select on public.courses to anon,authenticated;
create policy catalog_anon on public.courses for select to anon using (is_active);
create policy catalog_auth on public.courses for select to authenticated using(is_active or (select public.is_admin()));
insert into public.study_levels values ('year-2','Second year',2);
insert into public.portal_terms values ('year-2-t1','year-2',1,'First term','published');
insert into public.courses(id,slug,title,term_key) values ('00000000-0000-4000-8000-000000000010','oop-java','Java','year-2-t1');
-- Deliberately hostile default ACLs. New objects must be secure independently of B.
alter default privileges for role postgres in schema public grant all on tables to anon,authenticated,service_role;
alter default privileges for role postgres in schema public grant execute on functions to anon,authenticated,service_role;
