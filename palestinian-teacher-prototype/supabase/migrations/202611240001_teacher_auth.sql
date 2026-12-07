create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  email text,
  display_name text,
  avatar_url text,
  role text check (role in ('school_teacher', 'private_teacher', 'school_admin', 'other')),
  school_name text check (char_length(school_name) <= 160),
  onboarding_completed boolean not null default false,
  onboarding_step integer not null default 1 check (onboarding_step between 1 and 4),
  first_resource text check (first_resource in ('worksheet', 'exam', 'lesson_plan', 'books')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.teaching_assignments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles on delete cascade,
  grade_id text not null check (grade_id ~ '^[a-zA-Z0-9_-]{1,64}$'),
  subject_id text not null check (subject_id ~ '^[a-zA-Z0-9_-]{1,64}$'),
  unique (user_id, grade_id, subject_id)
);

alter table public.profiles enable row level security;
alter table public.teaching_assignments enable row level security;
revoke all on public.profiles, public.teaching_assignments from public, anon, authenticated;
grant select on public.profiles to authenticated;
grant update (role, school_name, onboarding_completed, onboarding_step, first_resource) on public.profiles to authenticated;
grant select, insert, update, delete on public.teaching_assignments to authenticated;

create policy profile_read on public.profiles for select to authenticated
  using (id = (select auth.uid()));
create policy profile_update on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));
create policy assignments_own on public.teaching_assignments for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create function public.sync_teacher_identity() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, email, display_name, avatar_url)
  values (new.id, new.email,
    coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name'),
    coalesce(new.raw_user_meta_data->>'avatar_url', new.raw_user_meta_data->>'picture'))
  on conflict (id) do update set email = excluded.email,
    display_name = excluded.display_name, avatar_url = excluded.avatar_url;
  return new;
end;
$$;
revoke all on function public.sync_teacher_identity() from public, anon, authenticated;
create trigger sync_teacher_identity after insert or update of email, raw_user_meta_data on auth.users
  for each row execute function public.sync_teacher_identity();

insert into public.profiles (id, email, display_name, avatar_url)
select id, email, coalesce(raw_user_meta_data->>'full_name', raw_user_meta_data->>'name'),
  coalesce(raw_user_meta_data->>'avatar_url', raw_user_meta_data->>'picture') from auth.users
on conflict (id) do nothing;

create function public.touch_teacher_profile() returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  if old.onboarding_completed then
    new.onboarding_completed := true;
    new.onboarding_step := old.onboarding_step;
    new.first_resource := old.first_resource;
  end if;
  return new;
end;
$$;
create trigger touch_teacher_profile before update on public.profiles
  for each row execute function public.touch_teacher_profile();

create function public.save_teacher_profile(
  p_role text, p_school text, p_step integer, p_completed boolean,
  p_resource text, p_assignments jsonb
) returns void language plpgsql security invoker set search_path = '' as $$
declare
  teacher_id uuid := auth.uid();
begin
  if teacher_id is null or p_assignments is null or jsonb_typeof(p_assignments) <> 'array'
    or jsonb_array_length(p_assignments) > 120 then
    raise exception 'Invalid teacher profile request';
  end if;

  update public.profiles set role = p_role, school_name = nullif(btrim(p_school), ''),
    onboarding_step = p_step, onboarding_completed = p_completed, first_resource = p_resource
  where id = teacher_id;
  if not found then
    raise exception 'Teacher profile unavailable';
  end if;

  delete from public.teaching_assignments a where a.user_id = teacher_id and not exists (
    select 1 from jsonb_to_recordset(p_assignments) as pair(grade_id text, subject_id text)
    where pair.grade_id = a.grade_id and pair.subject_id = a.subject_id
  );
  insert into public.teaching_assignments (user_id, grade_id, subject_id)
    select teacher_id, pair.grade_id, pair.subject_id
    from jsonb_to_recordset(p_assignments) as pair(grade_id text, subject_id text)
    on conflict (user_id, grade_id, subject_id) do nothing;
end;
$$;
revoke all on function public.save_teacher_profile(text, text, integer, boolean, text, jsonb) from public, anon, authenticated;
grant execute on function public.save_teacher_profile(text, text, integer, boolean, text, jsonb) to authenticated;
