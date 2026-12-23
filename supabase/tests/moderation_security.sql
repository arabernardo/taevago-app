-- D5 rollback-only moderation tests. Run as database owner in the TEST project,
-- after 20261224000100_moderation.sql. RPCs run with simulated authenticated
-- roles and claims, not owner bypass. All fixtures roll back.
begin;
insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data)
values ('d5000000-0000-4000-8000-00000000000a','d5-mod@example.invalid',now(),'{"display_name":"D5 Mod"}'),
       ('d5000000-0000-4000-8000-00000000000b','d5-creator@example.invalid',now(),'{"display_name":"D5 Creator"}'),
       ('d5000000-0000-4000-8000-00000000000c','d5-reviewer@example.invalid',now(),'{"display_name":"D5 Reviewer"}'),
       ('d5000000-0000-4000-8000-00000000000d','d5-user@example.invalid',now(),'{"display_name":"D5 User"}'),
       ('d5000000-0000-4000-8000-00000000000e','d5-unverified@example.invalid',null,'{"display_name":"D5 Unverified"}');
insert into taevago_private.moderators(user_id) values
  ('d5000000-0000-4000-8000-00000000000a'),
  ('d5000000-0000-4000-8000-00000000000e'); -- allowlist cannot bypass verification
-- Fixtures written by the owner: a place by the creator, a review, votes,
-- a review-confirmation, a manual confirmation and two open reports.
insert into public.places(id,name,type,access,lat,lng,created_by)
  values ('d5000000-0000-4000-8000-000000000100','D5 synthetic CR','public','free',0.4321,0.4321,'d5000000-0000-4000-8000-00000000000b');
insert into public.reviews(id,place_id,user_id,stars,comment)
  values ('d5000000-0000-4000-8000-000000000200','d5000000-0000-4000-8000-000000000100','d5000000-0000-4000-8000-00000000000c',1,'D5 abusive text');
insert into public.feature_votes(place_id,user_id,feature,vote)
  values ('d5000000-0000-4000-8000-000000000100','d5000000-0000-4000-8000-00000000000c','soap',false);
insert into public.confirmations(place_id,user_id,kind) values
  ('d5000000-0000-4000-8000-000000000100','d5000000-0000-4000-8000-00000000000c','review'),
  ('d5000000-0000-4000-8000-000000000100','d5000000-0000-4000-8000-00000000000d','manual');
insert into public.reports(id,place_id,reason,reporter_id) values
  ('d5000000-0000-4000-8000-000000000300','d5000000-0000-4000-8000-000000000100','closed','d5000000-0000-4000-8000-00000000000d');
insert into public.reports(id,review_id,reason,note,reporter_id) values
  ('d5000000-0000-4000-8000-000000000301','d5000000-0000-4000-8000-000000000200','other','D5 offensive','d5000000-0000-4000-8000-00000000000d');

-- Anonymous callers have no access.
set local role anon;
do $$
begin
  begin perform public.taevago_is_moderator('d5000000-0000-4000-8000-00000000000a'); raise exception 'Anonymous moderator check allowed';
  exception when insufficient_privilege then null; end;
  begin perform public.taevago_mod_queue('d5000000-0000-4000-8000-00000000000a'); raise exception 'Anonymous queue allowed';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

-- A verified non-moderator cannot read the queue or act.
select set_config('request.jwt.claim.sub','d5000000-0000-4000-8000-00000000000d',true);
select set_config('request.jwt.claims','{"sub":"d5000000-0000-4000-8000-00000000000d","role":"authenticated"}',true);
set local role authenticated;
do $$
declare v_me uuid := auth.uid();
begin
  if public.taevago_is_moderator(v_me) then raise exception 'Non-moderator reported as moderator'; end if;
  begin perform public.taevago_mod_queue(v_me); raise exception 'Non-moderator queue allowed';
  exception when insufficient_privilege then if sqlerrm <> 'MODERATOR_ONLY' then raise; end if; end;
  begin perform public.taevago_mod_places(v_me); raise exception 'Non-moderator hidden list allowed';
  exception when insufficient_privilege then if sqlerrm <> 'MODERATOR_ONLY' then raise; end if; end;
  begin perform public.taevago_mod_set_place_status(v_me,'d5000000-0000-4000-8000-000000000100','hidden',null); raise exception 'Non-moderator hide allowed';
  exception when insufficient_privilege then if sqlerrm <> 'MODERATOR_ONLY' then raise; end if; end;
  begin perform public.taevago_mod_remove_review(v_me,'d5000000-0000-4000-8000-000000000200',null); raise exception 'Non-moderator removal allowed';
  exception when insufficient_privilege then if sqlerrm <> 'MODERATOR_ONLY' then raise; end if; end;
  begin perform public.taevago_mod_close_report(v_me,'d5000000-0000-4000-8000-000000000300','dismissed',null); raise exception 'Non-moderator dismiss allowed';
  exception when insufficient_privilege then if sqlerrm <> 'MODERATOR_ONLY' then raise; end if; end;
  -- Claiming to be the moderator does not work.
  begin perform public.taevago_mod_queue('d5000000-0000-4000-8000-00000000000a'); raise exception 'Moderator identity spoof allowed';
  exception when insufficient_privilege then if sqlerrm <> 'ACCOUNT_CHANGED' then raise; end if; end;
  begin perform user_id from taevago_private.moderators; raise exception 'Direct allowlist read allowed';
  exception when insufficient_privilege then null; end;
  begin update public.reports set status='dismissed'; raise exception 'Direct report update allowed';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

-- An unverified account on the allowlist is still rejected.
select set_config('request.jwt.claim.sub','d5000000-0000-4000-8000-00000000000e',true);
select set_config('request.jwt.claims','{"sub":"d5000000-0000-4000-8000-00000000000e","role":"authenticated"}',true);
set local role authenticated;
do $$
begin
  begin perform public.taevago_mod_queue(auth.uid()); raise exception 'Unverified moderator allowed';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

-- Moderator: queue contents, validation, review removal, hide/restore, dismiss.
select set_config('request.jwt.claim.sub','d5000000-0000-4000-8000-00000000000a',true);
select set_config('request.jwt.claims','{"sub":"d5000000-0000-4000-8000-00000000000a","role":"authenticated"}',true);
set local role authenticated;
do $$
declare v_mod uuid := auth.uid(); v_queue jsonb; v_result jsonb;
begin
  if not public.taevago_is_moderator(v_mod) then raise exception 'Moderator not recognised'; end if;
  v_queue := public.taevago_mod_queue(v_mod);
  if jsonb_array_length(v_queue) <> 2 then raise exception 'Queue should list 2 open reports, got %', jsonb_array_length(v_queue); end if;
  if v_queue::text like '%d5000000-0000-4000-8000-00000000000d%' or v_queue::text like '%d5000000-0000-4000-8000-00000000000c%'
    or v_queue::text like '%d5000000-0000-4000-8000-00000000000b%' then raise exception 'Queue exposes account IDs'; end if;
  if not exists(select 1 from jsonb_array_elements(v_queue) e where e->>'targetType'='review'
      and e->'review'->>'comment'='D5 abusive text' and e->'place'->>'name'='D5 synthetic CR') then raise exception 'Review report lacks context'; end if;

  begin perform public.taevago_mod_set_place_status(v_mod,'d5000000-0000-4000-8000-000000000100','live',null); raise exception 'Stored live status allowed';
  exception when raise_exception then if sqlerrm <> 'INVALID_INPUT' then raise; end if; end;
  begin perform public.taevago_mod_close_report(v_mod,'d5000000-0000-4000-8000-000000000300','deleted',null); raise exception 'Invalid outcome allowed';
  exception when raise_exception then if sqlerrm <> 'INVALID_INPUT' then raise; end if; end;
  begin perform public.taevago_mod_close_report(v_mod,'d5000000-0000-4000-8000-000000000300','dismissed',repeat('x',201)); raise exception 'Long note allowed';
  exception when raise_exception then if sqlerrm <> 'INVALID_INPUT' then raise; end if; end;
  begin perform public.taevago_mod_set_place_status(v_mod,gen_random_uuid(),'hidden',null); raise exception 'Unknown place accepted';
  exception when raise_exception then if sqlerrm <> 'NOT_FOUND' then raise; end if; end;

  v_result := public.taevago_mod_remove_review(v_mod,'d5000000-0000-4000-8000-000000000200','  abusive  ');
  if v_result->>'placeId' is distinct from 'd5000000-0000-4000-8000-000000000100' then raise exception 'Removal result wrong'; end if;
  begin perform public.taevago_mod_remove_review(v_mod,'d5000000-0000-4000-8000-000000000200',null); raise exception 'Double removal accepted';
  exception when raise_exception then if sqlerrm <> 'NOT_FOUND' then raise; end if; end;
  if jsonb_array_length(public.taevago_mod_queue(v_mod)) <> 1 then raise exception 'Review report should leave the queue'; end if;

  v_result := public.taevago_mod_set_place_status(v_mod,'d5000000-0000-4000-8000-000000000100','hidden','confirmed closed');
  if v_result->>'status' <> 'hidden' then raise exception 'Hide failed'; end if;
  if jsonb_array_length(public.taevago_mod_queue(v_mod)) <> 0 then raise exception 'Place report should be resolved by hiding'; end if;
  v_queue := public.taevago_mod_places(v_mod);
  if not exists(select 1 from jsonb_array_elements(v_queue) e where e->>'id'='d5000000-0000-4000-8000-000000000100'
      and e->>'storedStatus'='hidden' and e->>'note'='confirmed closed') then raise exception 'Hidden place not listed for restore'; end if;
  if v_queue::text like '%d5000000-0000-4000-8000-00000000000b%' then raise exception 'Hidden list exposes creator'; end if;
end $$;
reset role;

-- Owner view: side effects of removal and hiding.
do $$
begin
  if exists(select 1 from public.reviews where id='d5000000-0000-4000-8000-000000000200') then raise exception 'Review not removed'; end if;
  if exists(select 1 from public.feature_votes where user_id='d5000000-0000-4000-8000-00000000000c') then raise exception 'Reviewer votes kept'; end if;
  if exists(select 1 from public.confirmations where user_id='d5000000-0000-4000-8000-00000000000c') then raise exception 'Review confirmation kept'; end if;
  if not exists(select 1 from public.confirmations where user_id='d5000000-0000-4000-8000-00000000000d' and kind='manual') then raise exception 'Unrelated confirmation removed'; end if;
  if (select status from public.reports where id='d5000000-0000-4000-8000-000000000300') <> 'resolved'
    or (select resolution_note from public.reports where id='d5000000-0000-4000-8000-000000000300') <> 'confirmed closed' then raise exception 'Place report not resolved'; end if;
  if (select count(*) from taevago_private.moderation_log where moderator_id='d5000000-0000-4000-8000-00000000000a') <> 2 then raise exception 'Moderation log incomplete'; end if;
  if (select note from taevago_private.moderation_log where action='remove_review' and review_id='d5000000-0000-4000-8000-000000000200') <> 'abusive' then raise exception 'Log note not trimmed'; end if;
end $$;

-- Hidden place: invisible to users and no longer counts for the creator's points.
select set_config('request.jwt.claim.sub','d5000000-0000-4000-8000-00000000000b',true);
select set_config('request.jwt.claims','{"sub":"d5000000-0000-4000-8000-00000000000b","role":"authenticated"}',true);
set local role authenticated;
do $$
begin
  begin perform public.taevago_place(auth.uid(),'d5000000-0000-4000-8000-000000000100'); raise exception 'Hidden place visible';
  exception when raise_exception then if sqlerrm <> 'NOT_FOUND' then raise; end if; end;
  if (public.taevago_me(auth.uid())->>'points')::int <> 0 then raise exception 'Hidden place still earns points'; end if;
end $$;
reset role;

-- Restore, then a new report can be dismissed without changing the place.
select set_config('request.jwt.claim.sub','d5000000-0000-4000-8000-00000000000a',true);
select set_config('request.jwt.claims','{"sub":"d5000000-0000-4000-8000-00000000000a","role":"authenticated"}',true);
set local role authenticated;
do $$
declare v_mod uuid := auth.uid();
begin
  perform public.taevago_mod_set_place_status(v_mod,'d5000000-0000-4000-8000-000000000100','pending',null);
  if public.taevago_place(v_mod,'d5000000-0000-4000-8000-000000000100')->>'status' <> 'pending' then raise exception 'Restore failed'; end if;
end $$;
reset role;
insert into public.reports(id,place_id,reason,reporter_id) values
  ('d5000000-0000-4000-8000-000000000302','d5000000-0000-4000-8000-000000000100','dirty','d5000000-0000-4000-8000-00000000000d');
set local role authenticated;
do $$
declare v_mod uuid := auth.uid();
begin
  if (public.taevago_mod_close_report(v_mod,'d5000000-0000-4000-8000-000000000302','dismissed',null))->>'status' <> 'dismissed' then raise exception 'Dismiss failed'; end if;
  begin perform public.taevago_mod_close_report(v_mod,'d5000000-0000-4000-8000-000000000302','resolved',null); raise exception 'Closed report reopened';
  exception when raise_exception then if sqlerrm <> 'NOT_FOUND' then raise; end if; end;
end $$;
reset role;
do $$
begin
  if (select status from public.places where id='d5000000-0000-4000-8000-000000000100') <> 'pending' then raise exception 'Dismiss changed the place'; end if;
end $$;

-- Deleting a moderator account removes it from the allowlist.
delete from auth.users where id='d5000000-0000-4000-8000-00000000000a';
do $$
begin
  if exists(select 1 from taevago_private.moderators where user_id='d5000000-0000-4000-8000-00000000000a') then raise exception 'Moderator allowlist not cascaded'; end if;
  if exists(select 1 from taevago_private.moderation_log where moderator_id is not null and moderator_id='d5000000-0000-4000-8000-00000000000a') then raise exception 'Log keeps deleted moderator ID'; end if;
end $$;
rollback;
select 'D5 moderation security checks passed; fixtures rolled back' as result;
