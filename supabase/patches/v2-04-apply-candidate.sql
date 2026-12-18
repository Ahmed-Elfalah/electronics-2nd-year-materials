-- Disposable draft metadata only. Operators explicitly map authorized destinations.
begin;
create table v2_sync_private.bindings(
 scope_key text not null references v2_sync_private.scope_terms,
 drive_id text not null check(drive_id ~ '^[A-Za-z0-9_-]{10,150}$'),
 source_id uuid not null references public.v2_academic_sources,
 node_id uuid unique,
 revision integer,
 primary key(scope_key,drive_id),
 foreign key(source_id,node_id) references v2_material_private.nodes(source_id,id),
 check((node_id is null)=(revision is null))
);
create unique index one_anchor on v2_sync_private.bindings(source_id) where node_id is null;
create table v2_sync_private.effects(
 proposal bigint primary key references v2_sync_private.proposals,
 actor uuid not null, applied_at timestamptz not null default now(),
 prior jsonb, result jsonb not null, restored jsonb, restored_by uuid, restored_at timestamptz
);
alter table v2_sync_private.bindings enable row level security;
alter table v2_sync_private.effects enable row level security;
revoke all on v2_sync_private.bindings,v2_sync_private.effects from public,anon,authenticated,service_role;
alter table v2_sync_private.proposals drop constraint proposals_decision_check;
alter table v2_sync_private.proposals add constraint proposals_decision_check
 check(decision in ('pending','reviewed','deferred','approved','applied','restored'));

create function public.v2_apply_drive_change(p_snapshot uuid,p_proposal bigint,p_revision integer,p_restore boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 a uuid:=v2_upload_private.current_actor(); n v2_sync_private.snapshots%rowtype;
 q v2_sync_private.proposals%rowtype; b v2_sync_private.bindings%rowtype;
 dest v2_sync_private.bindings%rowtype; effect v2_sync_private.effects%rowtype;
 ctx jsonb; expected text; item jsonb; old jsonb; outrow jsonb; action text;
begin
 if a is null then raise exception using errcode='42501',message='Admin required';end if;
 perform pg_catalog.pg_advisory_xact_lock(62102,1);
 select x.* into n from v2_sync_private.snapshots x join v2_sync_private.scopes s on s.scope_key=x.scope_key
 where x.id=p_snapshot and x.complete and (p_restore or s.generation=x.generation) for update of s;
 if not found or p_restore is null then raise exception using errcode='40001',message='Snapshot unavailable';end if;
 select * into q from v2_sync_private.proposals where snapshot_id=n.id and id=p_proposal for update;
 if not found or q.revision is distinct from p_revision or q.decision<>(case when p_restore then 'applied' else 'approved' end)
 then raise exception using errcode='40001',message='Decision conflict';end if;
 select * into b from v2_sync_private.bindings where scope_key=n.scope_key and drive_id=q.drive_id for update;
 if b.node_id is not null then
  select to_jsonb(m) into old from v2_material_private.nodes m where m.id=b.node_id and m.revision=b.revision for update;
  if not found then raise exception using errcode='40001',message='Local edit';end if;
 end if;
 if p_restore then
  select * into effect from v2_sync_private.effects where proposal=q.id;
  if not found or old is distinct from effect.result then raise exception using errcode='40001',message='Restore conflict';end if;
  if effect.prior is null or (effect.prior->>'archived')::boolean then
   outrow:=public.v2_change_material_node(b.node_id,b.revision,'archive');
  elsif q.kind='rename_candidate' then
   outrow:=public.v2_change_material_node(b.node_id,b.revision,'edit',effect.prior->>'title',(effect.prior->>'sort_order')::int);
  else
   outrow:=public.v2_change_material_node(b.node_id,b.revision,'move',null,null,(effect.prior->>'parent_id')::uuid);
  end if;
  update v2_sync_private.effects set restored=outrow,restored_by=a,restored_at=now() where proposal=q.id;
  action:='restored';
 else
 ctx:=public.v2_drive_sync_context(n.scope_key);
 expected:=encode(sha256(convert_to(jsonb_build_array(n.scope_key,n.root_id,ctx->>'term',
   n.generation-1,ctx->'resources')::text,'UTF8')),'hex');
 if n.inventory->>'mappingFingerprint' is distinct from expected or ctx->>'rootId' is distinct from n.root_id
 or exists(select 1 from v2_sync_private.requests where scope_key=n.scope_key and generation=n.generation
   and state in ('queued','running','expired','failed'))
 then raise exception using errcode='40001',message='Fresh scan required';end if;
  select e into item from jsonb_array_elements(n.inventory->'entries') e where e->>'id'=q.drive_id;
  if item is null or item->>'kind' not in ('folder','file') or item->>'name' is distinct from q.details->>'name'
   or btrim(item->>'name')<>item->>'name' or exists(select 1 from v2_sync_private.proposals x
   where x.snapshot_id=n.id and x.drive_id=q.drive_id and x.kind in ('duplicate_review','shared_identity_review','content_change_candidate'))
   or exists(select 1 from v2_upload_private.items where provider_id=q.drive_id)
  then raise exception using errcode='55000',message='Ambiguous identity or content';end if;
  select * into dest from v2_sync_private.bindings where scope_key=n.scope_key and drive_id=item->>'parentId' for update;
  if not found or not exists(select 1 from public.v2_academic_sources s join public.courses c on c.id=s.course_id
     where s.id=dest.source_id and c.term_key=ctx->>'term')
   or (dest.node_id is not null and not exists(select 1 from v2_material_private.nodes where id=dest.node_id and revision=dest.revision and not archived))
   or (b.source_id is not null and b.source_id<>dest.source_id)
  then raise exception using errcode='55000',message='Map destination first';end if;
  if q.kind='new_'||(item->>'kind') then
   if b.source_id is null then
    outrow:=public.v2_create_material_node(dest.source_id,dest.node_id,item->>'kind',item->>'name',0);
    insert into v2_sync_private.bindings values(n.scope_key,q.drive_id,dest.source_id,(outrow->>'id')::uuid,1);
   elsif (old->>'archived')::boolean and old->>'title'=item->>'name' and old->>'kind'=item->>'kind'
     and (old->>'parent_id')::uuid is not distinct from dest.node_id
     and exists(select 1 from v2_sync_private.effects where restored=old) then
    outrow:=public.v2_change_material_node(b.node_id,b.revision,'restore');
   else raise exception using errcode='55000',message='Already bound';end if;
  elsif old is null or old->>'kind'<>item->>'kind' then raise exception using errcode='55000',message='Missing identity';
  elsif q.kind='rename_candidate' and old->>'title'=q.details->>'priorName' then
   outrow:=public.v2_change_material_node(b.node_id,b.revision,'edit',item->>'name',(old->>'sort_order')::int);
  elsif q.kind='move_candidate' and exists(select 1 from v2_sync_private.bindings x where x.scope_key=n.scope_key
    and x.drive_id=q.details->>'from' and x.source_id=b.source_id and x.node_id is not distinct from (old->>'parent_id')::uuid) then
   outrow:=public.v2_change_material_node(b.node_id,b.revision,'move',null,null,dest.node_id);
  else raise exception using errcode='55000',message='Unsupported or conflicting change';end if;
  insert into v2_sync_private.effects(proposal,actor,prior,result) values(q.id,a,old,outrow);
  action:='applied';
 end if;
 update v2_sync_private.bindings set revision=(outrow->>'revision')::int where node_id=(outrow->>'id')::uuid;
 update v2_sync_private.proposals set decision=action,revision=revision+1 where id=q.id;
 insert into v2_sync_private.audit(proposal_id,actor_id,prior_decision,next_decision,revision)
 values(q.id,a,q.decision,action,q.revision+1);
 return jsonb_build_object('id',q.id::text,'revision',q.revision+1,'decision',action);
end $$;
revoke all on function public.v2_apply_drive_change(uuid,bigint,integer,boolean) from public,anon,authenticated,service_role;
grant execute on function public.v2_apply_drive_change(uuid,bigint,integer,boolean) to authenticated;
commit;
