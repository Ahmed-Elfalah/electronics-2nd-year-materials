-- Candidate only. Not an applied migration. Run solely on disposable fixture.
-- Scope: future postgres-owned objects in public; global PUBLIC routine default
-- for postgres is deliberately separate in effect and requires cross-schema review.
begin;
set local lock_timeout = '3s';
set local statement_timeout = '15s';
do $guard$
begin
  if current_user <> 'postgres' then
    raise exception 'V2B_PREFLIGHT: unexpected creator role';
  end if;
  -- No global custom grants were observed during R01. Do not silently alter them.
  if exists (
    select 1 from pg_default_acl d
    cross join lateral aclexplode(d.defaclacl) a
    where d.defaclrole='postgres'::regrole and d.defaclnamespace=0
      and d.defaclobjtype in ('r','S','f')
      and a.grantee <> 'postgres'::regrole::oid
      and not (d.defaclobjtype='f' and a.grantee=0 and a.privilege_type='EXECUTE')
  ) then raise exception 'V2B_PREFLIGHT: unexpected global ACL'; end if;
  if exists (
    select 1 from pg_default_acl d
    cross join lateral aclexplode(d.defaclacl) a
    where d.defaclrole='postgres'::regrole
      and d.defaclnamespace='public'::regnamespace
      and d.defaclobjtype in ('r','S','f')
      and a.grantee not in ('postgres'::regrole::oid,'anon'::regrole::oid,
        'authenticated'::regrole::oid,'service_role'::regrole::oid,0)
  ) then raise exception 'V2B_PREFLIGHT: unexpected public-schema grantee'; end if;
end
$guard$;
alter default privileges for role postgres in schema public
  revoke all privileges on tables from public, anon, authenticated;
alter default privileges for role postgres in schema public
  revoke all privileges on sequences from public, anon, authenticated;
alter default privileges for role postgres in schema public
  revoke execute on functions from public, anon, authenticated;
-- PostgreSQL global defaults are additive to schema defaults. This affects
-- FUTURE postgres-owned routines in ALL schemas, not existing routines.
alter default privileges for role postgres revoke execute on functions from public;
do $verify$
begin
  if exists (
    select 1 from pg_default_acl d
    cross join lateral aclexplode(d.defaclacl) a
    where d.defaclrole='postgres'::regrole
      and d.defaclnamespace='public'::regnamespace
      and d.defaclobjtype in ('r','S','f')
      and a.grantee in (0,'anon'::regrole::oid,'authenticated'::regrole::oid)
  ) then raise exception 'V2B_VERIFY: public-schema browser grants remain'; end if;
  if not exists (
    select 1 from pg_default_acl d
    where d.defaclrole='postgres'::regrole and d.defaclnamespace=0
      and d.defaclobjtype='f'
      and not exists (select 1 from aclexplode(d.defaclacl) a where a.grantee=0)
  ) then raise exception 'V2B_VERIFY: global PUBLIC routine default remains'; end if;
end
$verify$;
commit;
