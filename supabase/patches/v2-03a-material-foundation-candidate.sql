-- Isolated candidate only; after V2-01C and V2-02B. No legacy resources altered.
begin;
set local lock_timeout='3s';
set local statement_timeout='15s';
create schema v2_material_private;
revoke all on schema v2_material_private from public,anon,authenticated,service_role;
create table v2_material_private.nodes (
 id uuid primary key default gen_random_uuid(),
 source_id uuid not null references public.v2_academic_sources(id) on delete restrict,
 parent_id uuid,
 kind text not null check(kind in ('folder','file')),
 title text not null check(length(btrim(title)) between 1 and 200 and title !~ '[[:cntrl:]/]' and position(chr(92) in title)=0 and title not in ('.','..')),
 sort_order integer not null default 0 check(sort_order between 0 and 100000),
 archived boolean not null default false,
 revision integer not null default 1 check(revision>0),
 created_at timestamptz not null default now(),
 unique(source_id,id),
 foreign key(source_id,parent_id) references v2_material_private.nodes(source_id,id) on delete restrict,
 check(parent_id is distinct from id)
);
-- No duplicate sibling titles (including archived names); stable UUIDs never reused.
create unique index v2_material_sibling_title on v2_material_private.nodes(source_id,parent_id,lower(title)) nulls not distinct;
create index v2_material_parent on v2_material_private.nodes(source_id,parent_id);
create table v2_material_private.audit (
 id uuid primary key default gen_random_uuid(),
 node_id uuid not null references v2_material_private.nodes(id) on delete restrict,
 actor_id uuid not null,
 action text not null check(action in ('create','edit','move','archive','restore')),
 before_state jsonb, after_state jsonb not null,
 occurred_at timestamptz not null default now()
);
alter table v2_material_private.nodes enable row level security;
alter table v2_material_private.audit enable row level security;
revoke all on v2_material_private.nodes,v2_material_private.audit from public,anon,authenticated,service_role;

-- Require V2-owned draft source and an intact, nonarchived academic chain.
create function v2_material_private.assert_source(p_source uuid) returns void
language plpgsql set search_path='' as $$
begin
 if not exists(
 select 1 from public.v2_academic_sources s
 join public.courses c on c.id=s.course_id
 join public.portal_terms t on t.key=c.term_key
 join public.study_levels y on y.key=t.level_key
 join v2_academic_private.lifecycle sl on sl.kind='source' and sl.node_key=c.slug||':'||s.source_key and sl.parent_key=c.slug
 where s.id=p_source and s.status='draft' and not sl.archived
 and not exists(select 1 from v2_academic_private.lifecycle l where l.archived and
 ((l.kind='course' and l.node_key=c.slug) or (l.kind='term' and l.node_key=t.key) or (l.kind='level' and l.node_key=y.key)))
 ) then raise exception using errcode='55000',message='Source or academic ancestor unavailable';end if;
end $$;

-- Traverse target ancestors. Refuse file parents, cycles, archived nodes, invalid depth.
create function v2_material_private.parent_depth(p_source uuid,p_parent uuid,p_exclude uuid default null)
returns integer language plpgsql set search_path='' as $$
declare cur uuid:=p_parent; n v2_material_private.nodes%rowtype; depth integer:=0;
begin
 while cur is not null loop
  depth:=depth+1;
  if depth>12 or cur=p_exclude then raise exception using errcode='22023',message='Cycle or depth limit';end if;
  select * into n from v2_material_private.nodes where id=cur and source_id=p_source;
  if not found or n.kind<>'folder' or n.archived then raise exception using errcode='55000',message='Invalid or archived parent';end if;
  cur:=n.parent_id;
 end loop;
 return depth;
end $$;
revoke all on function v2_material_private.assert_source(uuid),v2_material_private.parent_depth(uuid,uuid,uuid) from public,anon,authenticated,service_role;

-- Same lock as academic lifecycle. Prevent source archive while material drafts remain active.
create function v2_material_private.guard_source_archive() returns trigger
language plpgsql set search_path='' as $$
begin
 if new.kind='source' and new.archived and not old.archived and exists(
  select 1 from v2_material_private.nodes m join public.v2_academic_sources s on s.id=m.source_id
  join public.courses c on c.id=s.course_id where c.slug||':'||s.source_key=new.node_key and not m.archived
 ) then raise exception using errcode='55000',message='Archive material children first';end if;
 return new;
end $$;
revoke all on function v2_material_private.guard_source_archive() from public,anon,authenticated,service_role;
create trigger v2_material_guard_source before update of archived on v2_academic_private.lifecycle
 for each row execute function v2_material_private.guard_source_archive();

-- File rows are EMPTY metadata placeholders: no bytes, URLs, Drive IDs or publication.
create function public.v2_create_material_node(p_source uuid,p_parent uuid,p_kind text,p_title text,p_sort_order integer default 0)
returns jsonb language plpgsql security definer set search_path='' as $$
declare n v2_material_private.nodes%rowtype; actor uuid:=auth.uid();
begin
 if actor is null or public.is_admin() is distinct from true then raise exception using errcode='42501',message='Admin required';end if;
 if p_kind is null or p_kind not in ('folder','file') or p_title is null or p_sort_order is null
 then raise exception using errcode='22023',message='Invalid material';end if;
 perform pg_catalog.pg_advisory_xact_lock(62102,1);
 perform v2_material_private.assert_source(p_source);
 if v2_material_private.parent_depth(p_source,p_parent)+1>12 then raise exception using errcode='22023',message='Depth limit';end if;
 insert into v2_material_private.nodes(source_id,parent_id,kind,title,sort_order)
 values(p_source,p_parent,p_kind,btrim(p_title),p_sort_order) returning * into n;
 insert into v2_material_private.audit(node_id,actor_id,action,after_state) values(n.id,actor,'create',to_jsonb(n));
 return to_jsonb(n);
end $$;

create function public.v2_change_material_node(p_id uuid,p_revision integer,p_action text,
 p_title text default null,p_sort_order integer default null,p_parent uuid default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare n v2_material_private.nodes%rowtype; actor uuid:=auth.uid(); prev jsonb; subtree_depth integer;
begin
 if actor is null or public.is_admin() is distinct from true then raise exception using errcode='42501',message='Admin required';end if;
 if p_action is null or p_action not in ('edit','move','archive','restore') or p_revision is null or p_revision<1
 then raise exception using errcode='22023',message='Invalid action';end if;
 perform pg_catalog.pg_advisory_xact_lock(62102,1);
 select * into n from v2_material_private.nodes where id=p_id for update;
 if not found then raise exception using errcode='55000',message='Material missing';end if;
 perform v2_material_private.assert_source(n.source_id);
 if n.revision<>p_revision then raise exception using errcode='PT409',message='Stale revision';end if;
 prev:=to_jsonb(n);
 if p_action='edit' then
  if n.archived or p_title is null or p_sort_order is null or p_parent is not null then raise exception using errcode='22023',message='Invalid edit';end if;
  perform v2_material_private.parent_depth(n.source_id,n.parent_id,n.id);
  n.title:=btrim(p_title);n.sort_order:=p_sort_order;
 elsif p_action='move' then
  if n.archived or p_title is not null or p_sort_order is not null then raise exception using errcode='22023',message='Invalid move';end if;
  -- Descendant height includes archived nodes so restoring cannot exceed depth limit.
  with recursive descendants(id,depth) as (
   select n.id,1 union all
   select m.id,d.depth+1 from v2_material_private.nodes m join descendants d on m.parent_id=d.id
   where m.source_id=n.source_id and d.depth<13
  ) select max(depth) into subtree_depth from descendants;
  if v2_material_private.parent_depth(n.source_id,p_parent,n.id)+subtree_depth>12
  then raise exception using errcode='22023',message='Depth limit';end if;
  n.parent_id:=p_parent;
 else
  if p_title is not null or p_sort_order is not null or p_parent is not null then raise exception using errcode='22023',message='Invalid archive or restore';end if;
  if p_action='archive' then
   if n.archived or exists(select 1 from v2_material_private.nodes where parent_id=n.id and not archived)
    then raise exception using errcode='55000',message='Archive children first';end if;
   n.archived:=true;
  else
   if not n.archived then raise exception using errcode='55000',message='Not archived';end if;
   perform v2_material_private.parent_depth(n.source_id,n.parent_id,n.id);
   n.archived:=false;
  end if;
 end if;
 update v2_material_private.nodes set title=n.title,sort_order=n.sort_order,parent_id=n.parent_id,archived=n.archived,revision=revision+1
 where id=n.id returning * into n;
 insert into v2_material_private.audit(node_id,actor_id,action,before_state,after_state) values(n.id,actor,p_action,prev,to_jsonb(n));
 return to_jsonb(n);
end $$;

create function public.v2_list_material_nodes(p_source uuid,p_after uuid default null,p_limit integer default 100)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
 if auth.uid() is null or public.is_admin() is distinct from true then raise exception using errcode='42501',message='Admin required';end if;
 if p_limit is null or p_limit not between 1 and 100 then raise exception using errcode='22023',message='Invalid limit';end if;
 if not exists(select 1 from public.v2_academic_sources where id=p_source) then raise exception using errcode='55000',message='Source missing';end if;
 select coalesce(jsonb_agg(to_jsonb(x) order by x.id),'[]'::jsonb) into result from
 (select * from v2_material_private.nodes where source_id=p_source and (p_after is null or id>p_after) order by id limit p_limit) x;
 return result;
end $$;
revoke all on function public.v2_create_material_node(uuid,uuid,text,text,integer),public.v2_change_material_node(uuid,integer,text,text,integer,uuid),public.v2_list_material_nodes(uuid,uuid,integer) from public,anon,authenticated,service_role;
grant execute on function public.v2_create_material_node(uuid,uuid,text,text,integer),public.v2_change_material_node(uuid,integer,text,text,integer,uuid),public.v2_list_material_nodes(uuid,uuid,integer) to authenticated;
commit;
