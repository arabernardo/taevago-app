-- Run as database owner against a development project after migration.
-- Synthetic users and all changes are rolled back; no actual signups or emails.
begin;
insert into auth.users (id, email, raw_user_meta_data)
values ('a0000000-0000-4000-8000-000000000001', 'taevago-rls-a@example.invalid', '{"display_name":"Test A"}'),
       ('a0000000-0000-4000-8000-000000000002', 'taevago-rls-b@example.invalid', '{"display_name":"Test B"}');

do $$
begin
  if (select count(*) from public.profiles where id in
    ('a0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000002')) <> 2
    then raise exception 'Automatic creation failed'; end if;
  if (select display_name from public.profiles where id='a0000000-0000-4000-8000-000000000001') <> 'Test A'
    then raise exception 'Metadata name failed'; end if;
end $$;

set local role anon;
do $$
begin
  begin
    perform id from public.profiles;
    raise exception 'Anonymous read unexpectedly allowed';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

set local role authenticated;
select set_config('request.jwt.claim.sub','a0000000-0000-4000-8000-000000000001',true);
select set_config('request.jwt.claims','{"sub":"a0000000-0000-4000-8000-000000000001","role":"authenticated"}',true);
do $$
declare n integer;
begin
  if (select count(*) from public.profiles) <> 1 then raise exception 'A read isolation failed'; end if;
  update public.profiles set display_name='Updated A' where id=auth.uid();
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'Own update failed'; end if;
  update public.profiles set display_name='Forbidden' where id='a0000000-0000-4000-8000-000000000002';
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'Cross-account update allowed'; end if;
  begin
    update public.profiles set updated_at=now() where id=auth.uid();
    raise exception 'Timestamp update allowed';
  exception when insufficient_privilege then null; end;
  begin
    update public.profiles set id='a0000000-0000-4000-8000-000000000002' where id=auth.uid();
    raise exception 'ID update allowed';
  exception when insufficient_privilege then null; end;
  begin
    update public.profiles set display_name='   ' where id=auth.uid();
    raise exception 'Blank name allowed';
  exception when check_violation then null; end;
  begin
    insert into public.profiles(id) values (auth.uid());
    raise exception 'Client insert allowed';
  exception when insufficient_privilege then null; end;
  begin
    delete from public.profiles where id=auth.uid();
    raise exception 'Client delete allowed';
  exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claim.sub','a0000000-0000-4000-8000-000000000002',true);
select set_config('request.jwt.claims','{"sub":"a0000000-0000-4000-8000-000000000002","role":"authenticated"}',true);
do $$
begin
  if (select count(*) from public.profiles) <> 1 or
     (select display_name from public.profiles where id=auth.uid()) is distinct from 'Test B'
     then raise exception 'B read isolation failed'; end if;
end $$;
reset role;
delete from auth.users where id='a0000000-0000-4000-8000-000000000001';
do $$
begin
  if exists(select 1 from public.profiles where id='a0000000-0000-4000-8000-000000000001')
    then raise exception 'Cascade deletion failed'; end if;
end $$;
rollback;
select 'B5A.3 profile security checks passed; fixtures rolled back' as result;
