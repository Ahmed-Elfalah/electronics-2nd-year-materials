-- Isolated analogue of legacy resource identity columns (001, 011).
create table public.resources (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses(id),
  resource_key text not null unique,
  title text not null,
  resource_type text not null,
  url text not null,
  parent_resource_id uuid references public.resources(id),
  is_active boolean not null default true,
  published_at timestamptz
);
alter table public.resources enable row level security;
revoke all on public.resources from public, anon, authenticated, service_role;
insert into auth.sessions values
 ('00000000-0000-4000-8000-000000000111','00000000-0000-4000-8000-000000000001',now()+interval '1 hour'),
 ('00000000-0000-4000-8000-000000000112','00000000-0000-4000-8000-000000000002',now()+interval '1 hour');
