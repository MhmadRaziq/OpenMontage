import { DatabaseSync } from "node:sqlite";
import { GenerationError } from "../../src/lib/generation-contract.ts";
import { validatePack, packVersion, type LessonGroundingPack } from "./grounding-pack.ts";
import { textbookRepository } from "./textbook.ts";
import type { Grounding } from "./visual-pilot.ts";
export function cachedLessonPackKeys(scope: Pick<Grounding, "lessons"> & { provenance: Pick<Grounding["provenance"], "assignmentId" | "bookEditionId" | "pdfSha256"> }, path: string, repository: { getLessonReviewReadiness: (id: string) => { lessonGroundingReady: boolean } } = textbookRepository()) {
  const db = new DatabaseSync(path, { readOnly: true });
  try {
    const result: Record<string, string> = {};
    for (const lesson of scope.lessons) {
      if (!repository.getLessonReviewReadiness(lesson.id).lessonGroundingReady) throw new GenerationError("source_unreviewed");
      const rows = db.prepare("SELECT cache_key,payload FROM lesson_grounding_cache WHERE status='VALID' AND payload IS NOT NULL ORDER BY created_at DESC").all();
      for (const row of rows) {
        try {
          const p = JSON.parse(String(row.payload)) as LessonGroundingPack;
          if (p.key !== row.cache_key || p.lessonId !== lesson.id || p.assignmentId !== scope.provenance.assignmentId ||
              p.bookEditionId !== scope.provenance.bookEditionId || p.pdfSha256 !== scope.provenance.pdfSha256 ||
              p.schemaVersion !== packVersion.schema || p.promptVersion !== packVersion.prompt ||
              p.provider !== "openai" || p.model !== "gpt-6.1-terra" ||
              JSON.stringify(p.physicalPages) !== JSON.stringify(lesson.pages)) continue;
          validatePack(p, lesson.pages); result[lesson.id] = p.key; break;
        } catch { /* Invalid cache entries cannot trigger new grounding. */ }
      }
      if (!result[lesson.id]) throw new GenerationError("cached_grounding_pack_missing");
    }
    return result;
  } finally { db.close(); }
}

/** Cached generation needs fresh reviews and a validated pack, not disposable OCR/image inputs. */
export function cachedLessonReady(lessonId: string, path: string, repository = textbookRepository()) {
  try {
    if (!repository.getLessonReviewReadiness(lessonId).lessonGroundingReady) return false;
    const lesson = repository.getLessonSource(lessonId);
    const { assignmentId, bookEditionId, fileSha256 } = repository.source;
    cachedLessonPackKeys({ provenance: { assignmentId, bookEditionId, pdfSha256: fileSha256 },
      lessons: [{ id: lessonId, title: lesson.titleAr, pages: lesson.pages.map(page => page.page) }] }, path, repository);
    return true;
  } catch { return false; }
}
