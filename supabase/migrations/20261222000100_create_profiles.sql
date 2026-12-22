begin;

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default 'Tae Hero'
    check (char_length(display_name) between 1 and 80
      and display_name ~ '[^[:space:]]'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;
revoke all on table public.profiles from public, anon, authenticated;
grant select on table public.profiles to authenticated;
grant update (display_name) on table public.profiles to authenticated;

create policy profiles_select_own on public.profiles
  for select to authenticated using ((select auth.uid()) = id);
create policy profiles_update_own on public.profiles
  for update to authenticated using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

create function public.taevago_profile_timestamp()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := statement_timestamp();
  return new;
end;
$$;
revoke all on function public.taevago_profile_timestamp() from public, anon, authenticated;
create trigger taevago_profile_timestamp before update on public.profiles
  for each row execute function public.taevago_profile_timestamp();

create function public.taevago_create_profile()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  candidate text;
begin
  -- Metadata is untrusted; never derive authorization or points from it.
  candidate := left(btrim(coalesce(
    nullif(btrim(new.raw_user_meta_data ->> 'display_name'), ''),
    nullif(btrim(new.raw_user_meta_data ->> 'full_name'), ''),
    nullif(btrim(new.raw_user_meta_data ->> 'name'), ''),
    'Tae Hero'
  )), 80);
  if candidate !~ '[^[:space:]]' then candidate := 'Tae Hero'; end if;
  insert into public.profiles (id, display_name) values (new.id, candidate)
    on conflict (id) do nothing;
  return new;
end;
$$;
revoke all on function public.taevago_create_profile() from public, anon, authenticated;
create trigger taevago_create_profile after insert on auth.users
  for each row execute function public.taevago_create_profile();

-- Existing test accounts receive a minimal profile without copying email addresses.
insert into public.profiles (id) select id from auth.users on conflict (id) do nothing;

commit;
