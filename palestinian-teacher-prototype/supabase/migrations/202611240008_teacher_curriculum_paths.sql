alter table public.teaching_assignments
  add column branch_id text not null default '' check (branch_id ~ '^[a-zA-Z0-9_-]{0,64}$'),
  add column specialization_id text not null default '' check (specialization_id ~ '^[a-zA-Z0-9_-]{0,100}$'),
  add check (specialization_id = '' or branch_id <> ''),
  drop constraint teaching_assignments_user_id_grade_id_subject_id_key,
  add unique (user_id, grade_id, subject_id, branch_id, specialization_id);

create or replace function public.save_teacher_profile(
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
    select 1 from jsonb_to_recordset(p_assignments) as pair(grade_id text, subject_id text, branch_id text, specialization_id text)
    where pair.grade_id = a.grade_id and pair.subject_id = a.subject_id
      and coalesce(pair.branch_id, '') = a.branch_id and coalesce(pair.specialization_id, '') = a.specialization_id
  );
  insert into public.teaching_assignments (user_id, grade_id, subject_id, branch_id, specialization_id)
    select teacher_id, pair.grade_id, pair.subject_id, coalesce(pair.branch_id, ''), coalesce(pair.specialization_id, '')
    from jsonb_to_recordset(p_assignments) as pair(grade_id text, subject_id text, branch_id text, specialization_id text)
    on conflict (user_id, grade_id, subject_id, branch_id, specialization_id) do nothing;
end;
$$;
