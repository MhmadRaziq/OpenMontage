import type { CurriculumCatalog, LessonSource } from "../../src/data/curriculum-model.ts";

const check = (value: unknown, message: string) => {
  if (!value) throw new Error(message);
};

function keys(records: { id: string }[], kind: string) {
  const ids = new Set<string>();
  for (const { id } of records) {
    check(typeof id === "string" && /^[a-z0-9-]{1,60}$/.test(id) && !ids.has(id), `Invalid or duplicate ${kind} ID: ${id}`);
    ids.add(id);
  }
  return ids;
}

function checkOrder(items: { order: number; id: string }[], parentId: string) {
  check(items.every(({ order }) => Number.isInteger(order) && order > 0) &&
    new Set(items.map(({ order }) => order)).size === items.length, `Invalid or duplicate order in ${parentId}`);
}

export function validateCurriculum(catalog: CurriculumCatalog, sources: readonly LessonSource[]) {
  const grades = keys(catalog.grades, "grade");
  const subjects = keys(catalog.subjects, "subject");
  const semesters = keys(catalog.semesters, "semester");
  const editions = keys(catalog.bookEditions, "edition");
  const units = keys(catalog.units, "unit");
  keys(catalog.lessons, "lesson");
  keys([...sources], "source");
  for (const record of [...catalog.grades, ...catalog.subjects, ...catalog.semesters]) {
    check(typeof record.labelAr === "string" && record.labelAr.trim(), `Missing label: ${record.id}`);
  }
  for (const grade of catalog.grades)
    check(Number.isInteger(grade.number) && grade.number > 0, `Invalid grade number: ${grade.id}`);
  for (const semester of catalog.semesters)
    check(semester.number === 1 || semester.number === 2, `Invalid semester number: ${semester.id}`);
  for (const edition of catalog.bookEditions) {
    check(grades.has(edition.gradeId) && subjects.has(edition.subjectId) && semesters.has(edition.semesterId), `Invalid edition scope: ${edition.id}`);
    check(["draft", "reviewed", "retired"].includes(edition.status) && typeof edition.synthetic === "boolean" &&
      edition.titleAr?.trim() && edition.editionLabel?.trim(), `Invalid edition metadata: ${edition.id}`);
    checkOrder(catalog.units.filter((unit) => unit.bookEditionId === edition.id), edition.id);
  }
  for (const unit of catalog.units) {
    check(editions.has(unit.bookEditionId) && unit.titleAr?.trim(), `Invalid unit: ${unit.id}`);
    checkOrder(catalog.lessons.filter((lesson) => lesson.unitId === unit.id), unit.id);
  }
  for (const lesson of catalog.lessons)
    check(units.has(lesson.unitId) && lesson.titleAr?.trim(), `Invalid lesson: ${lesson.id}`);
  for (const source of sources) {
    const lesson = catalog.lessons.find(({ id }) => id === source.lessonId);
    const unit = catalog.units.find(({ id }) => id === lesson?.unitId);
    const edition = catalog.bookEditions.find(({ id }) => id === source.bookEditionId);
    check(edition && unit?.bookEditionId === edition.id, `Invalid source lesson or edition: ${source.id}`);
    check((source.pageStart === undefined && source.pageEnd === undefined) ||
      (Number.isSafeInteger(source.pageStart) && Number.isSafeInteger(source.pageEnd) &&
       source.pageStart! > 0 && source.pageStart! <= source.pageEnd!), `Invalid page range: ${source.id}`);
    check(typeof source.reviewed === "boolean" && source.synthetic === edition?.synthetic &&
      ["textbook", "teacher_guide", "supplement"].includes(source.sourceType) &&
      typeof source.text === "string" && (!source.reviewed || source.text.trim()) &&
      source.provenance?.sourceTitle?.trim() && Number.isFinite(Date.parse(source.provenance.importedAt)) &&
      /^[a-f0-9]{64}$/.test(source.provenance.checksum), `Invalid source metadata or text: ${source.id}`);
  }
}
