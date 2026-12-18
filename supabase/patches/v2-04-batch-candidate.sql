begin;
alter table v2_sync_private.effects add column ordinal bigint generated always as identity;
alter table v2_sync_private.effects add column batch bigint;
create index effects_batch on v2_sync_private.effects(batch);
-- Keep the existing role, session, revision, mapping and lifecycle checks.
alter function public.v2_apply_drive_change(uuid,bigint,integer,boolean) rename to v2_apply_drive_member;
revoke all on function public.v2_apply_drive_member(uuid,bigint,integer,boolean) from public,anon,authenticated,service_role;

create function public.v2_apply_drive_change(p_snapshot uuid,p_proposal bigint,p_revision integer,p_restore boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if v2_upload_private.current_actor() is null then raise exception using errcode='42501';end if;
 perform pg_advisory_xact_lock(62102,1);
 if p_restore and exists(select 1 from v2_sync_private.effects where proposal=p_proposal and batch is not null)
 then raise exception using errcode='55000',message='Restore entire batch from history';end if;
 return public.v2_apply_drive_member(p_snapshot,p_proposal,p_revision,p_restore);
end $$;

create function public.v2_apply_drive_batch(p_snapshot uuid,p_items jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare pending bigint[]; picked bigint; op bigint; total int; rev int;
begin
 if v2_upload_private.current_actor() is null then raise exception using errcode='42501';end if;
 if jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items) not between 2 and 20
 or octet_length(p_items::text)>4000 then raise exception using errcode='22023',message='Invalid selection';end if;
 perform pg_advisory_xact_lock(62102,1);
 total:=jsonb_array_length(p_items);
 select array_agg(q.id order by q.id) into pending
 from v2_sync_private.proposals q join jsonb_to_recordset(p_items) x(id bigint, revision integer)
 on q.id=x.id and q.revision=x.revision
 where q.snapshot_id=p_snapshot and q.decision='approved'
 having count(distinct q.drive_id)=total;
 if pending is null then raise exception using errcode='40001',message='Stale or repeated selection';end if;
 -- Topological order. Refuse cycles and multiple changes for the same identity.
 while cardinality(pending)>0 loop
   select q.id,q.revision into picked,rev from v2_sync_private.proposals q
   where q.id=any(pending) and not exists(select 1 from v2_sync_private.proposals parent
     where parent.id=any(pending) and parent.drive_id=q.details->>'parentId')
   order by q.id limit 1;
   if not found then raise exception using errcode='55000',message='Cyclic selection';end if;
   perform public.v2_apply_drive_member(p_snapshot,picked,rev,false);
   update v2_sync_private.effects set batch=coalesce(op,ordinal) where proposal=picked returning batch into op;
   pending:=array_remove(pending,picked);
 end loop;
 return jsonb_build_object('operation',op::text,'count',total);
end $$;

create function public.v2_drive_history(p_scope text,p_before bigint default null)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if v2_upload_private.current_actor() is null then raise exception using errcode='42501';end if;
 return (select coalesce(jsonb_agg(to_jsonb(h) order by h.operation::bigint desc),'[]'::jsonb) from (
   select coalesce(e.batch,e.ordinal)::text operation,n.generation,min(e.applied_at) applied_at,
     max(e.restored_at) restored_at,jsonb_agg(jsonb_build_object('kind',q.kind,'title',e.result->>'title',
       'driveId',q.drive_id,'priorTitle',e.prior->>'title','id',q.id::text) order by e.ordinal) items
   from v2_sync_private.effects e join v2_sync_private.proposals q on q.id=e.proposal
   join v2_sync_private.snapshots n on n.id=q.snapshot_id
   where n.scope_key=p_scope and (p_before is null or coalesce(e.batch,e.ordinal)<p_before)
   group by coalesce(e.batch,e.ordinal),n.generation order by coalesce(e.batch,e.ordinal) desc limit 11
 ) h);
end $$;

create function public.v2_restore_drive_operation(p_scope text,p_operation bigint)
returns jsonb language plpgsql security definer set search_path='' as $$
declare r record; total integer:=0;
begin
 if v2_upload_private.current_actor() is null then raise exception using errcode='42501';end if;
 perform pg_advisory_xact_lock(62102,1);
 for r in select q.*,e.restored_at from v2_sync_private.effects e
   join v2_sync_private.proposals q on q.id=e.proposal join v2_sync_private.snapshots n on n.id=q.snapshot_id
   where n.scope_key=p_scope and coalesce(e.batch,e.ordinal)=p_operation order by e.ordinal desc
 loop
   if r.restored_at is not null then raise exception using errcode='40001',message='Already restored';end if;
   perform public.v2_apply_drive_member(r.snapshot_id,r.id,r.revision,true);
   total:=total+1;
 end loop;
 if total=0 then raise exception using errcode='55000',message='Operation unavailable';end if;
 return jsonb_build_object('operation',p_operation::text,'count',total);
end $$;
revoke all on function public.v2_apply_drive_change(uuid,bigint,integer,boolean),public.v2_apply_drive_batch(uuid,jsonb),
 public.v2_drive_history(text,bigint),public.v2_restore_drive_operation(text,bigint) from public,anon,authenticated,service_role;
grant execute on function public.v2_apply_drive_change(uuid,bigint,integer,boolean),public.v2_apply_drive_batch(uuid,jsonb),
 public.v2_drive_history(text,bigint),public.v2_restore_drive_operation(text,bigint) to authenticated;
commit;
