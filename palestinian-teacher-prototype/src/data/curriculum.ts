import catalogData from "../../content/palestine/catalog.json" with { type: "json" };
import sourceData from "../../content/palestine/source-index.json" with { type: "json" };
import type { CurriculumCatalog, SourceMetadata, SourceSnapshot } from "./curriculum-model.ts";
import type { Grade, Selection, Scope } from "../types.ts";

export const catalog = catalogData as CurriculumCatalog;
export const sourceIndex = sourceData as SourceMetadata[];

const byOrder = <T extends { order: number }>(a: T, b: T) => a.order - b.order;
const editionsForDisplay = catalog.bookEditions.filter((book) => book.status !== "retired");

// Project relational catalog records into the existing teacher-facing selectors.
export const curriculum: Grade[] = [...catalog.grades].sort((a, b) => a.number - b.number)
  .map((grade) => {
    const gradeBooks = editionsForDisplay.filter((book) => book.gradeId === grade.id);
    return {
      id: grade.id,
      label: grade.labelAr,
      subjects: catalog.subjects.filter((subject) => gradeBooks.some((book) => book.subjectId === subject.id))
        .map((subject) => {
          const subjectBooks = gradeBooks.filter((book) => book.subjectId === subject.id);
          return {
            id: subject.id,
            label: subject.labelAr,
            semesters: [...catalog.semesters].sort((a, b) => a.number - b.number)
              .filter((semester) => subjectBooks.some((book) => book.semesterId === semester.id))
              .map((semester) => {
                const books = subjectBooks.filter((book) => book.semesterId === semester.id);
                return {
                  id: semester.id,
                  label: semester.labelAr,
                  books,
                  units: books.flatMap((book) => catalog.units.filter((unit) => unit.bookEditionId === book.id)
                    .sort(byOrder).map((unit) => ({
                      id: unit.id,
                      label: unit.titleAr,
                      bookEditionId: book.id,
                      lessons: catalog.lessons.filter((lesson) => lesson.unitId === unit.id)
                        .sort(byOrder).map((lesson) => ({
                          id: lesson.id,
                          label: lesson.titleAr,
                          bookEdition: book.editionLabel,
                          sourceLabel: book.synthetic ? `${book.titleAr} — نسخة تجريبية` : book.titleAr,
                        })),
                    }))),
                };
              }),
          };
        }),
    };
  });

export function snapshotSources(lessonIds: string[], index: readonly SourceMetadata[] = sourceIndex): SourceSnapshot {
  const bookEditionIds = lessonIds.flatMap((id) => {
    const lesson = catalog.lessons.find((entry) => entry.id === id);
    const edition = catalog.units.find((unit) => unit.id === lesson?.unitId)?.bookEditionId;
    return edition ? [edition] : [];
  });
  return {
    lessonIds: [...lessonIds],
    bookEditionIds: [...new Set(bookEditionIds)],
    sources: lessonIds.flatMap((lessonId) => index.filter((source) => source.lessonId === lessonId)
      .map(({ id, bookEditionId, pageStart, pageEnd, sourceType, reviewed, synthetic, provenance }) => ({
        id, lessonId, bookEditionId, pageStart, pageEnd, sourceType, reviewed, synthetic,
        provenance: { ...provenance },
        provenanceLabel: provenance.sourceTitle,
      }))),
  };
}

export function lessonPageReferences(lessonId: string) {
  return sourceIndex.filter((source) => source.lessonId === lessonId).map((source) => {
    if (source.pageStart === undefined) return source.provenance.sourceTitle;
    const range = source.pageStart === source.pageEnd ? source.pageStart : `${source.pageStart}–${source.pageEnd}`;
    return `${source.synthetic ? "صفحات تجريبية" : "الصفحات"} ${range}`;
  });
}

export const initialSelection: Selection = {
  gradeId: "g7",
  subjectId: "math",
  semesterId: "s1",
  unitId: "u2",
  lessonId: "rational-0",
};
export function resolve(selection: Selection) {
  const grade = curriculum.find((g) => g.id === selection.gradeId);
  const subject = grade?.subjects.find((s) => s.id === selection.subjectId);
  const semester = subject?.semesters.find(
    (s) => s.id === selection.semesterId,
  );
  const unit = semester?.units.find((u) => u.id === selection.unitId);
  return {
    grade,
    subject,
    semester,
    unit,
    lesson: unit?.lessons.find((l) => l.id === selection.lessonId),
  };
}
export function cascade(
  current: Selection,
  field: keyof Selection,
  value: string,
): Selection {
  const candidate = { ...current, [field]: value };
  const { grade, subject, semester, unit, lesson } = resolve(candidate);
  return {
    gradeId: grade?.id ?? "",
    subjectId: subject?.id ?? "",
    semesterId: semester?.id ?? "",
    unitId: unit?.id ?? "",
    lessonId: lesson?.id ?? "",
  };
}
export function scopeSnapshot(
  selection: Selection,
  lessonIds: string[],
): Scope {
  const { grade, subject, semester } = resolve(selection);
  if (!grade || !subject || !semester) throw new Error("Incomplete curriculum");
  const units = semester.units.filter((u) =>
    u.lessons.some((l) => lessonIds.includes(l.id)),
  );
  const chosen = units.flatMap((u) =>
    u.lessons.filter((l) => lessonIds.includes(l.id)),
  );
  if (!chosen.length || chosen.length !== lessonIds.length)
    throw new Error("Invalid lesson scope");
  return {
    gradeId: grade.id,
    subjectId: subject.id,
    semesterId: semester.id,
    unitIds: units.map((u) => u.id),
    lessonIds: chosen.map((l) => l.id),
    gradeLabel: grade.label,
    subjectLabel: subject.label,
    semesterLabel: semester.label,
    unitLabels: units.map((u) => u.label),
    lessonLabels: chosen.map((l) => l.label),
    bookEdition: chosen[0].bookEdition,
    sourceLabel: chosen[0].sourceLabel,
  };
}
