-- Disposable candidate after v2-04-snapshot-review. No scope or term is auto-enrolled.
begin;
set local lock_timeout='3s';
set local statement_timeout='20s';

create table v2_sync_private.scope_terms (
  scope_key text primary key references v2_sync_private.scopes(scope_key),
  term_key text not null unique references public.portal_terms(key)
);
alter table v2_sync_private.scope_terms enable row level security;
revoke all on v2_sync_private.scope_terms from public,anon,authenticated,service_role;

-- One consistent, bounded read. Do not paginate across changing course trees.
-- Include inactive and never-published files. Exclude student and telemetry data.
create function public.v2_drive_sync_context(p_scope text) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare
  s record;
  mappings jsonb;
  prior jsonb;
  fingerprint text;
begin
  select sc.root_id,sc.generation,t.term_key into s
    from v2_sync_private.scopes sc join v2_sync_private.scope_terms t using(scope_key)
    where sc.scope_key=p_scope;
  if not found then raise exception using errcode='55000',message='Unconfigured sync scope'; end if;
  select coalesce(jsonb_agg(to_jsonb(m) order by m.key collate "C"),'[]'::jsonb) into mappings
  from (
    select r.id::text as uuid,r.resource_key as key,r.url,r.resource_type as kind,
      c.slug as course,p.resource_key as parent
    from public.resources r join public.courses c on c.id=r.course_id
    left join public.resources p on p.id=r.parent_resource_id
    where c.term_key=s.term_key and r.resource_type in ('folder','drive')
    limit 10001
  ) m;
  if jsonb_array_length(mappings)>10000 or octet_length(mappings::text)>4000000
  then raise exception using errcode='22023',message='Resource mapping limit'; end if;

  -- A failed or incomplete run never becomes the provider comparison baseline.
  select n.inventory->'entries' into prior from v2_sync_private.snapshots n
    where n.scope_key=p_scope and n.root_id=s.root_id and n.complete
    order by n.generation desc limit 1;
  fingerprint:=encode(sha256(convert_to(jsonb_build_array(p_scope,s.root_id,s.term_key,
    s.generation,mappings)::text,'UTF8')),'hex');
  return jsonb_build_object('scope',p_scope,'rootId',s.root_id,'term',s.term_key,
    'fingerprint',fingerprint,'resources',mappings,'previous',coalesce(prior,'[]'::jsonb));
end $$;

-- Recheck the mapping and generation at submission. Exact retry after a lost
-- response goes through the original recorder's immutable payload comparison.
create function public.v2_commit_drive_scan(
  p_id uuid,p_scope text,p_captured_at timestamptz,p_baseline_ref text,
  p_inventory jsonb,p_baseline jsonb,p_proposals jsonb,p_fingerprint text
) returns jsonb language plpgsql security definer set search_path='' as $$
begin
  perform 1 from v2_sync_private.scopes where scope_key=p_scope for update;
  if not found then raise exception using errcode='55000',message='Unapproved scope'; end if;
  if p_fingerprint is null or p_inventory->>'mappingFingerprint' is distinct from p_fingerprint
  then raise exception using errcode='22023',message='Missing or inconsistent fingerprint'; end if;
  if not exists(select 1 from v2_sync_private.snapshots where id=p_id)
     and public.v2_drive_sync_context(p_scope)->>'fingerprint' is distinct from p_fingerprint
  then raise exception using errcode='PT409',message='Mapping or generation changed'; end if;
  return public.v2_record_drive_snapshot(p_id,p_scope,p_captured_at,p_baseline_ref,
    p_inventory,p_baseline,p_proposals);
end $$;

revoke all on function public.v2_record_drive_snapshot(uuid,text,timestamptz,text,jsonb,jsonb,jsonb) from service_role;
revoke all on function public.v2_drive_sync_context(text),
  public.v2_commit_drive_scan(uuid,text,timestamptz,text,jsonb,jsonb,jsonb,text)
  from public,anon,authenticated,service_role;
grant execute on function public.v2_drive_sync_context(text),
  public.v2_commit_drive_scan(uuid,text,timestamptz,text,jsonb,jsonb,jsonb,text) to service_role;
commit;
