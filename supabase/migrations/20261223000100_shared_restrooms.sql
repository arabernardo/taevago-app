-- D1 foundation. Empty tables only; never copy demo records.
-- Apply after 20261222000100_create_profiles.sql in the Taevago test project.
begin;

create schema taevago_private;
revoke all on schema taevago_private from public, anon, authenticated;

create table public.places (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 3 and 80),
  type text not null check (type in ('mall','gas_station','restaurant','park','terminal','public','other')),
  access text not null check (access in ('free','paid','customers_only','needs_key')),
  lat double precision not null check (lat between -90 and 90),
  lng double precision not null check (lng between -180 and 180),
  location_hint text check (char_length(location_hint) <= 120),
  price_php numeric check (price_php between 1 and 500),
  hours jsonb check (hours is null or jsonb_typeof(hours) = 'object'),
  status text not null default 'pending' check (status in ('pending','live','closed','hidden')),
  source text not null default 'user' check (source in ('user','osm_seed')),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  check ((access = 'paid') or price_php is null)
);
create index places_lat_idx on public.places(lat) where status in ('pending','live');
create index places_creator_idx on public.places(created_by, created_at);

create table public.reviews (
  id uuid primary key default gen_random_uuid(),
  place_id uuid not null references public.places(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  stars integer not null check (stars between 1 and 5),
  comment text check (char_length(comment) <= 200),
  feature_votes jsonb not null default '{}' check (jsonb_typeof(feature_votes) = 'object'),
  created_at timestamptz not null default now()
);
create index reviews_place_idx on public.reviews(place_id, created_at desc);
create index reviews_user_idx on public.reviews(user_id, place_id, created_at desc);

create table public.feature_votes (
  place_id uuid not null references public.places(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  feature text not null check (feature in ('bidet','tissue','soap','pwd','baby_changing','gender_neutral','no_queue')),
  vote boolean not null,
  primary key (place_id, user_id, feature)
);
create index feature_votes_user_idx on public.feature_votes(user_id);

create table public.confirmations (
  place_id uuid not null references public.places(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (place_id, user_id)
);
create index confirmations_user_idx on public.confirmations(user_id);

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  place_id uuid references public.places(id) on delete cascade,
  review_id uuid references public.reviews(id) on delete cascade,
  reason text not null check (reason in ('closed','wrong_location','dirty','no_longer_free','inappropriate_photo','other')),
  note text check (char_length(note) <= 200),
  reporter_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  check (num_nonnulls(place_id, review_id) = 1),
  check (reason <> 'other' or (note is not null and note ~ '[^[:space:]]'))
);
create index reports_reporter_idx on public.reports(reporter_id);
create index reports_place_idx on public.reports(place_id);
create index reports_review_idx on public.reports(review_id);

alter table public.places enable row level security;
alter table public.reviews enable row level security;
alter table public.feature_votes enable row level security;
alter table public.confirmations enable row level security;
alter table public.reports enable row level security;
revoke all on public.places, public.reviews, public.feature_votes, public.confirmations, public.reports
  from public, anon, authenticated;
-- No direct Data API table grants yet. Checked RPCs expose only the intended
-- payloads. Policies below are defense in depth, not authorization to write.
create policy places_read on public.places for select to authenticated using (status in ('pending','live','closed'));
create policy reviews_read on public.reviews for select to authenticated using
  (exists (select 1 from public.places p where p.id = place_id));
create policy feature_votes_read on public.feature_votes for select to authenticated using
  (exists (select 1 from public.places p where p.id = place_id));
create policy confirmations_read on public.confirmations for select to authenticated using
  (exists (select 1 from public.places p where p.id = place_id));
create policy reports_read_own on public.reports for select to authenticated using (reporter_id = (select auth.uid()));

-- Great-circle distance in meters; no location history is stored.
-- Consider PostGIS/GiST once dataset size justifies it.
create function taevago_private.distance_m(a_lat double precision, a_lng double precision, b_lat double precision, b_lng double precision)
returns double precision language sql immutable strict set search_path = '' as $$
  select 2 * 6371008.8 * asin(sqrt(greatest(0.0, least(1.0,
    power(sin(radians(b_lat-a_lat)/2),2) + cos(radians(a_lat))*cos(radians(b_lat))*power(sin(radians(b_lng-a_lng)/2),2)
  ))))
$$;

create function taevago_private.check_coordinates(lat double precision, lng double precision)
returns void language plpgsql immutable set search_path = '' as $$
begin
  if lat is null or lng is null or not (lat between -90 and 90 and lng between -180 and 180) then
    raise exception 'INVALID_LOCATION';
  end if;
end;
$$;

create function taevago_private.require_user()
returns uuid language plpgsql stable set search_path = '' as $$
declare u uuid := auth.uid();
begin
  if u is null or not exists(select 1 from auth.users where id=u and email_confirmed_at is not null) then
    raise exception 'Verified account required' using errcode='42501';
  end if;
  return u;
end;
$$;

create function taevago_private.check_near(a_lat double precision, a_lng double precision, b_lat double precision, b_lng double precision)
returns void language plpgsql immutable set search_path = '' as $$
begin
  perform taevago_private.check_coordinates(a_lat,a_lng);
  perform taevago_private.check_coordinates(b_lat,b_lng);
  if taevago_private.distance_m(a_lat,a_lng,b_lat,b_lng) > 150 then raise exception 'TOO_FAR'; end if;
end;
$$;

-- The DTO matches the existing Place interface. Statistics are derived from
-- database rows, never submitted by the browser. Confirmation threshold is
-- derived, so account deletion can remove a confirmation without stale stats.
create function taevago_private.place_payload(p public.places)
returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'id',p.id,'name',p.name,'type',p.type,'access',p.access,
    'location',jsonb_build_object('lat',p.lat,'lng',p.lng),
    'locationHint',p.location_hint,'pricePhp',p.price_php,'hours',p.hours,
    'status',case when p.status='pending' and c.n>=2 then 'live' else p.status end,
    'source',p.source,'features',f.stats,'ratingAvg',r.avg,'ratingCount',r.n,
    'createdBy',coalesce(p.created_by::text,''),'confirmedBy',c.ids,
    'lastConfirmedAt',greatest(c.latest,r.latest),'createdAt',p.created_at)
  from lateral (select count(*) n, coalesce(avg(stars),0) avg, max(created_at) latest from public.reviews where place_id=p.id) r,
       lateral (select count(*) n, coalesce(jsonb_agg(user_id order by user_id),'[]'::jsonb) ids, max(created_at) latest from public.confirmations where place_id=p.id) c,
       lateral (select coalesce(jsonb_object_agg(feature,jsonb_build_object('yes',yes,'total',total)),'{}'::jsonb) stats
         from (select feature,count(*) filter(where vote) yes,count(*) total from public.feature_votes where place_id=p.id group by feature) v) f
$$;

create function public.taevago_nearby(origin_lat double precision, origin_lng double precision, radius_m double precision)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare result jsonb;
begin
  perform taevago_private.require_user();
  perform taevago_private.check_coordinates(origin_lat,origin_lng);
  if radius_m is null or not (radius_m > 0 and radius_m <= 3000) then raise exception 'Invalid radius'; end if;
  select coalesce(jsonb_agg(taevago_private.place_payload(p) order by p.id),'[]'::jsonb) into result
    from public.places p where p.status in ('pending','live')
      and p.lat between origin_lat-radius_m/110000 and origin_lat+radius_m/110000
      and taevago_private.distance_m(origin_lat,origin_lng,p.lat,p.lng) <= radius_m;
  return result;
end;
$$;

create function public.taevago_place(place_uuid uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare result jsonb;
begin
  perform taevago_private.require_user();
  select taevago_private.place_payload(p) into result from public.places p where id=place_uuid and status<>'hidden';
  if result is null then raise exception 'NOT_FOUND'; end if;
  return result;
end;
$$;

create function taevago_private.review_payload(r public.reviews, viewer uuid)
returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('id',r.id,'placeId',r.place_id,'userId',r.user_id,
    'userName',case when r.user_id=viewer then 'You' else 'Community member' end,
    'stars',r.stars,'comment',r.comment,'featureVotes',r.feature_votes,'createdAt',r.created_at)
$$;

create function public.taevago_reviews(place_uuid uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare u uuid := taevago_private.require_user();
begin
  if not exists(select 1 from public.places where id=place_uuid and status<>'hidden') then raise exception 'NOT_FOUND'; end if;
  return (select coalesce(jsonb_agg(taevago_private.review_payload(r,u) order by r.created_at desc,r.id),'[]'::jsonb)
    from public.reviews r where place_id=place_uuid);
end;
$$;

create function public.taevago_me()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare u uuid := taevago_private.require_user(); p integer; r integer; c integer; n text;
begin
  select display_name into strict n from public.profiles where id=u;
  select count(*) into p from public.places where created_by=u and status<>'hidden';
  select count(*) into r from public.reviews join public.places on places.id=reviews.place_id where reviews.user_id=u and places.status<>'hidden';
  select count(*) into c from public.confirmations join public.places on places.id=confirmations.place_id where confirmations.user_id=u and places.status<>'hidden';
  -- Provisional contribution counters only; D3 defines approved trust/points.
  return jsonb_build_object('id',u,'displayName',n,'points',p*20+r*10+c*3,
      'contributions',jsonb_build_object('places',p,'reviews',r,'confirmations',c),'trustLevel','newcomer');
end;
$$;

-- D1 write endpoints are implemented but NOT granted to client roles until
-- D2/D3 finish policy and concurrency review. The owner can test in SQL.
create function public.taevago_create_place(input jsonb, user_lat double precision, user_lng double precision)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := taevago_private.require_user(); p public.places;
  lat double precision := (input->'location'->>'lat')::double precision;
  lng double precision := (input->'location'->>'lng')::double precision;
begin
  perform taevago_private.check_near(user_lat,user_lng,lat,lng);
  perform pg_advisory_xact_lock(hashtextextended(u::text,0));
  if (select count(*) from public.places where created_by=u and created_at>now()-interval '1 day')>=5 then raise exception 'RATE_LIMIT'; end if;
  if not coalesce((input->>'notDuplicate')::boolean,false) and exists
    (select 1 from public.places q where q.status<>'hidden' and taevago_private.distance_m(lat,lng,q.lat,q.lng)<=50)
    then raise exception 'DUPLICATE'; end if;
  insert into public.places(name,type,access,lat,lng,location_hint,price_php,created_by)
    values(btrim(input->>'name'),input->>'type',input->>'access',lat,lng,nullif(btrim(input->>'locationHint'),''),
      case when input->>'access'='paid' then (input->>'pricePhp')::numeric end,u)
    returning * into p;
  insert into public.feature_votes(place_id,user_id,feature,vote)
    select distinct p.id,u,value,true from jsonb_array_elements_text(coalesce(input->'features','[]'::jsonb));
  return taevago_private.place_payload(p);
end;
$$;

create function public.taevago_confirm(place_uuid uuid, user_lat double precision,user_lng double precision)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := taevago_private.require_user(); p public.places;
begin
  select * into p from public.places where id=place_uuid and status in ('pending','live') for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  perform taevago_private.check_near(user_lat,user_lng,p.lat,p.lng);
  if p.created_by=u then raise exception 'OWN_PLACE'; end if;
  insert into public.confirmations(place_id,user_id) values(p.id,u) on conflict do nothing;
  if not found then raise exception 'ALREADY_CONFIRMED'; end if;
  return taevago_private.place_payload(p);
end;
$$;

create function public.taevago_create_review(input jsonb, user_lat double precision,user_lng double precision)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := taevago_private.require_user(); p public.places; r public.reviews;
  votes jsonb := coalesce(input->'featureVotes','{}'::jsonb);
begin
  select * into p from public.places where id=(input->>'placeId')::uuid and status in ('pending','live') for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  perform taevago_private.check_near(user_lat,user_lng,p.lat,p.lng);
  if exists(select 1 from public.reviews where place_id=p.id and user_id=u and created_at>now()-interval '30 days') then raise exception 'ALREADY_REVIEWED'; end if;
  if jsonb_typeof(votes)<>'object' or exists(select 1 from jsonb_each(votes) where jsonb_typeof(value)<>'boolean') then raise exception 'Invalid feature votes'; end if;
  insert into public.reviews(place_id,user_id,stars,comment,feature_votes)
    values(p.id,u,(input->>'stars')::integer,nullif(btrim(input->>'comment'),''),votes) returning * into r;
  insert into public.feature_votes(place_id,user_id,feature,vote)
    select p.id,u,key,(value::text)::boolean from jsonb_each(votes)
    on conflict(place_id,user_id,feature) do update set vote=excluded.vote;
  if p.created_by is distinct from u then
    insert into public.confirmations(place_id,user_id) values(p.id,u) on conflict do nothing;
  end if;
  return taevago_private.review_payload(r,u);
end;
$$;

create function public.taevago_create_report(input jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := taevago_private.require_user(); target uuid := (input->>'targetId')::uuid; r public.reports;
begin
  if input->>'targetType'='place' and exists(select 1 from public.places where id=target and status<>'hidden') then
    insert into public.reports(place_id,reason,note,reporter_id) values(target,input->>'reason',nullif(btrim(input->>'note'),''),u) returning * into r;
  elsif input->>'targetType'='review' and exists(select 1 from public.reviews v join public.places p on p.id=v.place_id where v.id=target and p.status<>'hidden') then
    insert into public.reports(review_id,reason,note,reporter_id) values(target,input->>'reason',nullif(btrim(input->>'note'),''),u) returning * into r;
  else raise exception 'NOT_FOUND'; end if;
  return jsonb_build_object('id',r.id,'targetType',input->>'targetType','targetId',target,'reason',r.reason,'note',r.note,'reporterId',u,'createdAt',r.created_at);
end;
$$;

revoke all on all functions in schema taevago_private from public, anon, authenticated;
revoke all on function public.taevago_nearby(double precision,double precision,double precision), public.taevago_place(uuid),
  public.taevago_reviews(uuid), public.taevago_me(), public.taevago_create_place(jsonb,double precision,double precision),
  public.taevago_confirm(uuid,double precision,double precision), public.taevago_create_review(jsonb,double precision,double precision),
  public.taevago_create_report(jsonb) from public, anon, authenticated;
grant execute on function public.taevago_nearby(double precision,double precision,double precision), public.taevago_place(uuid),
  public.taevago_reviews(uuid), public.taevago_me() to authenticated;
-- Deliberately no execute grant on contribution endpoints yet.
commit;
