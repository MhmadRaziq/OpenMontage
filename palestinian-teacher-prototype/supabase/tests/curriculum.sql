do $$
begin
  if (select count(*) from curriculum.grades) <> 12 then raise exception 'Expected twelve grades'; end if;
  if (select count(*) from curriculum.semesters) <> 2 then raise exception 'Expected two semesters'; end if;
  if exists (
    select 1 from curriculum.book_editions b left join curriculum.book_semesters s on s.book_edition_id = b.id
    group by b.id, b.semester_scope
    having count(s.semester_id) <> case b.semester_scope when 'both' then 2 when 'unknown' then 0 else 1 end
  ) then raise exception 'Inconsistent semester scope'; end if;
  if exists (select 1 from curriculum.book_editions where rights_status <> 'unverified_for_commercial_ai_use')
    then raise exception 'Unexpected rights grant'; end if;
  if not exists (select 1 from curriculum.book_files) then raise exception 'Expected validated official file records'; end if;
  if exists (select 1 from curriculum.lesson_sources where review_status = 'human_reviewed')
    then raise exception 'Automatic import marked a span as reviewed'; end if;
  if has_schema_privilege('anon', 'curriculum', 'usage') or has_schema_privilege('authenticated', 'curriculum', 'usage')
    then raise exception 'Curriculum staging schema exposed to app roles'; end if;
end;
$$;
select count(*) as grades from curriculum.grades;
select count(*) as editions from curriculum.book_editions;
select count(*) as pdfs from curriculum.book_files;
select count(*) as observations from curriculum.book_observations;
select count(*) as lessons from curriculum.lessons;
select count(*) as private_lesson_spans from curriculum.lesson_sources;
