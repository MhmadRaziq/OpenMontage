create type curriculum.applicability_status as enum (
  'CURRENT_CONFIRMED', 'CURRENT_PROBABLE', 'CURRENT_UNCONFIRMED', 'HISTORICAL_CONFIRMED', 'LEGACY', 'UNKNOWN'
);

alter table curriculum.map_branches add unique (id, grade_id);

create table curriculum.specializations (
  id text primary key,
  label_ar text not null,
  unplaced_evidence jsonb
);

create table curriculum.specialization_scopes (
  id text primary key,
  specialization_id text not null references curriculum.specializations(id),
  branch_id text not null references curriculum.map_branches(id),
  current_status curriculum.applicability_status not null,
  confidence text not null check (confidence in ('HIGH','MEDIUM','LOW')),
  valid_from date,
  valid_to date,
  evidence jsonb not null check (jsonb_typeof(evidence) = 'array' and jsonb_array_length(evidence) > 0),
  unique (specialization_id, branch_id),
  unique (id, branch_id),
  check (valid_to >= valid_from)
);

create table curriculum.specialization_aliases (
  specialization_id text not null references curriculum.specializations(id),
  alias_ar text not null,
  relation text not null check (relation in ('OFFICIAL_LABEL','HISTORICAL_LABEL','DATABASE_LABEL','REGIONAL_RESOURCE_LABEL')),
  source_url text not null,
  primary key (specialization_id, alias_ar, relation)
);

create table curriculum.assignments (
  academic_year text not null,
  id text not null,
  grade_id text not null references curriculum.grades(id),
  branch_id text,
  specialization_scope_id text,
  semester_scope text not null check (semester_scope in ('semester_1','semester_2','annual','unknown')),
  subject_id text not null references curriculum.map_courses(id),
  official_subject_ar text not null,
  resource_type text not null,
  book_edition_id text references curriculum.book_editions(id),
  relationship_type text not null check (relationship_type in ('COMMON_BRANCH_SUBJECT','SPECIALIZATION_SUBJECT','SHARED_VOCATIONAL_SUBJECT')),
  file_verified boolean not null,
  assignment_verified boolean not null,
  current_applicability curriculum.applicability_status not null,
  access_status text not null check (access_status in ('VERIFIED','UNVERIFIED','BROKEN_OFFICIAL_NO_REPLACEMENT')),
  confidence text not null check (confidence in ('HIGH','MEDIUM','LOW','NONE')),
  valid_from date,
  valid_to date,
  evidence jsonb not null check (jsonb_typeof(evidence) = 'array' and jsonb_array_length(evidence) > 0),
  notes text not null,
  primary key (academic_year, id),
  foreign key (branch_id, grade_id) references curriculum.map_branches(id, grade_id),
  foreign key (specialization_scope_id, branch_id) references curriculum.specialization_scopes(id, branch_id),
  check (specialization_scope_id is null or branch_id is not null),
  check ((specialization_scope_id is not null) = (relationship_type = 'SPECIALIZATION_SUBJECT')),
  check (not file_verified or (book_edition_id is not null and access_status = 'VERIFIED')),
  check (valid_to >= valid_from)
);

create view curriculum.assignment_visibility as
  select a.*, coalesce(
    a.file_verified and a.assignment_verified and a.current_applicability = 'CURRENT_CONFIRMED'
    and a.semester_scope <> 'unknown' and a.confidence = 'HIGH' and b.current_status = 'CURRENT_CONFIRMED'
    and (a.specialization_scope_id is null or s.current_status = 'CURRENT_CONFIRMED'), false
  ) as is_teacher_selectable
  from curriculum.assignments a
  left join curriculum.map_branches b on b.id = a.branch_id
  left join curriculum.specialization_scopes s on s.id = a.specialization_scope_id;

create table curriculum.reconciliation_decisions (
  id text primary key,
  academic_year text not null,
  original_gap_id text not null,
  original_problem text not null,
  final_status text not null,
  details jsonb not null
);

alter table curriculum.specializations enable row level security;
alter table curriculum.specialization_scopes enable row level security;
alter table curriculum.specialization_aliases enable row level security;
alter table curriculum.assignments enable row level security;
alter table curriculum.reconciliation_decisions enable row level security;
revoke all on curriculum.specializations, curriculum.specialization_scopes, curriculum.specialization_aliases,
  curriculum.assignments, curriculum.assignment_visibility, curriculum.reconciliation_decisions from public, anon, authenticated;
