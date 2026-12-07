alter table curriculum.book_editions
  add column resource_type text not null default 'student_textbook'
    check (resource_type in ('student_textbook','pupil_book','workbook','reading_book','teacher_guide','activity_book','supplement')),
  add column metadata_source text not null default 'third_party_index'
    check (metadata_source in ('official_listing','third_party_index'));
alter table curriculum.book_observations
  add column resource_type text not null default 'student_textbook'
    check (resource_type in ('student_textbook','pupil_book','workbook','reading_book','teacher_guide','activity_book','supplement')),
  add column metadata_source text not null default 'third_party_index'
    check (metadata_source in ('official_listing','third_party_index'));
alter table curriculum.offerings
  add column recovery_status text
    check (recovery_status in ('official_verified','official_metadata_only','official_unavailable','third_party_index_only','probable_duplicate','manual_review','unresolved')),
  add column recovery_confidence text check (recovery_confidence in ('HIGH','MEDIUM','LOW','NONE')),
  add column preferred_canonical_url text;
