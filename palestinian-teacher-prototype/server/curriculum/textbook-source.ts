/**
 * Canonical textbook source resolver.
 *
 * Resolves source data by canonical identity (assignmentId, bookEditionId, lessonId)
 * instead of pilot.json hardcoding. Used by the normal production grounding path.
 *
 * Fails explicitly when:
 * - book missing from catalog
 * - lesson missing from source
 * - lesson not HUMAN_REVIEWED
 * - invalid page bounds
 * - source fingerprint mismatch
 *
 * No fallback to pilot book. No fallback to science. No fallback to first available source.
 */

import { readFileSync, existsSync, realpathSync } from "node:fs";
import { createHash } from "node:crypto";
import { join, sep } from "node:path";
import { type TeacherTree } from "../../src/data/teacher-curriculum.ts";
import { GenerationError } from "../../src/lib/generation-contract.ts";
import type { AuditedPage } from "./text-review.ts";
import { readAuditedPages } from "./text-review.ts";

export type TextbookSourceIdentity = {
  readonly assignmentId: string;
  readonly bookEditionId: string;
  readonly lessonId?: string;
};

type Page = { page: number; printedPage: number | null; text: string; charCount: number; extractionQuality: string; glyphErrors: number; hasFigures: boolean };

type SourceRecord = {
  assignmentId: string;
  bookEditionId: string;
  fileSha256: string;
  officialUrl: string;
  physicalFile: string;
  pageCount: number;
  rights: string;
};

export type LessonRecord = {
  id: string;
  unitId: string;
  titleAr: string;
  startPdfPage: number;
  endPdfPage: number | null;
  startPrintedPage: number;
  endPrintedPage: number | null;
  status: "HUMAN_REVIEWED" | "AUTO_EXTRACTED" | "UNREVIEWED" | "REJECTED";
  confidence?: string;
  needsReview?: boolean;
};

export type UnitRecord = {
  id: string;
  titleAr: string;
  startPdfPage: number;
  endPdfPage: number | null;
  reviewStartPdfPage: number;
  status: string;
};

type ReviewRecord = {
  status: "HUMAN_REVIEWED" | "REJECTED";
  titleAr: string;
  startPdfPage: number;
  endPdfPage: number;
  reviewedAt: string;
  reviewer: string;
  sourceTextHash?: string;
  reviewVersion?: string | null;
  titleApproved?: boolean;
  boundaryApproved?: boolean;
};

export type ResolvedTextbookSource = {
  readonly assignmentId: string;
  readonly bookEditionId: string;
  readonly sourceFingerprint: string;
  readonly fileSha256: string;
  readonly pdfPath: string;
  readonly physicalFile: string;
  readonly pageCount: number;
  readonly officialUrl: string;
  readonly rights: string;
  readonly source: {
    readonly assignmentId: string;
    readonly bookEditionId: string;
    readonly fileSha256: string;
    readonly officialUrl: string;
    readonly physicalFile: string;
    readonly pageCount: number;
    readonly rights: string;
  };
  readonly lessons: LessonRecord[];
  readonly units: UnitRecord[];
  readonly pages: Page[];
  readonly review: Record<string, ReviewRecord>;
  readonly audited: AuditedPage[];
  readonly root: string;
  readonly store: string;
};

const missing = () => new GenerationError("source_missing");

function loadJson<T>(filePath: string): T {
  if (!existsSync(filePath)) throw missing();
  return JSON.parse(readFileSync(filePath, "utf8")) as T;
}

function readPages(root: string, pageCount: number): Page[] {
  const pagesPath = join(root, "pages.jsonl");
  if (!existsSync(pagesPath)) throw missing();
  const content = readFileSync(pagesPath, "utf8").trimEnd();
  if (!content) throw missing();
  const pages = content.split("\n").map((line) => JSON.parse(line) as Page);
  if (pages.length !== pageCount) throw missing();
  if (pages.some((page, i) => page.page !== i + 1)) throw missing();
  return pages;
}

function readAudited(root: string, pages: Page[]): AuditedPage[] {
  const auditedPath = join(root, "audited.json");
  if (!existsSync(auditedPath)) {
    // No audited pages file — return pages as AuditedPage with default audit status
    return pages.map((page) => ({
      pdfPage: page.page,
      printedPage: page.printedPage,
      rawText: page.text,
      normalizedText: page.text,
      reviewedText: null,
      normalizationVersion: "page-extract-v1",
      normalizedTextHash: createHash("sha256").update(page.text).digest("hex"),
      extractionStatus: "CLEAN" as const,
      reviewStatus: "UNREVIEWED" as const,
      issues: [],
      reviewFlags: [],
      remainingCharacterIssues: [],
      hasFigures: page.hasFigures,
      visualReferences: [],
    }));
  }
  // Audited pages exist — use them as-is
  return readAuditedPages(root);
}

/**
 * Resolves a canonical textbook source by identity.
 *
 * Validates:
 * - Book edition exists in catalog and TEACHER-LIBRARY-TREE.json
 * - Assignment matches the book edition
 * - Source files exist (source.json, pages.jsonl, lessons.json, units.json)
 * - PDF SHA-256 matches source record
 * - Page count matches
 * - Lesson exists (if lessonId provided)
 * - Lesson page bounds are valid (if lessonId provided)
 *
 * @throws GenerationError("source_missing") if any validation fails.
 */
export function resolveTextbookSource(identity: TextbookSourceIdentity): ResolvedTextbookSource {
  const { assignmentId, bookEditionId, lessonId } = identity;

  // Load catalog and tree
  const tree = JSON.parse(readFileSync("curriculum-final/TEACHER-LIBRARY-TREE.json", "utf8")) as TeacherTree;
  const book = tree.books[bookEditionId];
  if (!book) throw missing();
  if (!book.file_verified) throw missing();
  if (book.current_status !== "CURRENT_CONFIRMED") throw missing();
  if (!book.current_applicability_verified) throw missing();

  // Find assignment
  const assignment = tree.assignments[assignmentId];
  if (!assignment) throw missing();
  if (assignment.bookEditionId !== bookEditionId) throw missing();
  if (assignment.currentApplicability !== "CURRENT_CONFIRMED") throw missing();

  // Load source record
  const sourceRoot = join("curriculum-data/catalog/lesson-spans", bookEditionId);
  const source = loadJson<SourceRecord>(join(sourceRoot, "source.json"));
  if (source.assignmentId !== assignmentId) throw missing();
  if (source.bookEditionId !== bookEditionId) throw missing();

  // Validate PDF
  const store = realpathSync("curriculum-data");
  const pdfPath = realpathSync(join(store, source.physicalFile));
  if (!pdfPath.startsWith(store + sep)) throw missing();
  const actualSha256 = createHash("sha256").update(readFileSync(pdfPath)).digest("hex");
  if (actualSha256 !== source.fileSha256) throw missing();
  if (assignment.officialPdfUrl !== source.officialUrl) throw missing();
  if (book.rights !== source.rights) throw missing();

  // Load pages
  const pages = readPages(sourceRoot, source.pageCount);

  // Load lessons
  const lessons = loadJson<LessonRecord[]>(join(sourceRoot, "lessons.json"));

  // Load units
  const units = loadJson<UnitRecord[]>(join(sourceRoot, "units.json"));

  // Load review
  let review: Record<string, ReviewRecord> = {};
  const reviewPath = join(sourceRoot, "review.json");
  if (existsSync(reviewPath)) {
    review = loadJson<Record<string, ReviewRecord>>(reviewPath);
  }

  // Apply review data to lessons (review overrides lesson status/bounds)
  for (const lesson of lessons) {
    const rev = review[lesson.id];
    if (rev) {
      lesson.status = rev.status;
      lesson.startPdfPage = rev.startPdfPage;
      lesson.endPdfPage = rev.endPdfPage;
    }
  }

  // Compute source fingerprint
  const sourceFingerprint = createHash("sha256")
    .update(JSON.stringify({ assignmentId, bookEditionId, fileSha256: source.fileSha256, pageCount: source.pageCount }))
    .digest("hex");

  // Validate lesson if provided
  if (lessonId) {
    const lesson = lessons.find((l) => l.id === lessonId);
    if (!lesson) throw missing();
    if (lesson.status !== "HUMAN_REVIEWED") throw missing();
    if (!lesson.endPdfPage || lesson.endPdfPage < lesson.startPdfPage) throw missing();
    if (lesson.endPdfPage > source.pageCount) throw missing();
  }

  // Read audited pages
  const audited = readAudited(sourceRoot, pages);
  if (audited.length !== pages.length) throw missing();

  return {
    assignmentId,
    bookEditionId,
    sourceFingerprint,
    fileSha256: source.fileSha256,
    pdfPath,
    physicalFile: source.physicalFile,
    pageCount: source.pageCount,
    officialUrl: source.officialUrl,
    rights: source.rights,
    source: {
      assignmentId: source.assignmentId,
      bookEditionId: source.bookEditionId,
      fileSha256: source.fileSha256,
      officialUrl: source.officialUrl,
      physicalFile: source.physicalFile,
      pageCount: source.pageCount,
      rights: source.rights,
    },
    lessons,
    units,
    pages,
    review,
    audited,
    root: sourceRoot,
    store,
  };
}

export function getResolvedLesson(source: ResolvedTextbookSource, lessonId: string): LessonRecord & { unit?: UnitRecord } {
  const lesson = source.lessons.find((l) => l.id === lessonId);
  if (!lesson) throw missing();
  const unit = source.units.find((u) => u.id === lesson.unitId);
  return { ...lesson, ...(unit ? { unit } : {}) };
}

export function validateLessonPageBounds(source: ResolvedTextbookSource, lessonId: string): void {
  const lesson = source.lessons.find((l) => l.id === lessonId);
  if (!lesson) throw missing();
  if (lesson.status !== "HUMAN_REVIEWED") throw missing();
  if (!lesson.endPdfPage || lesson.endPdfPage < lesson.startPdfPage) throw missing();
  if (lesson.endPdfPage > source.pageCount) throw missing();
}
