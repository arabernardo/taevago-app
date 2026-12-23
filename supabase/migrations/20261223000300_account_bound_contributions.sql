-- D2/D3: apply after both D1 migrations. No seed or account migration.
-- Only verified, explicitly approved test accounts can contribute until D4/D5.
begin;

create table taevago_private.contribution_testers (
  user_id uuid primary key references auth.users(id) on delete cascade
);
alter table taevago_private.contribution_testers enable row level security;
revoke all on taevago_private.contribution_testers from public, anon, authenticated;

-- Distinguish direct confirmations from reviews so a review cannot earn twice.
alter table public.confirmations add column kind text not null default 'manual'
  check (kind in ('manual','review'));
create index reviews_user_time_idx on public.reviews(user_id, created_at);
create index confirmations_user_time_idx on public.confirmations(user_id, created_at);
create index reports_user_time_idx on public.reports(reporter_id, created_at);

create function taevago_private.require_actor(expected_owner uuid)
returns uuid language plpgsql stable set search_path = '' as $$
declare v_actor uuid := taevago_private.require_user();
begin
  if expected_owner is distinct from v_actor then raise exception 'ACCOUNT_CHANGED' using errcode='42501'; end if;
  return v_actor;
end;
$$;

create function taevago_private.require_writer(expected_owner uuid)
returns uuid language plpgsql set search_path = '' as $$
declare v_actor uuid := taevago_private.require_actor(expected_owner);
begin
  -- Serialize a user's contribution limits, including simultaneous requests.
  perform pg_advisory_xact_lock(hashtextextended('taevago:writer:' || v_actor::text,0));
  -- Lock the account and allowlist row until commit. Deletion/revocation waits.
  perform 1 from auth.users u where u.id=v_actor and u.email_confirmed_at is not null for key share;
  if not found then raise exception 'ACCOUNT_CHANGED' using errcode='42501'; end if;
  perform 1 from taevago_private.contribution_testers t where t.user_id=v_actor for key share;
  if not found then raise exception 'SHARED_TESTER_ONLY' using errcode='42501'; end if;
  return v_actor;
end;
$$;

-- Shared results expose no other account IDs. Preserve only the viewer's ID
-- and a separate total for distinct confirmations.
create function taevago_private.safe_place_payload(p public.places, viewer uuid)
returns jsonb language sql stable set search_path = '' as $$
  select (payload - 'createdBy' - 'confirmedBy') || jsonb_build_object(
    'createdBy',case when p.created_by=viewer then viewer::text else '' end,
    'confirmedBy',case when exists(select 1 from public.confirmations c where c.place_id=p.id and c.user_id=viewer)
      then jsonb_build_array(viewer) else '[]'::jsonb end,
    'confirmationCount',jsonb_array_length(payload->'confirmedBy'))
  from (select taevago_private.place_payload(p) payload) x
$$;

create function taevago_private.safe_review_payload(r public.reviews, viewer uuid)
returns jsonb language sql stable set search_path = '' as $$
  select taevago_private.review_payload(r,viewer) || jsonb_build_object(
    'userId',case when r.user_id=viewer then viewer::text else '' end)
$$;

-- Drop D1 signatures so no old unbound endpoints remain available.
drop function public.taevago_nearby(double precision,double precision,double precision);
drop function public.taevago_place(uuid);
drop function public.taevago_reviews(uuid);
drop function public.taevago_me();
drop function public.taevago_create_place(jsonb,double precision,double precision);
drop function public.taevago_confirm(uuid,double precision,double precision);
drop function public.taevago_create_review(jsonb,double precision,double precision);
drop function public.taevago_create_report(jsonb);

create function public.taevago_nearby(expected_owner uuid, origin_lat double precision, origin_lng double precision, radius_m double precision)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_actor uuid := taevago_private.require_actor(expected_owner);
begin
  perform taevago_private.check_coordinates(origin_lat,origin_lng);
  if radius_m is null or not (radius_m > 0 and radius_m <= 3000) then raise exception 'Invalid radius'; end if;
  return (select coalesce(jsonb_agg(taevago_private.safe_place_payload(p,v_actor) order by p.id),'[]'::jsonb)
    from public.places p where p.status in ('pending','live')
      and p.lat between origin_lat-radius_m/110000 and origin_lat+radius_m/110000
      and taevago_private.distance_m(origin_lat,origin_lng,p.lat,p.lng)<=radius_m);
end;
$$;

create function public.taevago_duplicates(expected_owner uuid, origin_lat double precision, origin_lng double precision)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_actor uuid := taevago_private.require_actor(expected_owner);
begin
  perform taevago_private.check_coordinates(origin_lat,origin_lng);
  return (select coalesce(jsonb_agg(taevago_private.safe_place_payload(p,v_actor) order by p.id),'[]'::jsonb)
    from public.places p where p.status<>'hidden'
    and p.lat between origin_lat-50.0/110000 and origin_lat+50.0/110000
    and taevago_private.distance_m(origin_lat,origin_lng,p.lat,p.lng)<=50);
end;
$$;

create function public.taevago_place(expected_owner uuid, place_uuid uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_actor uuid := taevago_private.require_actor(expected_owner); v_result jsonb;
begin
  select taevago_private.safe_place_payload(p,v_actor) into v_result from public.places p where p.id=place_uuid and p.status<>'hidden';
  if v_result is null then raise exception 'NOT_FOUND'; end if;
  return v_result;
end;
$$;

create function public.taevago_reviews(expected_owner uuid, place_uuid uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_actor uuid := taevago_private.require_actor(expected_owner);
begin
  if not exists(select 1 from public.places p where p.id=place_uuid and p.status<>'hidden') then raise exception 'NOT_FOUND'; end if;
  return (select coalesce(jsonb_agg(taevago_private.safe_review_payload(r,v_actor) order by r.created_at desc,r.id),'[]'::jsonb)
    from public.reviews r where r.place_id=place_uuid);
end;
$$;

create function public.taevago_me(expected_owner uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_actor uuid := taevago_private.require_actor(expected_owner);
  v_places integer; v_reviews integer; v_confirmations integer; v_total integer; v_name text;
begin
  select p.display_name into strict v_name from public.profiles p where p.id=v_actor;
  select count(*) into v_places from public.places p where p.created_by=v_actor and p.status<>'hidden';
  select count(*) into v_reviews from public.reviews r join public.places p on p.id=r.place_id where r.user_id=v_actor and p.status<>'hidden';
  select count(*) into v_confirmations from public.confirmations c join public.places p on p.id=c.place_id
    where c.user_id=v_actor and c.kind='manual' and p.status<>'hidden';
  v_total := v_places+v_reviews+v_confirmations;
  -- Accepted, non-hidden contributions; no privileged capabilities are earned.
  return jsonb_build_object('id',v_actor,'displayName',v_name,'points',v_places*20+v_reviews*10+v_confirmations*3,
    'contributions',jsonb_build_object('places',v_places,'reviews',v_reviews,'confirmations',v_confirmations),
    'trustLevel',case when v_total>=25 then 'tae_hero' when v_total>=5 then 'regular' else 'newcomer' end);
end;
$$;

create function public.taevago_create_place(expected_owner uuid, input jsonb, user_lat double precision, user_lng double precision)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_actor uuid := taevago_private.require_writer(expected_owner); v_place public.places;
  v_place_lat double precision := (input->'location'->>'lat')::double precision;
  v_place_lng double precision := (input->'location'->>'lng')::double precision;
  v_name text := regexp_replace(btrim(input->>'name'),'[[:space:]]+',' ','g');
begin
  perform taevago_private.check_near(user_lat,user_lng,v_place_lat,v_place_lng);
  -- Serialize cross-account duplicate checks as well, until geographic scale
  -- warrants more granular locking. All contributions take the actor lock first.
  perform pg_advisory_xact_lock(hashtextextended('taevago:create-place',0));
  if (select count(*) from public.places p where p.created_by=v_actor and p.created_at>=clock_timestamp()-interval '24 hours')>=5 then raise exception 'RATE_LIMIT'; end if;
  if jsonb_typeof(input) is distinct from 'object' or v_name is null or v_name !~ '[^[:space:]]'
    or jsonb_typeof(input->'features') is distinct from 'array'
    or (input ? 'notDuplicate' and jsonb_typeof(input->'notDuplicate') is distinct from 'boolean')
    or (input->>'access'='paid' and input->>'pricePhp' is null)
    then raise exception 'INVALID_INPUT'; end if;
  -- Same normalized name within 50m cannot be bypassed. Other nearby
  -- restrooms require acknowledgement; separate CRs should have distinct names.
  if exists(select 1 from public.places p where p.status<>'hidden'
      and p.lat between v_place_lat-50.0/110000 and v_place_lat+50.0/110000
      and taevago_private.distance_m(v_place_lat,v_place_lng,p.lat,p.lng)<=50
      and (lower(regexp_replace(btrim(p.name),'[[:space:]]+',' ','g'))=lower(v_name)
        or not coalesce((input->>'notDuplicate')::boolean,false)))
    then raise exception 'DUPLICATE'; end if;
  insert into public.places(name,type,access,lat,lng,location_hint,price_php,created_by)
    values(v_name,input->>'type',input->>'access',v_place_lat,v_place_lng,nullif(btrim(input->>'locationHint'),''),
      case when input->>'access'='paid' then (input->>'pricePhp')::numeric end,v_actor)
    returning * into v_place;
  insert into public.feature_votes(place_id,user_id,feature,vote)
    select distinct v_place.id,v_actor,value,true from jsonb_array_elements_text(input->'features');
  return taevago_private.safe_place_payload(v_place,v_actor);
end;
$$;

create function public.taevago_confirm(expected_owner uuid, place_uuid uuid, user_lat double precision, user_lng double precision)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_actor uuid := taevago_private.require_writer(expected_owner); v_place public.places;
begin
  select * into v_place from public.places p where p.id=place_uuid and p.status in ('pending','live') for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  perform taevago_private.check_near(user_lat,user_lng,v_place.lat,v_place.lng);
  if v_place.created_by=v_actor then raise exception 'OWN_PLACE'; end if;
  if exists(select 1 from public.confirmations c where c.place_id=v_place.id and c.user_id=v_actor) then raise exception 'ALREADY_CONFIRMED'; end if;
  if (select count(*) from public.confirmations c where c.user_id=v_actor and c.kind='manual' and c.created_at>=clock_timestamp()-interval '24 hours')>=30 then raise exception 'CONFIRM_LIMIT'; end if;
  insert into public.confirmations(place_id,user_id,kind) values(v_place.id,v_actor,'manual');
  return taevago_private.safe_place_payload(v_place,v_actor);
end;
$$;

create function public.taevago_create_review(expected_owner uuid, input jsonb, user_lat double precision, user_lng double precision)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_actor uuid := taevago_private.require_writer(expected_owner); v_place public.places; v_review public.reviews;
  v_votes jsonb := coalesce(input->'featureVotes','{}'::jsonb);
begin
  select * into v_place from public.places p where p.id=(input->>'placeId')::uuid and p.status in ('pending','live') for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  perform taevago_private.check_near(user_lat,user_lng,v_place.lat,v_place.lng);
  if v_place.created_by=v_actor then raise exception 'OWN_PLACE'; end if;
  if exists(select 1 from public.reviews r where r.place_id=v_place.id and r.user_id=v_actor and r.created_at>clock_timestamp()-interval '30 days') then raise exception 'ALREADY_REVIEWED'; end if;
  if (select count(*) from public.reviews r where r.user_id=v_actor and r.created_at>=clock_timestamp()-interval '24 hours')>=20 then raise exception 'REVIEW_LIMIT'; end if;
  if jsonb_typeof(v_votes) is distinct from 'object' or jsonb_typeof(input->'stars') is distinct from 'number' then raise exception 'INVALID_INPUT'; end if;
  if exists(select 1 from jsonb_each(v_votes) where jsonb_typeof(value)<>'boolean')
    or (input->>'stars')::numeric not in (1,2,3,4,5) then raise exception 'INVALID_INPUT'; end if;
  insert into public.reviews(place_id,user_id,stars,comment,feature_votes)
    values(v_place.id,v_actor,(input->>'stars')::numeric::integer,nullif(btrim(input->>'comment'),''),v_votes) returning * into v_review;
  insert into public.feature_votes(place_id,user_id,feature,vote)
    select v_place.id,v_actor,key,(value::text)::boolean from jsonb_each(v_votes)
    on conflict(place_id,user_id,feature) do update set vote=excluded.vote;
  insert into public.confirmations(place_id,user_id,kind) values(v_place.id,v_actor,'review') on conflict do nothing;
  return taevago_private.safe_review_payload(v_review,v_actor);
end;
$$;

create function public.taevago_create_report(expected_owner uuid, input jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_actor uuid := taevago_private.require_writer(expected_owner); v_target uuid := (input->>'targetId')::uuid; v_report public.reports;
begin
  if (select count(*) from public.reports r where r.reporter_id=v_actor and r.created_at>=clock_timestamp()-interval '24 hours')>=10 then raise exception 'REPORT_LIMIT'; end if;
  -- A report does not prove a visit; allow remote safety/correction reports.
  if input->>'targetType'='place' and exists(select 1 from public.places p where p.id=v_target and p.status<>'hidden') then
    if exists(select 1 from public.reports r where r.reporter_id=v_actor and r.place_id=v_target and r.reason=input->>'reason' and r.created_at>=clock_timestamp()-interval '24 hours') then raise exception 'ALREADY_REPORTED'; end if;
    insert into public.reports(place_id,reason,note,reporter_id) values(v_target,input->>'reason',nullif(btrim(input->>'note'),''),v_actor) returning * into v_report;
  elsif input->>'targetType'='review' and exists(select 1 from public.reviews r join public.places p on p.id=r.place_id where r.id=v_target and p.status<>'hidden') then
    if exists(select 1 from public.reports r where r.reporter_id=v_actor and r.review_id=v_target and r.reason=input->>'reason' and r.created_at>=clock_timestamp()-interval '24 hours') then raise exception 'ALREADY_REPORTED'; end if;
    insert into public.reports(review_id,reason,note,reporter_id) values(v_target,input->>'reason',nullif(btrim(input->>'note'),''),v_actor) returning * into v_report;
  else raise exception 'NOT_FOUND'; end if;
  return jsonb_build_object('id',v_report.id,'targetType',input->>'targetType','targetId',v_target,'reason',v_report.reason,'note',v_report.note,'reporterId',v_actor,'createdAt',v_report.created_at);
end;
$$;

-- Explicitly revoke defaults and grant only the account-bound signatures.
-- The table RLS and direct grants remain locked down. These definer functions
-- check ownership, verified status, allowlist, target visibility and rules.
revoke all on all functions in schema taevago_private from public, anon, authenticated;
revoke all on function public.taevago_nearby(uuid,double precision,double precision,double precision), public.taevago_duplicates(uuid,double precision,double precision),
  public.taevago_place(uuid,uuid), public.taevago_reviews(uuid,uuid), public.taevago_me(uuid),
  public.taevago_create_place(uuid,jsonb,double precision,double precision), public.taevago_confirm(uuid,uuid,double precision,double precision),
  public.taevago_create_review(uuid,jsonb,double precision,double precision), public.taevago_create_report(uuid,jsonb) from public, anon, authenticated;
grant execute on function public.taevago_nearby(uuid,double precision,double precision,double precision), public.taevago_duplicates(uuid,double precision,double precision),
  public.taevago_place(uuid,uuid), public.taevago_reviews(uuid,uuid), public.taevago_me(uuid),
  public.taevago_create_place(uuid,jsonb,double precision,double precision), public.taevago_confirm(uuid,uuid,double precision,double precision),
  public.taevago_create_review(uuid,jsonb,double precision,double precision), public.taevago_create_report(uuid,jsonb) to authenticated;
-- No testers enrolled by migration. No direct table grants or service keys.
commit;
