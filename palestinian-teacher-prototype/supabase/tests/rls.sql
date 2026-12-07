-- Run as the database owner on a migrated development database.
begin;
insert into auth.users (id, email, raw_user_meta_data) values
  ('a1000000-0000-4000-8000-000000000001', 'a@example.test', '{"full_name":"Teacher A","avatar_url":"https://example.test/a.png"}'),
  ('b1000000-0000-4000-8000-000000000002', 'b@example.test', '{"name":"Teacher B"}');

set local role authenticated;
select set_config('request.jwt.claim.sub', 'b1000000-0000-4000-8000-000000000002', true);
select public.save_teacher_profile('school_admin', 'B school', 3, false, null, '[{"grade_id":"g8","subject_id":"science"}]');

select set_config('request.jwt.claim.sub', 'a1000000-0000-4000-8000-000000000001', true);
do $$
declare
  b uuid := 'b1000000-0000-4000-8000-000000000002';
  a uuid := auth.uid();
  affected integer;
begin
  if exists(select 1 from public.profiles where id = b) then raise exception 'Read another profile'; end if;
  if exists(select 1 from public.teaching_assignments where user_id = b) then raise exception 'Read another assignment'; end if;
  if not exists (select 1 from public.profiles where id = a and display_name = 'Teacher A' and email = 'a@example.test' and avatar_url is not null) then
    raise exception 'Profile initialization failed';
  end if;
  update public.profiles set school_name = 'Invalid' where id = b;
  get diagnostics affected = row_count;
  if affected <> 0 then raise exception 'Updated another profile'; end if;
  update public.teaching_assignments set subject_id = 'invalid' where user_id = b;
  get diagnostics affected = row_count;
  if affected <> 0 then raise exception 'Updated another assignment'; end if;
  delete from public.teaching_assignments where user_id = b;
  get diagnostics affected = row_count;
  if affected <> 0 then raise exception 'Deleted another assignment'; end if;
  begin
    insert into public.teaching_assignments (user_id, grade_id, subject_id) values (b, 'g7', 'math');
    raise exception 'Inserted assignment for another account';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.profiles set email = 'invalid@example.test' where id = a;
    raise exception 'Changed provider email from browser role';
  exception when insufficient_privilege then null;
  end;
  perform public.save_teacher_profile('school_teacher', 'A school', 4, true, 'worksheet', '[{"grade_id":"g7","subject_id":"math"}]');
  begin
    perform public.save_teacher_profile('other', 'invalid', 4, true, 'books', '[{"grade_id":"g7"}]');
    raise exception 'Accepted invalid assignment';
  exception when not_null_violation then null;
  end;
  if not exists(select 1 from public.profiles where id = a and onboarding_completed and first_resource = 'worksheet' and school_name = 'A school') then
    raise exception 'Own profile write or transaction rollback failed';
  end if;
  if not exists(select 1 from public.teaching_assignments where user_id = a and subject_id = 'math') then
    raise exception 'Own assignment write failed';
  end if;
  begin
    update public.teaching_assignments set user_id = b where user_id = a;
    raise exception 'Transferred own assignment to another account';
  exception when insufficient_privilege then null;
  end;
  update public.teaching_assignments set subject_id = 'science' where user_id = a;
  get diagnostics affected = row_count;
  if affected <> 1 then raise exception 'Own assignment update failed'; end if;
  delete from public.teaching_assignments where user_id = a;
  get diagnostics affected = row_count;
  if affected <> 1 then raise exception 'Own assignment delete failed'; end if;
  raise notice 'PASS: two-account row isolation, email protection, own writes, rollback and identity sync';
end;
$$;
reset role;
set local role anon;
do $$
begin
  begin
    perform 1 from public.profiles;
    raise exception 'Anonymous profile read succeeded';
  exception when insufficient_privilege then null;
  end;
  begin
    perform 1 from public.teaching_assignments;
    raise exception 'Anonymous assignment read succeeded';
  exception when insufficient_privilege then null;
  end;
end;
$$;
rollback;
