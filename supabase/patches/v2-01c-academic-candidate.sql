-- Additive candidate only. Never apply to hosted until release gates pass.
-- Existing catalog tables/identities are reused; creation only, not publication.
begin;
set local lock_timeout='3s';
set local statement_timeout='15s';
create table public.v2_academic_sources (
 id uuid primary key default gen_random_uuid(),
 course_id uuid not null references public.courses(id) on delete restrict,
 source_key text not null check (source_key ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(source_key)<=64),
 title text not null check (length(btrim(title)) between 1 and 160),
 sort_order integer not null default 0 check (sort_order between 0 and 100000),
 status text not null default 'draft' check (status in ('draft','published','archived')),
 created_at timestamptz not null default now(),
 unique(course_id,source_key)
);
create table public.v2_academic_audit (
 id uuid primary key default gen_random_uuid(),
 actor_id uuid not null,
 action text not null check(action='create'),
 node_kind text not null check(node_kind in ('level','term','course','source')),
 node_key text not null,
 parent_key text,
 occurred_at timestamptz not null default now()
);
alter table public.v2_academic_sources enable row level security;
alter table public.v2_academic_audit enable row level security;
revoke all on public.v2_academic_sources,public.v2_academic_audit from public,anon,authenticated,service_role;
grant select on public.v2_academic_sources,public.v2_academic_audit to service_role;
-- No direct browser grants. Admin uses narrow RPCs.
create function public.v2_create_academic_node(
 p_kind text,p_key text,p_title text,p_parent_key text default null,
 p_sort_order integer default 0,p_term_number integer default null
) returns jsonb language plpgsql security definer set search_path='' as $fn$
declare
 v_actor uuid := auth.uid();
 v_key text;
 v_id uuid;
 v_course uuid;
 v_title text := btrim(p_title);
begin
 if v_actor is null or public.is_admin() is distinct from true then
  raise exception using errcode='42501',message='Admin required';
 end if;
 if p_kind is null or p_kind not in ('level','term','course','source')
 or p_key is null or length(p_key)>64 or p_key !~ '^[a-z0-9]+(-[a-z0-9]+)*$'
 or v_title is null or length(v_title) not between 1 and 160
 or p_sort_order is null or p_sort_order not between 0 and 100000
 or length(p_parent_key)>160 then
  raise exception using errcode='22023',message='Invalid academic node';
 end if;
 case p_kind
 when 'level' then
  if p_parent_key is not null or p_term_number is not null then
   raise exception using errcode='22023',message='Invalid level parent';
  end if;
  v_key:=p_key;
  insert into public.study_levels(key,name,sort_order) values(v_key,v_title,p_sort_order);
 when 'term' then
  if p_parent_key is null or p_term_number is null or p_term_number not between 1 and 20
    or p_sort_order<>0 or p_key<>p_parent_key||'-t'||p_term_number::text then
   raise exception using errcode='22023',message='Invalid term key';
  end if;
  v_key:=p_key;
  insert into public.portal_terms(key,level_key,number,title,status)
   values(v_key,p_parent_key,p_term_number,v_title,'planned');
 when 'course' then
  if p_parent_key is null or p_term_number is not null then
   raise exception using errcode='22023',message='Invalid course parent';
  end if;
  v_key:=p_parent_key||'-'||p_key;
  insert into public.courses(slug,title,sort_order,is_active,term_key)
   values(v_key,v_title,p_sort_order,false,p_parent_key) returning id into v_id;
 when 'source' then
  if p_parent_key is null or p_term_number is not null then
   raise exception using errcode='22023',message='Invalid source parent';
  end if;
  select id into v_course from public.courses where slug=p_parent_key;
  if v_course is null then raise exception using errcode='23503',message='Course not found'; end if;
  v_key:=p_parent_key||':'||p_key;
  insert into public.v2_academic_sources(course_id,source_key,title,sort_order)
   values(v_course,p_key,v_title,p_sort_order) returning id into v_id;
 end case;
 insert into public.v2_academic_audit(actor_id,action,node_kind,node_key,parent_key)
  values(v_actor,'create',p_kind,v_key,p_parent_key);
 return jsonb_build_object('kind',p_kind,'key',v_key,'id',v_id);
end
$fn$;

-- Admin read only, one kind per call. Stable lexical cursor, at most 100 rows.
create function public.v2_list_academic_nodes(
 p_kind text,p_after text default '',p_limit integer default 100
) returns jsonb language plpgsql stable security definer set search_path='' as $fn$
declare v_result jsonb;
begin
 if auth.uid() is null or public.is_admin() is distinct from true then
  raise exception using errcode='42501',message='Admin required';
 end if;
 if p_kind is null or p_kind not in ('level','term','course','source') or p_after is null
  or length(p_after)>512 or p_limit is null or p_limit not between 1 and 100 then
  raise exception using errcode='22023',message='Invalid list request';
 end if;
 case p_kind
 when 'level' then
  select jsonb_agg(to_jsonb(x) order by x.key) into v_result from (
   select key,name as title,sort_order from public.study_levels where key>p_after order by key limit p_limit
  ) x;
 when 'term' then
  select jsonb_agg(to_jsonb(x) order by x.key) into v_result from (
   select key,level_key,number,title,status from public.portal_terms where key>p_after order by key limit p_limit
  ) x;
 when 'course' then
  select jsonb_agg(to_jsonb(x) order by x.key) into v_result from (
   select slug as key,id,title,term_key,sort_order,is_active from public.courses where slug>p_after order by slug limit p_limit
  ) x;
 when 'source' then
  select jsonb_agg(to_jsonb(x) order by x.key) into v_result from (
   select c.slug||':'||s.source_key as key,s.id,c.slug as course_key,s.source_key,s.title,s.sort_order,s.status
    from public.v2_academic_sources s join public.courses c on c.id=s.course_id
    where c.slug||':'||s.source_key>p_after order by key limit p_limit
  ) x;
 end case;
 return coalesce(v_result,'[]'::jsonb);
end
$fn$;
revoke all on function public.v2_create_academic_node(text,text,text,text,integer,integer) from public,anon,authenticated,service_role;
revoke all on function public.v2_list_academic_nodes(text,text,integer) from public,anon,authenticated,service_role;
grant execute on function public.v2_create_academic_node(text,text,text,text,integer,integer) to authenticated;
grant execute on function public.v2_list_academic_nodes(text,text,integer) to authenticated;
commit;
