-- D1 synthetic fixtures: run only as owner, in the dedicated test project.
-- Writes are exercised as owner with simulated claims; authenticated app roles
-- are deliberately NOT allowed to execute the write RPCs.
begin;
insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data)
values ('d1000000-0000-4000-8000-000000000001','d1-a@example.invalid',now(),'{"display_name":"D1 A"}'),
       ('d1000000-0000-4000-8000-000000000002','d1-b@example.invalid',now(),'{"display_name":"D1 B"}'),
       ('d1000000-0000-4000-8000-000000000003','d1-c@example.invalid',null,'{"display_name":"D1 C"}');
select set_config('request.jwt.claim.sub','d1000000-0000-4000-8000-000000000001',true);
select set_config('request.jwt.claims','{"sub":"d1000000-0000-4000-8000-000000000001","role":"authenticated"}',true);
do $$
declare result jsonb;
begin
  result := public.taevago_create_place('{"name":"D1 synthetic CR","type":"public","access":"free","location":{"lat":0.1234,"lng":0.1234},"features":["soap"],"notDuplicate":true,"status":"live","ratingAvg":5,"createdBy":"spoofed"}',0.1234,0.1234);
  if result->>'status' <> 'pending' or (result->>'ratingCount')::int <> 0 or result->>'createdBy' <> auth.uid()::text then raise exception 'Untrusted fields accepted'; end if;
  perform set_config('taevago_test.place_id',result->>'id',true);
  if (public.taevago_me()->'contributions'->>'places')::int <> 1 then raise exception 'Creator stats incorrect'; end if;
  -- Exercise the non-overridden duplicate predicate (the original ambiguous
  -- lat/lng references failed during SQL compilation even with an override).
  begin
    perform public.taevago_create_place('{"name":"D1 duplicate CR","type":"public","access":"free","location":{"lat":0.1234,"lng":0.1234},"features":[],"notDuplicate":false}',0.1234,0.1234);
    raise exception 'Duplicate place accepted';
  exception when raise_exception then if sqlerrm <> 'DUPLICATE' then raise; end if; end;
  if (public.taevago_me()->'contributions'->>'places')::int <> 1 then raise exception 'Duplicate changed creator stats'; end if;
end $$;
set local role anon;
do $$
begin
  begin perform public.taevago_nearby(0.1234,0.1234,1000); raise exception 'Anon RPC allowed';
  exception when insufficient_privilege then null; end;
  begin perform id from public.places; raise exception 'Anon table read allowed';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

select set_config('request.jwt.claim.sub','d1000000-0000-4000-8000-000000000002',true);
select set_config('request.jwt.claims','{"sub":"d1000000-0000-4000-8000-000000000002","role":"authenticated"}',true);
set local role authenticated;
do $$
declare place_id uuid := current_setting('taevago_test.place_id')::uuid;
begin
  if not exists(select 1 from jsonb_array_elements(public.taevago_nearby(0.1234,0.1234,1000)) as x where x->>'id'=place_id::text) then
    raise exception 'B cannot read A place';
  end if;
  if public.taevago_place(place_id)->>'id' <> place_id::text then raise exception 'Details missing'; end if;
  if (public.taevago_me()->'contributions'->>'places')::int <> 0 then raise exception 'B profile not isolated'; end if;
  begin update public.places set status='live' where id=place_id; raise exception 'Direct update allowed';
  exception when insufficient_privilege then null; end;
  begin perform public.taevago_confirm(place_id,0.1234,0.1234); raise exception 'Write RPC granted prematurely';
  exception when insufficient_privilege then null; end;
  begin perform reporter_id from public.reports; raise exception 'Direct report read allowed';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

do $$
declare place_id uuid := current_setting('taevago_test.place_id')::uuid; result jsonb;
begin
  result := public.taevago_create_review(jsonb_build_object('placeId',place_id,'stars',4,'featureVotes','{"soap":true}'::jsonb),0.1234,0.1234);
  if result->>'userId' <> auth.uid()::text then raise exception 'Review identity incorrect'; end if;
  result := public.taevago_place(place_id);
  if (result->>'ratingCount')::int <> 1 or (result->'features'->'soap'->>'total')::int <> 2 then raise exception 'Aggregates incorrect'; end if;
  begin perform public.taevago_confirm(place_id,0.1234,0.1234); raise exception 'Duplicate confirmation accepted';
  exception when raise_exception then if sqlerrm <> 'ALREADY_CONFIRMED' then raise; end if; end;
  begin perform public.taevago_create_report(jsonb_build_object('targetType','place','targetId',place_id,'reason','other','note','   ')); raise exception 'Blank report allowed';
  exception when check_violation then null; end;
  perform public.taevago_create_report(jsonb_build_object('targetType','place','targetId',place_id,'reason','other','note','Synthetic report'));
end $$;

select set_config('request.jwt.claim.sub','d1000000-0000-4000-8000-000000000003',true);
select set_config('request.jwt.claims','{"sub":"d1000000-0000-4000-8000-000000000003","role":"authenticated"}',true);
set local role authenticated;
do $$
begin
  begin perform public.taevago_nearby(0.1234,0.1234,1000); raise exception 'Unverified account allowed';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
update public.places set status='hidden' where id=current_setting('taevago_test.place_id')::uuid;
select set_config('request.jwt.claim.sub','d1000000-0000-4000-8000-000000000002',true);
select set_config('request.jwt.claims','{"sub":"d1000000-0000-4000-8000-000000000002","role":"authenticated"}',true);
set local role authenticated;
do $$
begin
  begin perform public.taevago_place(current_setting('taevago_test.place_id')::uuid); raise exception 'Hidden record exposed';
  exception when raise_exception then if sqlerrm <> 'NOT_FOUND' then raise; end if; end;
end $$;
reset role;
delete from auth.users where id='d1000000-0000-4000-8000-000000000002';
do $$
begin
  if exists(select 1 from public.reviews where user_id='d1000000-0000-4000-8000-000000000002')
    or exists(select 1 from public.confirmations where user_id='d1000000-0000-4000-8000-000000000002')
    or exists(select 1 from public.feature_votes where user_id='d1000000-0000-4000-8000-000000000002')
    or exists(select 1 from public.reports where reporter_id='d1000000-0000-4000-8000-000000000002') then raise exception 'Deletion cascade failed'; end if;
end $$;
rollback;
select 'D1 shared-restroom security checks passed; fixtures rolled back' as result;
