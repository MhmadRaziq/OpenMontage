import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { GenerationError } from "../../src/lib/generation-contract.ts";
import type { PilotLesson } from "../../src/data/textbook-pilot.ts";
import { atomicReviewWrite, lessonApproval, pageApproved, sourceHash, type AuditedPage } from "./text-review.ts";

export const pilotReviewVersion = "grade8-science-review-v1";
export const pilotReconstructionVersion = "pdf-font-reconstruction-v1";
export const pilotFontMapVersion = "scheherazade-pilot-context-v1";
type Identity = { assignmentId: string; bookEditionId: string; fileSha256: string };
type Approval = ReturnType<typeof lessonApproval>;

export function buildReviewedLesson(lesson: PilotLesson, pages: readonly AuditedPage[], approval: Approval, identity: Identity) {
  const span = pages.slice(lesson.startPdfPage - 1, lesson.endPdfPage);
  if (approval?.status !== "HUMAN_REVIEWED" || span.length !== lesson.endPdfPage - lesson.startPdfPage + 1 ||
      !span.every((page) => pageApproved(page) && page.sourceLayer === "reconstructedText" &&
        page.reviewVersion === pilotReviewVersion && page.reconstructionVersion === pilotReconstructionVersion &&
        page.fontMapVersion === pilotFontMapVersion && page.reconstructionHash)) throw new GenerationError("source_unreviewed");
  const contents = span.map((p) => ({ page: p.pdfPage, text: p.reviewedText!, reviewedTextHash: p.reviewedTextHash!,
    reconstructionHash: p.reconstructionHash!, visualDependency: p.visualDependency ?? false, visualDependencyLevel: p.visualDependencyLevel,
    pageSourcePdfHash: p.sourcePdfHash, approvalHash: p.approvalHash, tables: p.structuredTables ?? [] }));
  const sourceTextHash = sourceHash(JSON.stringify(contents.map(({ page, text }) => [page, text])));
  if (sourceTextHash !== approval.sourceTextHash) throw new GenerationError("source_unreviewed");
  const { assignmentId, bookEditionId, fileSha256 } = identity;
  return { assignmentId, bookEditionId, fileSha256, lessonId: lesson.id, unitId: lesson.unitId, titleAr: lesson.titleAr,
    pdfPages: contents.map((page) => page.page), pages: contents, text: contents.map((page) => page.text).join("\n\n"),
    status: "HUMAN_REVIEWED" as const, reviewVersion: pilotReviewVersion, reviewRevision: approval.reviewVersion, boundaryHash: approval.boundaryHash,
    reconstructionVersion: pilotReconstructionVersion, fontMapVersion: pilotFontMapVersion, sourceTextHash };
}

export type ReviewedLesson = ReturnType<typeof buildReviewedLesson>;

export function writeReviewedLessons(root: string, lessons: readonly PilotLesson[], pages: readonly AuditedPage[],
  approvals: Record<string, Approval>, identity: Identity) {
  for (const lesson of lessons) {
    if (approvals[lesson.id].status !== "HUMAN_REVIEWED") continue;
    let result: ReviewedLesson;
    try {
      result = buildReviewedLesson(lesson, pages, approvals[lesson.id], identity);
    } catch (error) {
      if (error instanceof GenerationError && error.code === "source_unreviewed") continue;
      throw error;
    }
    mkdirSync(join(root, "lesson-source"), { recursive: true });
    atomicReviewWrite(join(root, "lesson-source", lesson.id + ".json"), JSON.stringify(result, null, 2) + "\n");
  }
}

export function verifiedPilotSources(root: string, identity: Identity, lessons: readonly PilotLesson[],
  pages: readonly AuditedPage[], approvals: Record<string, Approval>,
  expected: readonly { id: string; startPdfPage: number; endPdfPage: number }[]) {
  const scopePages = new Set(expected.flatMap((lesson) => Array.from(
    { length: lesson.endPdfPage - lesson.startPdfPage + 1 }, (_, offset) => lesson.startPdfPage + offset)));
  if (expected.length !== 13 || lessons.length !== expected.length || scopePages.size !== 78) throw new GenerationError("source_unreviewed");
  return lessons.map((lesson, index) => {
    const canonical = expected[index];
    if (lesson.id !== canonical.id || lesson.startPdfPage !== canonical.startPdfPage ||
      lesson.endPdfPage !== canonical.endPdfPage) throw new GenerationError("source_unreviewed");
    const allowed = buildReviewedLesson(lesson, pages, approvals[lesson.id], identity);
    const file = join(root, "lesson-source", lesson.id + ".json");
    if (!existsSync(file)) throw new GenerationError("source_unreviewed");
    const saved = JSON.parse(readFileSync(file, "utf8")) as ReviewedLesson;
    if (JSON.stringify(allowed) !== JSON.stringify(saved)) throw new GenerationError("source_unreviewed");
    return saved;
  });
}

export function pilotStamp(identity: Identity, sources: readonly ReviewedLesson[], activatedAt = new Date().toISOString()) {
  const { assignmentId, bookEditionId, fileSha256 } = identity;
  return { assignmentId, bookEditionId, fileSha256, status: "ACTIVE" as const, activatedAt,
    lessonCount: sources.length, reviewedPages: new Set(sources.flatMap((lesson) => lesson.pdfPages)).size, reviewVersion: pilotReviewVersion, reconstructionVersion: pilotReconstructionVersion,
    lessons: sources.map(({ lessonId, sourceTextHash, reviewRevision, boundaryHash, pdfPages, pages }) =>
      ({ lessonId, sourceTextHash, reviewRevision, boundaryHash, pdfPages, pageApprovalHashes: pages.map((page) => page.approvalHash ?? null) })) };
}
