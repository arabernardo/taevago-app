-- D2/D3 rollback-only integration tests. Run as database owner in TEST project.
-- All RPC calls below are made with simulated authenticated roles and claims,
-- not with owner bypass. Fixtures and allowlist changes roll back.
begin;
insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data)
values ('d2300000-0000-4000-8000-000000000001','d23-a@example.invalid',now(),'{"display_name":"D23 A"}'),
       ('d2300000-0000-4000-8000-000000000002','d23-b@example.invalid',now(),'{"display_name":"D23 B"}'),
       ('d2300000-0000-4000-8000-000000000003','d23-c@example.invalid',now(),'{"display_name":"D23 C"}'),
       ('d2300000-0000-4000-8000-000000000004','d23-d@example.invalid',now(),'{"display_name":"D23 D"}'),
       ('d2300000-0000-4000-8000-000000000005','d23-e@example.invalid',null,'{"display_name":"D23 E"}');
insert into taevago_private.contribution_testers(user_id) values
 ('d2300000-0000-4000-8000-000000000001'),('d2300000-0000-4000-8000-000000000002'),('d2300000-0000-4000-8000-000000000003'),
 ('d2300000-0000-4000-8000-000000000005'); -- allowlist cannot bypass verification

-- Anonymous and old unbound signatures unavailable.
set local role anon;
do $$
begin
  begin perform public.taevago_me('d2300000-0000-4000-8000-000000000001'); raise exception 'Anonymous RPC allowed';
  exception when insufficient_privilege then null; end;
  begin perform public.taevago_create_report('d2300000-0000-4000-8000-000000000001','{}'); raise exception 'Anonymous write allowed';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
do $$ begin
  if to_regprocedure('public.taevago_create_place(jsonb,double precision,double precision)') is not null
    or to_regprocedure('public.taevago_me()') is not null then raise exception 'Unbound D1 endpoint remains'; end if;
end $$;

-- A: create, identity and direct privileges.
select set_config('request.jwt.claim.sub','d2300000-0000-4000-8000-000000000001',true);
select set_config('request.jwt.claims','{"sub":"d2300000-0000-4000-8000-000000000001","role":"authenticated"}',true);
set local role authenticated;
do $$
declare v_a uuid := auth.uid(); v_place uuid; v_result jsonb;
  v_input jsonb := '{"name":"D23 synthetic CR","type":"public","access":"free","location":{"lat":0.2345,"lng":0.2345},"features":["soap"],"notDuplicate":true,"status":"live","createdBy":"spoofed","ratingAvg":5}';
begin
  begin perform public.taevago_me('d2300000-0000-4000-8000-000000000002'); raise exception 'Wrong-account profile read';
  exception when insufficient_privilege then if sqlerrm <> 'ACCOUNT_CHANGED' then raise; end if; end;
  begin perform public.taevago_create_place('d2300000-0000-4000-8000-000000000002',v_input,0.2345,0.2345); raise exception 'Wrong-account write';
  exception when insufficient_privilege then if sqlerrm <> 'ACCOUNT_CHANGED' then raise; end if; end;
  begin perform public.taevago_create_place(v_a,v_input,0.25,0.2345); raise exception 'Far create allowed';
  exception when raise_exception then if sqlerrm <> 'TOO_FAR' then raise; end if; end;
  v_result := public.taevago_create_place(v_a,v_input,0.2345,0.2345);
  v_place := (v_result->>'id')::uuid;
  if v_result->>'status' is distinct from 'pending' or v_result->>'createdBy' is distinct from v_a::text
      or (v_result->>'ratingCount')::int is distinct from 0 then raise exception 'Creator spoof/initial state failed'; end if;
  perform set_config('taevago_test.d23_place',v_place::text,true);
  begin perform public.taevago_create_place(v_a,v_input,0.2345,0.2345); raise exception 'Duplicate override accepted exact match';
  exception when raise_exception then if sqlerrm <> 'DUPLICATE' then raise; end if; end;
  begin perform public.taevago_create_place(v_a,v_input||'{"name":"Different nearby CR","notDuplicate":false}',0.2345,0.2345); raise exception 'Nearby acknowledgement missing';
  exception when raise_exception then if sqlerrm <> 'DUPLICATE' then raise; end if; end;
  begin perform public.taevago_confirm(v_a,v_place,0.2345,0.2345); raise exception 'Own confirmation allowed';
  exception when raise_exception then if sqlerrm <> 'OWN_PLACE' then raise; end if; end;
  begin perform public.taevago_create_review(v_a,jsonb_build_object('placeId',v_place,'stars',5),0.2345,0.2345); raise exception 'Own review allowed';
  exception when raise_exception then if sqlerrm <> 'OWN_PLACE' then raise; end if; end;
  if (public.taevago_me(v_a)->>'points')::int is distinct from 20 then raise exception 'Wrong create points'; end if;
  begin update public.places set status='live' where id=v_place; raise exception 'Direct update allowed';
  exception when insufficient_privilege then null; end;
  begin perform id from public.reports; raise exception 'Direct report reading allowed';
  exception when insufficient_privilege then null; end;
  begin insert into taevago_private.contribution_testers values(v_a); raise exception 'Self enrollment allowed';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

-- B: find A's CR, review it, no double reward, no identity leaks.
select set_config('request.jwt.claim.sub','d2300000-0000-4000-8000-000000000002',true);
select set_config('request.jwt.claims','{"sub":"d2300000-0000-4000-8000-000000000002","role":"authenticated"}',true);
set local role authenticated;
do $$
declare v_b uuid := auth.uid(); v_place uuid := current_setting('taevago_test.d23_place')::uuid; v_result jsonb;
  v_review jsonb := jsonb_build_object('placeId',v_place,'stars',4,'featureVotes','{"soap":true}'::jsonb,'userId','spoofed');
begin
  if not exists(select 1 from jsonb_array_elements(public.taevago_nearby(v_b,0.2345,0.2345,1000)) x where x->>'id'=v_place::text) then raise exception 'Cross-account nearby failed'; end if;
  if not exists(select 1 from jsonb_array_elements(public.taevago_duplicates(v_b,0.2345,0.2345)) x where x->>'id'=v_place::text) then raise exception 'Duplicate list missing'; end if;
  if public.taevago_place(v_b,v_place)->>'createdBy' is distinct from '' then raise exception 'Other creator ID exposed'; end if;
  begin perform public.taevago_confirm(v_b,v_place,0.25,0.2345); raise exception 'Far confirmation allowed';
  exception when raise_exception then if sqlerrm <> 'TOO_FAR' then raise; end if; end;
  begin perform public.taevago_create_review(v_b,v_review,0.25,0.2345); raise exception 'Far review allowed';
  exception when raise_exception then if sqlerrm <> 'TOO_FAR' then raise; end if; end;
  begin perform public.taevago_create_review(v_b,v_review||'{"stars":4.5}',0.2345,0.2345); raise exception 'Fractional stars allowed';
  exception when raise_exception then if sqlerrm <> 'INVALID_INPUT' then raise; end if; end;
  v_result := public.taevago_create_review(v_b,v_review,0.2345,0.2345);
  if v_result->>'userId' is distinct from v_b::text then raise exception 'Wrong review owner'; end if;
  v_result := public.taevago_place(v_b,v_place);
  if v_result->>'status' is distinct from 'pending' or (v_result->>'confirmationCount')::int is distinct from 1
     or (v_result->'features'->'soap'->>'total')::int is distinct from 2 then raise exception 'First confirmation/aggregate failed'; end if;
  if (public.taevago_me(v_b)->>'points')::int is distinct from 10 then raise exception 'Review double rewarded'; end if;
  begin perform public.taevago_create_review(v_b,v_review,0.2345,0.2345); raise exception 'Cooldown bypassed';
  exception when raise_exception then if sqlerrm <> 'ALREADY_REVIEWED' then raise; end if; end;
  begin perform public.taevago_confirm(v_b,v_place,0.2345,0.2345); raise exception 'Same account confirmed twice';
  exception when raise_exception then if sqlerrm <> 'ALREADY_CONFIRMED' then raise; end if; end;
  begin perform public.taevago_create_report(v_b,jsonb_build_object('targetType','place','targetId',v_place,'reason','other','note','   ')); raise exception 'Empty other report allowed';
  exception when check_violation then null; end;
  perform public.taevago_create_report(v_b,jsonb_build_object('targetType','place','targetId',v_place,'reason','other','note','Synthetic report'));
  begin perform public.taevago_create_report(v_b,jsonb_build_object('targetType','place','targetId',v_place,'reason','other','note','Again')); raise exception 'Duplicate report allowed';
  exception when raise_exception then if sqlerrm <> 'ALREADY_REPORTED' then raise; end if; end;
end $$;
reset role;

-- After the 30-day window a review is allowed, without a second confirmation.
update public.reviews set created_at=now()-interval '31 days'
 where user_id='d2300000-0000-4000-8000-000000000002' and place_id=current_setting('taevago_test.d23_place')::uuid;
set local role authenticated;
do $$
declare v_b uuid := auth.uid(); v_place uuid := current_setting('taevago_test.d23_place')::uuid; v_result jsonb;
begin
  perform public.taevago_create_review(v_b,jsonb_build_object('placeId',v_place,'stars',5,'featureVotes','{"soap":false}'::jsonb),0.2345,0.2345);
  v_result := public.taevago_place(v_b,v_place);
  if (v_result->>'ratingCount')::int is distinct from 2 or (v_result->>'confirmationCount')::int is distinct from 1
    or (v_result->'features'->'soap'->>'total')::int is distinct from 2
    or (v_result->'features'->'soap'->>'yes')::int is distinct from 1 then raise exception 'Cooldown expiry/current vote failed'; end if;
  if (public.taevago_me(v_b)->>'points')::int is distinct from 20 then raise exception 'Repeat review points incorrect'; end if;
end $$;
reset role;

-- C: second distinct confirmation; no other reviewer ID.
select set_config('request.jwt.claim.sub','d2300000-0000-4000-8000-000000000003',true);
select set_config('request.jwt.claims','{"sub":"d2300000-0000-4000-8000-000000000003","role":"authenticated"}',true);
set local role authenticated;
do $$
declare v_c uuid := auth.uid(); v_place uuid := current_setting('taevago_test.d23_place')::uuid; v_result jsonb;
begin
  v_result := public.taevago_confirm(v_c,v_place,0.2345,0.2345);
  if v_result->>'status' is distinct from 'live' or (v_result->>'confirmationCount')::int is distinct from 2
      or jsonb_array_length(v_result->'confirmedBy') is distinct from 1 then raise exception 'Distinct verification or redaction failed'; end if;
  if (public.taevago_me(v_c)->>'points')::int is distinct from 3 then raise exception 'Wrong confirmation points'; end if;
  if public.taevago_reviews(v_c,v_place)->0->>'userId' is distinct from '' then raise exception 'Other reviewer ID exposed'; end if;
end $$;
reset role;

-- Verified unapproved D, unverified approved E.
select set_config('request.jwt.claim.sub','d2300000-0000-4000-8000-000000000004',true);
select set_config('request.jwt.claims','{"sub":"d2300000-0000-4000-8000-000000000004","role":"authenticated"}',true);
set local role authenticated;
do $$
begin
  begin perform public.taevago_create_report(auth.uid(),'{}'); raise exception 'Unapproved write allowed';
  exception when insufficient_privilege then if sqlerrm <> 'SHARED_TESTER_ONLY' then raise; end if; end;
end $$;
reset role;
select set_config('request.jwt.claim.sub','d2300000-0000-4000-8000-000000000005',true);
select set_config('request.jwt.claims','{"sub":"d2300000-0000-4000-8000-000000000005","role":"authenticated"}',true);
set local role authenticated;
do $$
begin
  begin perform public.taevago_me(auth.uid()); raise exception 'Unverified read allowed';
  exception when insufficient_privilege then null; end;
  begin perform public.taevago_create_report(auth.uid(),'{}'); raise exception 'Unverified write allowed';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

-- Fill caps using owner-only synthetic fixtures (all rolled back).
insert into public.places(name,type,access,lat,lng,created_by)
  select 'D23 daily place '||n,'public','free',0.2345,0.2345,'d2300000-0000-4000-8000-000000000001'
  from generate_series(1,4) n;
insert into public.places(name,type,access,lat,lng)
  select 'D23 cap fixture '||n,'public','free',0.2345,0.2345 from generate_series(1,31) n;
insert into public.reviews(place_id,user_id,stars)
  select p.id,'d2300000-0000-4000-8000-000000000002',4 from public.places p where p.name like 'D23 cap fixture %' order by p.name limit 19;
insert into public.confirmations(place_id,user_id,kind)
  select p.id,'d2300000-0000-4000-8000-000000000003','manual' from public.places p where p.name like 'D23 cap fixture %' order by p.name limit 29;
insert into public.reports(place_id,reason,reporter_id)
  select p.id,'dirty','d2300000-0000-4000-8000-000000000002' from public.places p where p.name like 'D23 cap fixture %' order by p.name limit 9;
select set_config('taevago_test.d23_cap_place',(select id::text from public.places where name='D23 cap fixture 9' limit 1),true);

select set_config('request.jwt.claim.sub','d2300000-0000-4000-8000-000000000001',true);
select set_config('request.jwt.claims','{"sub":"d2300000-0000-4000-8000-000000000001","role":"authenticated"}',true);
set local role authenticated;
do $$
begin
  if public.taevago_me(auth.uid())->>'trustLevel' is distinct from 'regular' then raise exception 'Regular trust threshold failed'; end if;
  begin perform public.taevago_create_place(auth.uid(),'{"name":"D23 extra place","type":"public","access":"free","location":{"lat":0.2345,"lng":0.2345},"features":[],"notDuplicate":true}',0.2345,0.2345); raise exception 'Place daily limit bypassed';
  exception when raise_exception then if sqlerrm <> 'RATE_LIMIT' then raise; end if; end;
end $$;
reset role;
select set_config('request.jwt.claim.sub','d2300000-0000-4000-8000-000000000002',true);
select set_config('request.jwt.claims','{"sub":"d2300000-0000-4000-8000-000000000002","role":"authenticated"}',true);
set local role authenticated;
do $$
declare v_target uuid := current_setting('taevago_test.d23_cap_place')::uuid;
begin
  begin perform public.taevago_create_review(auth.uid(),jsonb_build_object('placeId',v_target,'stars',4),0.2345,0.2345); raise exception 'Review daily limit bypassed';
  exception when raise_exception then if sqlerrm <> 'REVIEW_LIMIT' then raise; end if; end;
  begin perform public.taevago_create_report(auth.uid(),jsonb_build_object('targetType','place','targetId',v_target,'reason','closed')); raise exception 'Report daily limit bypassed';
  exception when raise_exception then if sqlerrm <> 'REPORT_LIMIT' then raise; end if; end;
end $$;
reset role;
select set_config('request.jwt.claim.sub','d2300000-0000-4000-8000-000000000003',true);
select set_config('request.jwt.claims','{"sub":"d2300000-0000-4000-8000-000000000003","role":"authenticated"}',true);
set local role authenticated;
do $$
begin
  if public.taevago_me(auth.uid())->>'trustLevel' is distinct from 'tae_hero' then raise exception 'Tae Hero trust threshold failed'; end if;
  begin perform public.taevago_confirm(auth.uid(),current_setting('taevago_test.d23_cap_place')::uuid,0.2345,0.2345); raise exception 'Confirmation daily limit bypassed';
  exception when raise_exception then if sqlerrm <> 'CONFIRM_LIMIT' then raise; end if; end;
end $$;
reset role;

-- Delete B: review, vote, confirmation, report, allowlist row cascade.
delete from auth.users where id='d2300000-0000-4000-8000-000000000002';
do $$
declare v_b uuid := 'd2300000-0000-4000-8000-000000000002';
begin
  if exists(select 1 from public.reviews where user_id=v_b) or exists(select 1 from public.feature_votes where user_id=v_b)
    or exists(select 1 from public.confirmations where user_id=v_b) or exists(select 1 from public.reports where reporter_id=v_b)
    or exists(select 1 from taevago_private.contribution_testers where user_id=v_b) then raise exception 'Deletion cascade failed'; end if;
end $$;
set local role authenticated;
do $$
declare v_result jsonb := public.taevago_place(auth.uid(),current_setting('taevago_test.d23_place')::uuid);
begin
  if v_result->>'status' is distinct from 'pending' or (v_result->>'confirmationCount')::int is distinct from 1
    or (v_result->>'ratingCount')::int is distinct from 0 then raise exception 'Deletion aggregate/verification failed'; end if;
end $$;
reset role;
delete from auth.users where id='d2300000-0000-4000-8000-000000000001';
do $$
begin
  if not exists(select 1 from public.places where id=current_setting('taevago_test.d23_place')::uuid and created_by is null) then raise exception 'Creator retention failed'; end if;
end $$;
update public.places set status='hidden' where id=current_setting('taevago_test.d23_place')::uuid;
set local role authenticated;
do $$
begin
  begin perform public.taevago_place(auth.uid(),current_setting('taevago_test.d23_place')::uuid); raise exception 'Hidden place exposed';
  exception when raise_exception then if sqlerrm <> 'NOT_FOUND' then raise; end if; end;
end $$;
reset role;
rollback;
select 'D2/D3 account and contribution security checks passed; fixtures rolled back' as result;
