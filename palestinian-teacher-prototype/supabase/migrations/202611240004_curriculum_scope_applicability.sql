alter table curriculum.book_editions
  add column is_current boolean not null default false;

create table curriculum.scope_applicability (
  grade_id text not null references curriculum.grades(id),
  branch_key text not null,
  classification text not null check (classification in (
    'current_branch', 'current_specialization', 'shared_subject_scope', 'legacy_branch', 'historical_only',
    'third_party_classification', 'duplicate_scope', 'unresolved'
  )),
  is_current boolean not null,
  official_evidence text not null,
  primary key (grade_id, branch_key)
);

create table curriculum.book_scope_assignments (
  requirement_id text not null,
  book_edition_id text not null references curriculum.book_editions(id),
  grade_id text not null references curriculum.grades(id),
  track_id text not null references curriculum.tracks(id),
  specialization_ar text,
  semester_scope text not null check (semester_scope in ('1', '2', 'both')),
  subject_label_ar text not null,
  resource_type text not null,
  official_page text not null,
  canonical_url text not null,
  production_status text not null check (production_status in ('current', 'current_unconfirmed', 'historical')),
  is_current boolean not null,
  primary key (requirement_id, book_edition_id),
  check (is_current = (production_status = 'current'))
);

alter table curriculum.scope_applicability enable row level security;
alter table curriculum.book_scope_assignments enable row level security;
revoke all on curriculum.scope_applicability, curriculum.book_scope_assignments from public, anon, authenticated;
