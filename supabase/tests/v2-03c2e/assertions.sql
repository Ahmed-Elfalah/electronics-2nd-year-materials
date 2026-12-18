begin;
insert into auth.sessions values
 ('00000000-0000-4000-8000-000000000101','00000000-0000-4000-8000-000000000001',now()+interval '1 hour'),
 ('00000000-0000-4000-8000-000000000102','00000000-0000-4000-8000-000000000001',now()-interval '1 hour'),
 ('00000000-0000-4000-8000-000000000103','00000000-0000-4000-8000-000000000002',null);
set role anon;
do $$ begin
 begin perform public.v2_upload_authorize(true);raise exception 'anon admitted';exception when insufficient_privilege then null;end;
end $$;
reset role;
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',true);
do $$ declare i integer; begin
 perform set_config('request.jwt.claims','{"session_id":"00000000-0000-4000-8000-000000000102"}',true);
 if public.v2_upload_authorize(true) is not null then raise exception 'expired admitted';end if;
 perform set_config('request.jwt.claims','{"session_id":"00000000-0000-4000-8000-000000000103"}',true);
 if public.v2_upload_authorize(true) is not null then raise exception 'wrong session owner';end if;
 perform set_config('request.jwt.claims','{"session_id":"bad"}',true);
 if public.v2_upload_authorize(true) is not null then raise exception 'invalid session admitted';end if;
 perform set_config('request.jwt.claims','{"session_id":"00000000-0000-4000-8000-000000000101","is_anonymous":true}',true);
 if public.v2_upload_authorize(true) is not null then raise exception 'anonymous sign-in admitted';end if;
 perform set_config('request.jwt.claims','{"session_id":"00000000-0000-4000-8000-000000000101"}',true);
 for i in 1..60 loop
  if public.v2_upload_authorize(true) is distinct from auth.uid() then raise exception 'valid admin denied';end if;
 end loop;
 begin perform public.v2_upload_authorize(true);raise exception 'rate limit bypass';exception when sqlstate 'PT429' then null;end;
 if public.v2_upload_authorize(false) is distinct from auth.uid() then raise exception 'recheck consumed quota';end if;
 begin perform public.v2_list_upload_blockers(gen_random_uuid());raise exception 'unowned diagnostic';exception when object_not_in_prerequisite_state then null;end;
 begin perform * from v2_upload_private.admission;raise exception 'private quota exposed';exception when insufficient_privilege then null;end;
end $$;
reset role;
delete from auth.sessions where id='00000000-0000-4000-8000-000000000101';
set role authenticated;
do $$ begin if public.v2_upload_authorize(false) is not null then raise exception 'deleted session admitted';end if;end $$;
reset role;
do $$ begin if (select admitted from v2_upload_private.admission)<>60 then raise exception 'quota mismatch';end if;end $$;
rollback;
select 'V2-03C2E authorization assertions passed' as result;
