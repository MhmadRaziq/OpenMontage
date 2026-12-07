create table curriculum.map_branches (
  id text primary key,
  grade_id text not null references curriculum.grades(id),
  branch_key text not null,
  label_ar text not null,
  current_status text not null check (current_status in ('CURRENT_CONFIRMED','CURRENT_PROBABLE','CURRENT_UNCONFIRMED','HISTORICAL','LEGACY','UNKNOWN')),
  official_source text not null,
  unique (grade_id, branch_key)
);

create table curriculum.map_specializations (
  id text primary key,
  branch_id text not null references curriculum.map_branches(id),
  label_ar text not null,
  current_status text not null check (current_status in ('CURRENT_CONFIRMED','CURRENT_PROBABLE','CURRENT_UNCONFIRMED','HISTORICAL','LEGACY','UNKNOWN')),
  official_source text not null,
  source_date text,
  inherits_branch_common boolean not null default false,
  unique (id, branch_id),
  unique (branch_id, label_ar)
);

create table curriculum.map_courses (
  id text primary key,
  label_ar text not null
);

create table curriculum.map_resource_assignments (
  id text primary key,
  branch_id text not null references curriculum.map_branches(id),
  specialization_id text,
  course_id text not null references curriculum.map_courses(id),
  official_subject text not null,
  semester_scope text not null check (semester_scope in ('1','2','both','unknown')),
  book_edition_id text references curriculum.book_editions(id),
  official_source text not null,
  assignment_status text not null,
  foreign key (specialization_id, branch_id) references curriculum.map_specializations(id, branch_id)
);

alter table curriculum.map_branches enable row level security;
alter table curriculum.map_specializations enable row level security;
alter table curriculum.map_courses enable row level security;
alter table curriculum.map_resource_assignments enable row level security;
revoke all on curriculum.map_branches, curriculum.map_specializations, curriculum.map_courses,
  curriculum.map_resource_assignments from public, anon, authenticated;
