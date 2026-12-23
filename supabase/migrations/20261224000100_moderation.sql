-- D5: report review and moderation. Apply after 20261223000300_account_bound_contributions.sql.
-- Moderators are approved only by the project owner in SQL Editor; the list starts empty.
-- Moderators see report reasons and the reported content, never reporter identities.
begin;

create table taevago_private.moderators (
  user_id uuid primary key references auth.users(id) on delete cascade
);
alter table taevago_private.moderators enable row level security;
revoke all on taevago_private.moderators from public, anon, authenticated;

-- Report lifecycle. Existing reports start as open.
alter table public.reports
  add column status text not null default 'open' check (status in ('open','resolved','dismissed')),
  add column resolved_at timestamptz,
  add column resolution_note text check (char_length(resolution_note) <= 200);
create index reports_open_idx on public.reports(created_at, id) where status = 'open';

-- Audit trail. Keeps IDs only (no review text) and survives deletion of the target.
create table taevago_private.moderation_log (
  id uuid primary key default gen_random_uuid(),
  moderator_id uuid references auth.users(id) on delete set null,
  action text not null check (action in ('set_place_status','remove_review','resolve_report','dismiss_report')),
  place_id uuid,
  review_id uuid,
  report_id uuid,
  new_status text,
  note text check (char_length(note) <= 200),
  created_at timestamptz not null default now()
);
alter table taevago_private.moderation_log enable row level security;
revoke all on taevago_private.moderation_log from public, anon, authenticated;

create function taevago_private.require_moderator(expected_owner uuid)
returns uuid language plpgsql stable set search_path = '' as $$
declare v_actor uuid := taevago_private.require_actor(expected_owner);
begin
  if not exists(select 1 from taevago_private.moderators m where m.user_id = v_actor) then
    raise exception 'MODERATOR_ONLY' using errcode = '42501';
  end if;
  return v_actor;
end;
$$;

create function taevago_private.clean_note(note text)
returns text language plpgsql immutable set search_path = '' as $$
declare v text := nullif(btrim(note), '');
begin
  if char_length(v) > 200 then raise exception 'INVALID_INPUT'; end if;
  return v;
end;
$$;

-- Lets the app show the Moderation entry. Not an authorization by itself:
-- every moderation RPC rechecks the allowlist.
create function public.taevago_is_moderator(expected_owner uuid)
returns boolean language plpgsql stable security definer set search_path = '' as $$
declare v_actor uuid := taevago_private.require_actor(expected_owner);
begin
  return exists(select 1 from taevago_private.moderators m where m.user_id = v_actor);
end;
$$;

-- Open reports, oldest first, including reports on hidden or closed places.
create function public.taevago_mod_queue(expected_owner uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_actor uuid := taevago_private.require_moderator(expected_owner);
begin
  return (select coalesce(jsonb_agg(q.item order by q.created_at, q.id), '[]'::jsonb) from (
    select r.id, r.created_at, jsonb_build_object(
      'id', r.id, 'reason', r.reason, 'note', r.note, 'createdAt', r.created_at,
      'targetType', case when r.place_id is not null then 'place' else 'review' end,
      'place', jsonb_build_object(
        'id', p.id, 'name', p.name, 'storedStatus', p.status,
        'status', case when p.status = 'pending'
          and (select count(*) from public.confirmations c where c.place_id = p.id) >= 2 then 'live' else p.status end,
        'location', jsonb_build_object('lat', p.lat, 'lng', p.lng)),
      'review', case when rv.id is null then null else
        jsonb_build_object('id', rv.id, 'stars', rv.stars, 'comment', rv.comment, 'createdAt', rv.created_at) end,
      'openReportsOnTarget', (select count(*) from public.reports o where o.status = 'open'
        and (o.place_id = r.place_id or o.review_id = r.review_id))
    ) item
    from public.reports r
    left join public.reviews rv on rv.id = r.review_id
    join public.places p on p.id = coalesce(r.place_id, rv.place_id)
    where r.status = 'open'
    order by r.created_at, r.id
    limit 100
  ) q);
end;
$$;

-- Hidden and closed places, so a moderator can restore them (hidden places
-- cannot be reported again, so they never return to the report queue).
create function public.taevago_mod_places(expected_owner uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_actor uuid := taevago_private.require_moderator(expected_owner);
begin
  return (select coalesce(jsonb_agg(q.item order by q.changed_at desc, q.id), '[]'::jsonb) from (
    select p.id, coalesce(l.changed_at, p.created_at) changed_at, jsonb_build_object(
      'id', p.id, 'name', p.name, 'storedStatus', p.status,
      'location', jsonb_build_object('lat', p.lat, 'lng', p.lng),
      'changedAt', coalesce(l.changed_at, p.created_at), 'note', l.note) item
    from public.places p
    left join lateral (select m.created_at changed_at, m.note from taevago_private.moderation_log m
      where m.place_id = p.id and m.action = 'set_place_status' order by m.created_at desc limit 1) l on true
    where p.status in ('hidden','closed')
    order by changed_at desc, p.id
    limit 100
  ) q);
end;
$$;

-- Hide, close or restore a place. Restoring sets 'pending'; live status stays
-- derived from two distinct confirmations. Resolves the place's open reports.
create function public.taevago_mod_set_place_status(expected_owner uuid, place_uuid uuid, new_status text, note text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_actor uuid := taevago_private.require_moderator(expected_owner);
  v_note text := taevago_private.clean_note(note); v_place public.places;
begin
  if new_status is null or new_status not in ('pending','closed','hidden') then raise exception 'INVALID_INPUT'; end if;
  update public.places p set status = new_status where p.id = place_uuid returning * into v_place;
  if not found then raise exception 'NOT_FOUND'; end if;
  update public.reports r set status = 'resolved', resolved_at = clock_timestamp(), resolution_note = v_note
    where r.place_id = place_uuid and r.status = 'open';
  insert into taevago_private.moderation_log(moderator_id, action, place_id, new_status, note)
    values (v_actor, 'set_place_status', place_uuid, new_status, v_note);
  return jsonb_build_object('id', v_place.id, 'status', v_place.status);
end;
$$;

-- Permanently remove an abusive review. Its reports cascade away with it; the
-- log keeps the IDs. The reviewer's feature votes and review-confirmation for
-- the place are removed only if no other review of theirs remains there.
create function public.taevago_mod_remove_review(expected_owner uuid, review_uuid uuid, note text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_actor uuid := taevago_private.require_moderator(expected_owner);
  v_note text := taevago_private.clean_note(note); v_review public.reviews;
begin
  select * into v_review from public.reviews r where r.id = review_uuid;
  if not found then raise exception 'NOT_FOUND'; end if;
  -- Same row lock as taevago_create_review, so aggregates stay consistent.
  perform 1 from public.places p where p.id = v_review.place_id for update;
  delete from public.reviews r where r.id = review_uuid;
  if not exists(select 1 from public.reviews r where r.place_id = v_review.place_id and r.user_id = v_review.user_id) then
    delete from public.feature_votes f where f.place_id = v_review.place_id and f.user_id = v_review.user_id;
    delete from public.confirmations c where c.place_id = v_review.place_id and c.user_id = v_review.user_id and c.kind = 'review';
  end if;
  insert into taevago_private.moderation_log(moderator_id, action, place_id, review_id, note)
    values (v_actor, 'remove_review', v_review.place_id, review_uuid, v_note);
  return jsonb_build_object('id', review_uuid, 'placeId', v_review.place_id);
end;
$$;

-- Close one report without changing its target.
create function public.taevago_mod_close_report(expected_owner uuid, report_uuid uuid, outcome text, note text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_actor uuid := taevago_private.require_moderator(expected_owner);
  v_note text := taevago_private.clean_note(note); v_report public.reports;
begin
  if outcome is null or outcome not in ('resolved','dismissed') then raise exception 'INVALID_INPUT'; end if;
  update public.reports r set status = outcome, resolved_at = clock_timestamp(), resolution_note = v_note
    where r.id = report_uuid and r.status = 'open' returning * into v_report;
  if not found then raise exception 'NOT_FOUND'; end if;
  insert into taevago_private.moderation_log(moderator_id, action, place_id, review_id, report_id, note)
    values (v_actor, case when outcome = 'resolved' then 'resolve_report' else 'dismiss_report' end,
      v_report.place_id, v_report.review_id, report_uuid, v_note);
  return jsonb_build_object('id', v_report.id, 'status', v_report.status);
end;
$$;

revoke all on all functions in schema taevago_private from public, anon, authenticated;
revoke all on function public.taevago_is_moderator(uuid), public.taevago_mod_queue(uuid), public.taevago_mod_places(uuid),
  public.taevago_mod_set_place_status(uuid,uuid,text,text), public.taevago_mod_remove_review(uuid,uuid,text),
  public.taevago_mod_close_report(uuid,uuid,text,text) from public, anon, authenticated;
grant execute on function public.taevago_is_moderator(uuid), public.taevago_mod_queue(uuid), public.taevago_mod_places(uuid),
  public.taevago_mod_set_place_status(uuid,uuid,text,text), public.taevago_mod_remove_review(uuid,uuid,text),
  public.taevago_mod_close_report(uuid,uuid,text,text) to authenticated;
-- No moderators enrolled by migration. No direct table grants.
commit;
