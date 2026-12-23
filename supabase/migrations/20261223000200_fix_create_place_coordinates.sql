-- D1 correction: apply after 20261223000100_shared_restrooms.sql.
-- Keep original migration history, signature and write permission gate intact.
begin;

create or replace function public.taevago_create_place(input jsonb, user_lat double precision, user_lng double precision)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := taevago_private.require_user(); p public.places;
  v_place_lat double precision := (input->'location'->>'lat')::double precision;
  v_place_lng double precision := (input->'location'->>'lng')::double precision;
begin
  perform taevago_private.check_near(user_lat,user_lng,v_place_lat,v_place_lng);
  perform pg_advisory_xact_lock(hashtextextended(u::text,0));
  if (select count(*) from public.places where created_by=u and created_at>now()-interval '1 day')>=5 then raise exception 'RATE_LIMIT'; end if;
  if not coalesce((input->>'notDuplicate')::boolean,false) and exists
    (select 1 from public.places q where q.status<>'hidden' and taevago_private.distance_m(v_place_lat,v_place_lng,q.lat,q.lng)<=50)
    then raise exception 'DUPLICATE'; end if;
  insert into public.places(name,type,access,lat,lng,location_hint,price_php,created_by)
    values(btrim(input->>'name'),input->>'type',input->>'access',v_place_lat,v_place_lng,nullif(btrim(input->>'locationHint'),''),
      case when input->>'access'='paid' then (input->>'pricePhp')::numeric end,u)
    returning * into p;
  insert into public.feature_votes(place_id,user_id,feature,vote)
    select distinct p.id,u,value,true from jsonb_array_elements_text(coalesce(input->'features','[]'::jsonb));
  return taevago_private.place_payload(p);
end;
$$;

revoke all on function public.taevago_create_place(jsonb,double precision,double precision) from public, anon, authenticated;

commit;
