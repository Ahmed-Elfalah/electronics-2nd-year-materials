-- Candidate, NOT a hosted migration. Apply after V2-01C only in isolated fixture.
begin;
set local lock_timeout='3s';
set local statement_timeout='15s';
create schema v2_academic_private;
revoke all on schema v2_academic_private from public,anon,authenticated,service_role;
create table v2_academic_private.lifecycle (
 kind text not null check(kind in ('level','term','course','source')),
 node_key text not null,
 parent_key text,
 archived boolean not null default false,
 revision integer not null default 1 check(revision>0),
 primary key(kind,node_key)
);
alter table v2_academic_private.lifecycle enable row level security;
revoke all on v2_academic_private.lifecycle from public,anon,authenticated,service_role;
create view v2_academic_private.nodes with (security_invoker=true) as
 select 'level'::text kind,key node_key,null::text parent_key,name title,sort_order,true draft from public.study_levels
 union all select 'term',key,level_key,title,0,status='planned' from public.portal_terms
 union all select 'course',slug,term_key,title,sort_order,not is_active from public.courses
 union all select 'source',c.slug||':'||s.source_key,c.slug,s.title,s.sort_order,s.status='draft'
 from public.v2_academic_sources s join public.courses c on c.id=s.course_id;
revoke all on v2_academic_private.nodes from public,anon,authenticated,service_role;
-- Only nodes previously created by V2 RPCs, never infer ownership from names.
insert into v2_academic_private.lifecycle(kind,node_key,parent_key)
select distinct a.node_kind,a.node_key,a.parent_key from public.v2_academic_audit a
 join v2_academic_private.nodes n on n.kind=a.node_kind and n.node_key=a.node_key
 where a.action='create' and n.draft and n.parent_key is not distinct from a.parent_key;
alter table public.v2_academic_audit drop constraint v2_academic_audit_action_check;
alter table public.v2_academic_audit add constraint v2_academic_audit_action_check check(action in ('create','edit','archive','restore'));
alter table public.v2_academic_audit add column before_state jsonb, add column after_state jsonb;
create or replace function public.v2_create_academic_node(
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
 perform pg_catalog.pg_advisory_xact_lock(62102,1);
 if exists(select 1 from v2_academic_private.lifecycle l
  where l.kind=case p_kind when 'term' then 'level' when 'course' then 'term' when 'source' then 'course' end
    and l.node_key=p_parent_key and l.archived) then
  raise exception using errcode='55000',message='Archived parent';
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
 insert into v2_academic_private.lifecycle(kind,node_key,parent_key) values(p_kind,v_key,p_parent_key);
 insert into public.v2_academic_audit(actor_id,action,node_kind,node_key,parent_key)
  values(v_actor,'create',p_kind,v_key,p_parent_key);
 return jsonb_build_object('kind',p_kind,'key',v_key,'id',v_id);
end
$fn$;


create or replace function public.v2_list_academic_nodes(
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
 select coalesce(jsonb_agg(e.value || jsonb_build_object(
   'editable',l.node_key is not null and n.draft,
   'archived',coalesce(l.archived,false),'revision',l.revision) order by e.ordinality),'[]'::jsonb)
 into v_result from jsonb_array_elements(coalesce(v_result,'[]'::jsonb)) with ordinality e(value,ordinality)
 left join v2_academic_private.lifecycle l on l.kind=p_kind and l.node_key=e.value->>'key'
 left join v2_academic_private.nodes n on n.kind=p_kind and n.node_key=e.value->>'key';
 return v_result;
end
$fn$;

create function public.v2_change_academic_node(p_kind text,p_key text,p_revision integer,p_action text,
 p_title text default null,p_sort_order integer default null)
 returns jsonb language plpgsql security definer set search_path='' as $fn$
declare l v2_academic_private.lifecycle%rowtype; n record; before_data jsonb; after_data jsonb;
 v_title text:=btrim(p_title); v_actor uuid:=auth.uid();
begin
 if v_actor is null or public.is_admin() is distinct from true then
  raise exception using errcode='42501',message='Admin required'; end if;
 if p_kind is null or p_kind not in ('level','term','course','source') or p_key is null
  or length(p_key)>512 or p_revision is null or p_revision<1 or p_action is null
  or p_action not in ('edit','archive','restore') then
  raise exception using errcode='22023',message='Invalid lifecycle request'; end if;
 perform pg_catalog.pg_advisory_xact_lock(62102,1);
 select * into l from v2_academic_private.lifecycle where kind=p_kind and node_key=p_key for update;
 if not found then raise exception using errcode='55000',message='Legacy node is read-only'; end if;
 select * into n from v2_academic_private.nodes where kind=p_kind and node_key=p_key;
 if not found or n.draft is distinct from true or n.parent_key is distinct from l.parent_key then
  raise exception using errcode='55000',message='Node is not an editable draft'; end if;
 if l.revision<>p_revision then raise exception using errcode='PT409',message='Stale revision'; end if;
 before_data:=jsonb_build_object('title',n.title,'sort_order',n.sort_order,'archived',l.archived,'revision',l.revision);
 if p_action='edit' then
  if l.archived or v_title is null or length(v_title) not between 1 and 160
    or p_sort_order is null or p_sort_order not between 0 and 100000
    or (p_kind='term' and p_sort_order<>0) then
   raise exception using errcode='22023',message='Invalid draft edit'; end if;
  case p_kind
   when 'level' then update public.study_levels set name=v_title,sort_order=p_sort_order where key=p_key;
   when 'term' then update public.portal_terms set title=v_title where key=p_key;
   when 'course' then update public.courses set title=v_title,sort_order=p_sort_order where slug=p_key;
   when 'source' then update public.v2_academic_sources s set title=v_title,sort_order=p_sort_order
     from public.courses c where c.id=s.course_id and c.slug||':'||s.source_key=p_key;
  end case;
 elsif p_action='archive' then
  if l.archived or p_title is not null or p_sort_order is not null then
   raise exception using errcode='22023',message='Invalid archive'; end if;
  if exists(select 1 from v2_academic_private.nodes child
    left join v2_academic_private.lifecycle cl on cl.kind=child.kind and cl.node_key=child.node_key
    where child.kind=case p_kind when 'level' then 'term' when 'term' then 'course' when 'course' then 'source' end
    and child.parent_key=p_key and (cl.archived is distinct from true or child.draft is distinct from true)) then
   raise exception using errcode='55000',message='Archive children first'; end if;
  l.archived:=true;
 else
  if not l.archived or p_title is not null or p_sort_order is not null then
   raise exception using errcode='22023',message='Invalid restore'; end if;
  if exists(select 1 from v2_academic_private.lifecycle parent
    where parent.kind=case p_kind when 'term' then 'level' when 'course' then 'term' when 'source' then 'course' end
    and parent.node_key=l.parent_key and parent.archived) then
   raise exception using errcode='55000',message='Restore parent first'; end if;
  l.archived:=false;
 end if;
 update v2_academic_private.lifecycle set archived=l.archived,revision=revision+1
  where kind=p_kind and node_key=p_key returning revision into l.revision;
 after_data:=jsonb_build_object('title',case when p_action='edit' then v_title else n.title end,
  'sort_order',case when p_action='edit' then p_sort_order else n.sort_order end,
  'archived',l.archived,'revision',l.revision);
 insert into public.v2_academic_audit(actor_id,action,node_kind,node_key,parent_key,before_state,after_state)
 values(v_actor,p_action,p_kind,p_key,l.parent_key,before_data,after_data);
 return jsonb_build_object('kind',p_kind,'key',p_key,'revision',l.revision,'archived',l.archived);
end
$fn$;
revoke all on function public.v2_change_academic_node(text,text,integer,text,text,integer) from public,anon,authenticated,service_role;
grant execute on function public.v2_change_academic_node(text,text,integer,text,text,integer) to authenticated;
commit;
