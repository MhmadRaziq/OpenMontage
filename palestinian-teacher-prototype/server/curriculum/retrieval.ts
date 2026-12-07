import sourceData from "../../content/palestine/private-sources.json" with { type: "json" };
import { catalog } from "../../src/data/curriculum.ts";
import type { CurriculumCatalog, LessonSource } from "../../src/data/curriculum-model.ts";
import { GenerationError } from "../../src/lib/generation-contract.ts";
import type { Selection } from "../../src/types.ts";

export const lessonSources: readonly LessonSource[] = sourceData as LessonSource[];

export function getLessonSources(
  selection: Selection,
  lessonIds: readonly string[],
  options: {
    sources?: readonly LessonSource[];
    catalog?: CurriculumCatalog;
    allowDraft?: boolean;
  } = {},
) {
  const records = options.catalog ?? catalog;
  const sources = options.sources ?? lessonSources;
  const missing = () => new GenerationError("source_missing");
  if (!lessonIds.length || new Set(lessonIds).size !== lessonIds.length)
    throw missing();
  function coordinate(id: string) {
    const lesson = records.lessons.find((entry) => entry.id === id);
    const unit = records.units.find((entry) => entry.id === lesson?.unitId);
    const edition = records.bookEditions.find((entry) => entry.id === unit?.bookEditionId);
    if (!lesson || !unit || !edition || edition.status === "retired" ||
        edition.gradeId !== selection.gradeId || edition.subjectId !== selection.subjectId ||
        edition.semesterId !== selection.semesterId) throw missing();
    return { lesson, unit, edition };
  }
  const anchor = coordinate(selection.lessonId);
  if (anchor.unit.id !== selection.unitId) throw missing();
  return lessonIds.map((lessonId) => {
    const { lesson, unit, edition } = coordinate(lessonId);
    if (edition.id !== anchor.edition.id) throw missing();
    const spans = sources.filter((span) => span.lessonId === lessonId && span.bookEditionId === edition.id);
    if (!spans.length || spans.some((span) => !span.text.trim())) throw missing();
    if (!options.allowDraft && spans.some((span) => !span.reviewed))
      throw new GenerationError("source_unreviewed");
    return {
      lessonId,
      titleAr: lesson.titleAr,
      unitId: unit.id,
      unitTitleAr: unit.titleAr,
      bookEditionId: edition.id,
      sources: spans,
    };
  });
}
