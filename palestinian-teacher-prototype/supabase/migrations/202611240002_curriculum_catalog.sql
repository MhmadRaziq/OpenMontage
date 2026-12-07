create schema if not exists curriculum;
revoke all on schema curriculum from public, anon, authenticated;

create table curriculum.academic_years (
  id text primary key, label text unique not null, starts_year integer not null,
  ends_year integer not null check (ends_year = starts_year + 1),
  is_current boolean not null default false, created_at timestamptz not null default now()
);
create unique index curriculum_current_year on curriculum.academic_years (is_current) where is_current;
create table curriculum.grades (
  id text primary key, number integer unique not null check (number between 1 and 12), label_ar text not null
);
create table curriculum.tracks (id text primary key, label_ar text not null);
create table curriculum.subjects (id text primary key, label_ar text not null, official_label_ar text);
create table curriculum.semesters (
  id text primary key, number integer unique not null check (number in (1, 2)), label_ar text not null
);
create table curriculum.crawl_runs (
  id text primary key, source text not null, started_at timestamptz not null, finished_at timestamptz,
  status text not null check (status in ('running', 'finished', 'partial')),
  pages_visited integer not null default 0, books_discovered integer not null default 0,
  books_downloaded integer not null default 0, errors jsonb not null default '[]'
);
create table curriculum.offerings (
  id text primary key, grade_id text not null references curriculum.grades,
  track_id text references curriculum.tracks, semester_id text references curriculum.semesters,
  subject_id text not null references curriculum.subjects,
  status text not null check (status in ('complete_official','official_partial','index_only','missing','broken_link','conflict','manual_review')),
  source_confidence text not null check (source_confidence in ('official','index','unresolved'))
);
create unique index curriculum_unique_offering on curriculum.offerings
  (grade_id, coalesce(track_id, ''), semester_id, subject_id);
create table curriculum.book_editions (
  id text primary key, grade_id text not null references curriculum.grades,
  track_id text references curriculum.tracks, subject_id text not null references curriculum.subjects,
  title_ar text not null, title_en text, edition_label text, academic_year_id text references curriculum.academic_years,
  publisher text, source_organization text, canonical_source_url text,
  rights_status text not null default 'unverified_for_commercial_ai_use'
    check (rights_status in ('unverified_for_commercial_ai_use','approved_for_commercial_ai_use','restricted')),
  status text not null check (status in ('discovered','downloaded','validated','parsed','reviewed','missing','broken','manual_review')),
  semester_scope text not null check (semester_scope in ('1','2','both','unknown')),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table curriculum.grade_track_sources (
  grade_id text references curriculum.grades, track_id text references curriculum.tracks,
  source_url text not null, source_label_ar text not null, textbook_listing boolean not null,
  primary key (grade_id, track_id, source_url)
);
create table curriculum.book_tracks (
  book_edition_id text references curriculum.book_editions on delete cascade,
  track_id text references curriculum.tracks,
  primary key (book_edition_id, track_id)
);
create table curriculum.book_semesters (
  book_edition_id text references curriculum.book_editions on delete cascade,
  semester_id text references curriculum.semesters,
  primary key (book_edition_id, semester_id)
);
create table curriculum.offering_books (
  offering_id text references curriculum.offerings on delete cascade,
  book_edition_id text references curriculum.book_editions on delete cascade,
  primary key (offering_id, book_edition_id)
);
create table curriculum.book_files (
  checksum_sha256 text primary key check (checksum_sha256 ~ '^[a-f0-9]{64}$'),
  storage_path text not null unique, size_bytes bigint not null check (size_bytes > 0),
  page_count int not null check (page_count > 0), original_filename text, content_type text,
  pages_storage_path text, text_status text check (text_status in ('pending','parsed','needs_ocr','failed')),
  needs_ocr boolean not null default false, created_at timestamptz not null default now()
);
create table curriculum.book_edition_files (
  book_edition_id text references curriculum.book_editions on delete cascade,
  checksum_sha256 text references curriculum.book_files,
  primary key (book_edition_id, checksum_sha256)
);
create table curriculum.book_observations (
  id text primary key, book_edition_id text not null references curriculum.book_editions,
  grade_id text not null references curriculum.grades, track_id text references curriculum.tracks,
  subject_id text not null references curriculum.subjects,
  source_type text not null, observed_title text not null, observed_subject text not null, observed_track text,
  observed_semester text not null check (observed_semester in ('1','2','both','unknown')),
  source_url text not null, discovered_from text not null
);
create table curriculum.source_urls (
  id text primary key, book_edition_id text not null references curriculum.book_editions on delete cascade,
  source_type text not null check (source_type in ('official_moe','official_eschool','ibnsina_index','nerd_index','fallback_candidate')),
  source_url text not null, discovered_from text not null, final_url text,
  is_official boolean not null, is_canonical boolean not null,
  http_status integer, content_type text, first_seen_at timestamptz not null, last_verified_at timestamptz
);
create table curriculum.units (
  id text primary key, book_edition_id text not null references curriculum.book_editions on delete cascade,
  title_ar text not null, order_index integer not null check (order_index > 0), page_start integer, page_end integer,
  source_url text, printed_page_start integer, printed_page_end integer,
  extraction_status text not null, review_status text not null check (review_status in ('unreviewed','auto_extracted','human_reviewed','rejected')),
  unique (book_edition_id, order_index), unique (id, book_edition_id),
  check (page_start > 0 and page_end >= page_start)
);
create table curriculum.lessons (
  id text primary key, unit_id text not null, book_edition_id text not null,
  title_ar text not null, order_index integer not null check (order_index > 0), page_start integer, page_end integer,
  source_url text, printed_page_start integer, printed_page_end integer,
  extraction_status text not null, review_status text not null check (review_status in ('unreviewed','auto_extracted','human_reviewed','rejected')),
  foreign key (unit_id, book_edition_id) references curriculum.units (id, book_edition_id) on delete cascade,
  unique (unit_id, order_index), unique (id, book_edition_id),
  check (page_start > 0 and page_end >= page_start)
);
create table curriculum.unassigned_outline_entries (
  id text primary key, book_edition_id text not null references curriculum.book_editions on delete cascade,
  title_ar text not null, order_index integer not null check (order_index > 0),
  source_url text, printed_page_start integer, printed_page_end integer,
  unique (book_edition_id, order_index)
);
create table curriculum.lesson_sources (
  id text primary key, lesson_id text not null, book_edition_id text not null,
  page_start integer not null check (page_start > 0), page_end integer not null check (page_end >= page_start),
  text_storage_path text not null, source_type text not null,
  checksum_sha256 text not null check (checksum_sha256 ~ '^[a-f0-9]{64}$'),
  review_status text not null check (review_status in ('unreviewed','auto_extracted','human_reviewed','rejected')),
  foreign key (lesson_id, book_edition_id) references curriculum.lessons (id, book_edition_id) on delete cascade
);
create table curriculum.ingestion_events (
  id text primary key, crawl_run_id text references curriculum.crawl_runs, book_edition_id text references curriculum.book_editions,
  stage text not null, status text not null, recorded_at timestamptz not null, details jsonb not null default '{}'
);
revoke all on all tables in schema curriculum from public, anon, authenticated;
