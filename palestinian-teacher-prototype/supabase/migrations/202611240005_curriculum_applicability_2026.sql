create table curriculum.book_assignment_applicability (
  academic_year text not null,
  assignment_id text not null,
  book_edition_id text references curriculum.book_editions(id),
  grade_id text not null references curriculum.grades(id),
  branch_key text not null,
  specialization_ar text,
  semester_scope text not null check (semester_scope in ('1', '2', 'both', 'unknown')),
  subject_label_ar text not null,
  file_verified boolean not null,
  current_applicability_verified boolean not null,
  current_status text not null check (current_status in (
    'CURRENT_CONFIRMED', 'CURRENT_PROBABLE', 'HISTORICAL_CONFIRMED', 'CURRENT_UNCONFIRMED',
    'LEGACY', 'BROKEN_OFFICIAL', 'UNKNOWN'
  )),
  evidence jsonb not null,
  primary key (academic_year, assignment_id),
  check (current_status <> 'CURRENT_CONFIRMED' or
    (file_verified and current_applicability_verified and book_edition_id is not null and semester_scope <> 'unknown'))
);

alter table curriculum.book_assignment_applicability enable row level security;
revoke all on curriculum.book_assignment_applicability from public, anon, authenticated;
