import { existsSync, readFileSync, realpathSync, writeFileSync, renameSync } from "node:fs";
import { createHash } from "node:crypto";
import { join, sep } from "node:path";
import { cleanArabic, makeCurriculumRepository, type TeacherTree } from "../../src/data/teacher-curriculum.ts";
import { withPilotIndex, type GroundingReview, type PilotIndex, type PilotLesson, type PilotUnit, type TextbookGenerationRequest } from "../../src/data/textbook-pilot.ts";
import { GenerationError } from "../../src/lib/generation-contract.ts";
import { generateArtifact } from "../../src/lib/generation.ts";
import { validateRequest } from "../service.ts";
import { pilotFontMapVersion, pilotReconstructionVersion, pilotReviewVersion,
  pilotStamp, verifiedPilotSources, writeReviewedLessons, type ReviewedLesson } from "./activation.ts";
import { projectProposals, readPage73Candidate, readReviewReconstruction } from "./reconstruction-dev.ts";
import { resolveRegisteredGroundingSource } from "./lesson-grounding-source.ts";
import { buildReviewedLesson } from "./activation.ts";
import { approvalIsCurrent, applyPageDecision, atomicReviewWrite, effectivePageText, lessonApproval, pageApproved,
  readAuditedPages, readRepairProposals, saveReviewSummaries, sourceHash, textProvenance, type ProposalDecision, type VisualDependency } from "./text-review.ts";
import { resolveTextbookSource, type TextbookSourceIdentity } from "./textbook-source.ts";

type Page = { page: number; printedPage: number | null; text: string; charCount: number; extractionQuality: string; glyphErrors: number; hasFigures: boolean };
type Source = { assignmentId: string; bookEditionId: string; fileSha256: string; officialUrl: string; physicalFile: string; pageCount: number; rights: string };
type Review = { status: "HUMAN_REVIEWED" | "REJECTED"; titleAr: string; startPdfPage: number; endPdfPage: number; reviewedAt: string; reviewer: string; sourceTextHash?: string; reviewVersion?: string | null; titleApproved?: boolean; boundaryApproved?: boolean };
const pilot = JSON.parse(readFileSync("textbook-grounding/pilot.json", "utf8")) as { assignmentId: string; bookEditionId: string; fileSha256: string; lessonAliases?: Record<string, { displayTitleAr: string; aliasesAr: string[] }> };
const pilotRoot = join("curriculum-data/catalog/lesson-spans", pilot.bookEditionId);
const loadPilot = <T>(name: string): T => JSON.parse(readFileSync(join(pilotRoot, name), "utf8")) as T;
const missing = () => new GenerationError("source_missing");

export function applyReview(lesson: PilotLesson, review: Review | undefined, pages: readonly Page[]): PilotLesson {
  if (!review) return lesson;
  return { ...lesson, ...review, needsReview: false,
    startPrintedPage: pages[review.startPdfPage - 1].printedPage!,
    endPrintedPage: pages[review.endPdfPage - 1].printedPage!,
  };
}

export function refreshLessonIndex(lessons: PilotLesson[]) {
  const pilotRoot = join("curriculum-data/catalog/lesson-spans", pilot.bookEditionId);
  const pending = join(pilotRoot, "lesson-index.json.tmp");
  writeFileSync(pending, JSON.stringify(lessons.filter((l) => l.status === "HUMAN_REVIEWED" || l.status === "AUTO_EXTRACTED"), null, 2) + "\n");
  renameSync(pending, join(pilotRoot, "lesson-index.json"));
}

export function textbookRepository() {
  const tree = JSON.parse(readFileSync("curriculum-final/TEACHER-LIBRARY-TREE.json", "utf8")) as TeacherTree;
  const source = loadPilot<Source>("source.json");
  const assignment = tree.assignments[pilot.assignmentId];
  const book = tree.books[pilot.bookEditionId];
  const store = realpathSync("curriculum-data");
  const pdf = realpathSync(join(store, source.physicalFile));
  if (source.assignmentId !== pilot.assignmentId || source.bookEditionId !== pilot.bookEditionId ||
      source.fileSha256 !== pilot.fileSha256 || assignment?.bookEditionId !== pilot.bookEditionId ||
      !book?.file_verified || !book.current_applicability_verified || book.rights !== source.rights ||
      assignment.officialPdfUrl !== source.officialUrl || !pdf.startsWith(store + sep) ||
      createHash("sha256").update(readFileSync(pdf)).digest("hex") !== source.fileSha256) throw missing();
  const pages = readFileSync(join(pilotRoot, "pages.jsonl"), "utf8").trimEnd().split("\n").map((line) => JSON.parse(line) as Page);
  if (pages.length !== source.pageCount || pages.some((page, i) => page.page !== i + 1 || [...page.text].length !== page.charCount)) throw missing();
  const proposals = readRepairProposals(pilotRoot);
  const fileSha256 = source.fileSha256;
  const fingerprint = (page: Parameters<typeof readReviewReconstruction>[1], reconstruction = readReviewReconstruction(source.bookEditionId, page)) => {
    if (!reconstruction) return null;
    const legacy = [fileSha256, page.normalizedTextHash, reconstruction.reconstructedTextHash,
      reconstruction.reconstructionVersion, reconstruction.fontMapVersion, page.issues, page.reviewFlags, page.visualReferences,
      proposals.filter((item) => item.pdfPage === page.pdfPage), readPage73Candidate(source.bookEditionId, reconstruction)];
    // The structured candidate is authoritative. Its hash contains ordered block
    // text, identities and figure geometry, while preserving legacy candidates.
    return sourceHash(JSON.stringify(reconstruction.structuredCandidate
      ? ["structured_v2", ...legacy, reconstruction.structuredCandidate.fingerprint]
      : legacy));
  };
  const audited = readAuditedPages(pilotRoot).map((page) => page.reviewStatus === "HUMAN_REVIEWED" &&
      !approvalIsCurrent(page, fileSha256, fingerprint(page) ?? undefined,
        readReviewReconstruction(source.bookEditionId, page)?.structuredCandidate?.fingerprint)
    ? { ...page, reviewStatus: "REVIEW_REQUIRED_AGAIN" as const } : page);
  if (audited.length !== pages.length || audited.some((entry, i) => entry.pdfPage !== i + 1 ||
    entry.printedPage !== pages[i].printedPage || sourceHash(entry.normalizedText) !== entry.normalizedTextHash)) throw missing();
  const raw = loadPilot<PilotLesson[]>("lessons.json");
  const units = loadPilot<PilotUnit[]>("units.json");
  const review = loadPilot<Record<string, Review>>("review.json");
  const lessons = raw.map((lesson) => applyReview(lesson, review[lesson.id], pages));
  const eligible = lessons.filter((lesson) => lesson.status === "AUTO_EXTRACTED" || lesson.status === "HUMAN_REVIEWED");
  const valid = loadPilot<PilotLesson[]>("lesson-index.json");
  if (JSON.stringify(valid) !== JSON.stringify(eligible)) throw missing();
  const displayLesson = (lesson: PilotLesson, overrides = review) => {
    const identity = pilot.lessonAliases?.[lesson.id];
    return identity ? { ...lesson, titleAr: overrides[lesson.id] ? lesson.titleAr : identity.displayTitleAr,
      aliasesAr: [...new Set([identity.displayTitleAr, ...identity.aliasesAr])] } : lesson;
  };
  const approvalsFor = (spans: PilotLesson[], records = audited, overrides = review) =>
    Object.fromEntries(spans.map((lesson) => [lesson.id, lessonApproval(displayLesson(lesson, overrides), records, overrides[lesson.id])]));
  const approvals = approvalsFor(lessons);
  type LessonGroundingReadiness =
    | { lessonId: string; lessonGroundingReady: false; reason: string }
    | { lessonId: string; lessonGroundingReady: true; pageStart: number; pageEnd: number; providerSource: ReturnType<typeof resolveRegisteredGroundingSource> };
  function getLessonSource(id: string) {
    const lesson = lessons.find((entry) => entry.id === id);
    if (!lesson) throw missing();
    const records = audited.slice(lesson.startPdfPage - 1, lesson.endPdfPage);
    const selected = pages.slice(lesson.startPdfPage - 1, lesson.endPdfPage).map((page, i) => {
      const text = effectivePageText(records[i]);
      return { ...page, text, charCount: [...text].length };
    });
    return { ...displayLesson(lesson), approval: approvals[id], textProvenance: textProvenance(records),
      pages: selected, text: selected.map((page) => page.text).join("\n\n"),
      assignmentId: source.assignmentId, bookEditionId: source.bookEditionId, fileSha256: source.fileSha256,
      sourceSpans: selected.map((page) => ({ pdfPage: page.page, startChar: 0, endChar: page.charCount })) };
  }
  const requireSources = () => verifiedPilotSources(pilotRoot, source, lessons.map((lesson) => displayLesson(lesson)), audited, approvals, raw);
  function getLessonReviewReadiness(id: string): { lessonId: string; lessonGroundingReady: false; reason: string } | { lessonId: string; lessonGroundingReady: true } {
    const lesson = lessons.find((entry) => entry.id === id);
    if (!lesson) return { lessonId: id, lessonGroundingReady: false, reason: "lesson_not_found" as const };
    const approval = approvals[id];
    if (approval?.status !== "HUMAN_REVIEWED" || !approval.textApproved || !approval.boundaryApproved)
      return { lessonId: id, lessonGroundingReady: false, reason: "lesson/page human review incomplete" as const };
    let reviewed;
    try {
      reviewed = buildReviewedLesson(displayLesson(lesson), audited, approval, source);
    } catch {
      return { lessonId: id, lessonGroundingReady: false, reason: "lesson/page human review incomplete" as const };
    }
    const sourceFile = join(pilotRoot, "lesson-source", `${id}.json`);
    if (!existsSync(sourceFile) || JSON.stringify(JSON.parse(readFileSync(sourceFile, "utf8"))) !== JSON.stringify(reviewed))
      return { lessonId: id, lessonGroundingReady: false, reason: "approved lesson source snapshot is stale or missing" as const };
    return { lessonId: id, lessonGroundingReady: true as const };
  }
  function getLessonGroundingReadiness(id: string): LessonGroundingReadiness {
    const review = getLessonReviewReadiness(id);
    if (!review.lessonGroundingReady) return review;
    const lesson = lessons.find((entry) => entry.id === id)!;
    let providerSource;
    try {
      providerSource = resolveRegisteredGroundingSource(source, lesson, join(pilotRoot, "lesson-source"));
    } catch {
      return { lessonId: id, lessonGroundingReady: false, reason: "Nuqta provider source bundle missing or ineligible" as const };
    }
    return { lessonId: id, lessonGroundingReady: true, pageStart: providerSource.pageStart, pageEnd: providerSource.pageEnd,
      providerSource };
  }
  function activeSources() {
    if (!existsSync(join(pilotRoot, "activation.json"))) return [];
    try {
      const sources = requireSources();
      const stamp = loadPilot<ReturnType<typeof pilotStamp>>("activation.json");
      return Number.isFinite(Date.parse(stamp.activatedAt)) &&
        JSON.stringify(stamp) === JSON.stringify(pilotStamp(source, sources, stamp.activatedAt)) ? sources : [];
    } catch (error) {
      if (error instanceof GenerationError && error.code === "source_unreviewed") return [];
      throw error;
    }
  }
  return {
    pdf, tree, source, pages, lessons: lessons.map((lesson) => displayLesson(lesson)), units, review, audited, approvals, proposals, getLessonSource,
    activeSources, fingerprint, getLessonGroundingReadiness, getLessonReviewReadiness,
    activationReady() {
      try { return requireSources().length === 13; } catch (error) {
        if (error instanceof GenerationError && error.code === "source_unreviewed") return false;
        throw error;
      }
    },
    activate() {
      const stamp = pilotStamp(source, requireSources());
      atomicReviewWrite(join(pilotRoot, "activation.json"), JSON.stringify(stamp, null, 2) + "\n");
      return stamp;
    },
    getLessonPages: (id: string) => getLessonSource(id).pages,
    getLessonText: (id: string) => getLessonSource(id).text,
    getUnits: () => units,
    getLessons: (unitId: string) => valid.filter((entry) => entry.unitId === unitId),
    index(allowAuto: boolean): PilotIndex {
      const active = new Set(allowAuto ? [] : activeSources().map((entry) => entry.lessonId));
      return { assignmentId: source.assignmentId, bookEditionId: source.bookEditionId,
        units: units.map((unit) => ({ ...unit, lessonCount: raw.filter((lesson) => lesson.unitId === unit.id).length })),
        lessons: valid.filter((lesson) => {
          const blocked = audited.slice(lesson.startPdfPage - 1, lesson.endPdfPage).some((page) => page.reviewStatus === "BLOCKED");
          return !blocked && (active.has(lesson.id) || allowAuto);
        }).map((lesson) => ({ ...displayLesson(lesson),
          status: approvals[lesson.id].status === "HUMAN_REVIEWED" ? "HUMAN_REVIEWED" : "AUTO_EXTRACTED" })) };
    },
    savePageReview(page: number, input: unknown) {
      const pageRecord = Number.isInteger(page) ? audited[page - 1] : undefined;
      if (!pageRecord || !input || typeof input !== "object") throw new GenerationError("invalid_request");
      const decision = input as { action?: string; compared?: boolean; reconstructionHash?: string; candidateHash?: string; structuredCandidateFingerprint?: string; page73Decision?: ProposalDecision;
        proposalDecisions?: Record<string, ProposalDecision>; proposalEdits?: Record<string, string>; structuredTablesVerified?: boolean; visualDependencyLevel?: VisualDependency; visualDependency?: boolean; reviewedText?: string; note?: string };
      if (decision.action === "batch-clean") throw new GenerationError("invalid_request");
      let basis;
      if (decision.action === "approve") {
        const reconstruction = readReviewReconstruction(source.bookEditionId, pageRecord);
        const structured = reconstruction?.structuredCandidate;
        if (!reconstruction || typeof decision.reviewedText !== "string" || decision.compared !== true || decision.reconstructionHash !== reconstruction.reconstructedTextHash ||
          (!structured && reconstruction.reconstructionVersion !== pilotReconstructionVersion) ||
          reconstruction.fontMapVersion !== pilotFontMapVersion) throw new GenerationError("invalid_request");
        if (structured && (decision.reviewedText !== structured.plainText || decision.structuredCandidateFingerprint !== structured.fingerprint))
          throw new GenerationError("invalid_request");
        const candidateHash = fingerprint(pageRecord, reconstruction);
        if (!candidateHash || decision.candidateHash !== candidateHash) throw new GenerationError("invalid_request");
        const pageProposals = proposals.filter((entry) => entry.pdfPage === page);
        const decisions = decision.proposalDecisions ?? {};
        if (Object.keys(decisions).length !== pageProposals.length ||
          pageProposals.some((entry) => !["accept", "reject", "edit"].includes(decisions[String(entry.start)])))
          throw new GenerationError("invalid_request");
        const edits = decision.proposalEdits ?? {};
        if (Object.keys(edits).some((key) => decisions[key] !== "edit") ||
          pageProposals.some((entry) => decisions[entry.start] === "edit" &&
            (typeof edits[entry.start] !== "string" || edits[entry.start].length > 2000)))
          throw new GenerationError("invalid_request");
        const accepted = pageProposals.filter((entry) => decisions[entry.start] !== "reject").map((entry) =>
          decisions[entry.start] === "edit" ? { ...entry, replacement: edits[entry.start] } : entry);
        if (!decision.visualDependencyLevel || !["NONE", "SUPPORTING", "REQUIRED"].includes(decision.visualDependencyLevel) ||
          decision.visualDependency !== (decision.visualDependencyLevel === "REQUIRED"))
          throw new GenerationError("invalid_request");
        if (!structured && accepted.length && decision.reviewedText !== projectProposals(pageRecord, reconstruction, accepted) &&
          (!decision.note?.trim() || decision.note === "Compared reconstructed page against the official PDF."))
          throw new GenerationError("invalid_request");
        const tableDraft = readPage73Candidate(source.bookEditionId, reconstruction);
        if (page === 73 && (!tableDraft || decision.structuredTablesVerified !== true || decision.visualDependency !== true ||
          (decision.page73Decision !== "edit" && !(decision.page73Decision === "accept" && decision.reviewedText === tableDraft.text))))
          throw new GenerationError("invalid_request");
        basis = { sourceLayer: "reconstructedText" as const, reconstructionVersion: reconstruction.reconstructionVersion,
          fontMapVersion: reconstruction.fontMapVersion, reconstructionHash: reconstruction.reconstructedTextHash,
          version: pilotReviewVersion, proposalDecisions: decisions, proposalEdits: edits,
          sourcePdfHash: fileSha256, candidateHash, page73Decision: decision.page73Decision,
          structuredTables: tableDraft?.structuredTables,
          candidateVersion: structured ? "structured_v2" as const : "legacy_text_v1" as const,
          structuredCandidateFingerprint: structured?.fingerprint };
      }
      const next = applyPageDecision(audited, [page], input, basis);
      atomicReviewWrite(join(pilotRoot, "reviewed/pages.jsonl"), next.map((record) => JSON.stringify(record)).join("\n") + "\n");
      saveReviewSummaries(pilotRoot, next, approvalsFor(lessons, next));
    },
    saveReview(id: string, input: unknown) {
      if (!input || typeof input !== "object") throw new GenerationError("invalid_request");
      const { status, startPdfPage, endPdfPage, titleAr, reviewer, titleApproved, boundaryApproved } = input as Review;
      const original = lessons.find((entry) => entry.id === id);
      const unit = units.find((entry) => entry.id === original?.unitId);
      if (!original || !unit || !(["HUMAN_REVIEWED", "REJECTED"] as GroundingReview[]).includes(status) ||
          !Number.isInteger(startPdfPage) || !Number.isInteger(endPdfPage) || startPdfPage <= unit.startPdfPage ||
          endPdfPage < startPdfPage || endPdfPage >= unit.reviewStartPdfPage ||
          typeof reviewer !== "string" || !reviewer.trim() || reviewer.length > 120 ||
          typeof titleAr !== "string" || !titleAr.trim() || titleAr.length > 120 ||
          (status === "HUMAN_REVIEWED" && pilot.lessonAliases?.[id] &&
            titleAr.trim() !== pilot.lessonAliases[id].displayTitleAr) ||
          (status !== "REJECTED" && lessons.some((l) => l.id !== id && l.status !== "REJECTED" &&
            l.startPdfPage <= endPdfPage && startPdfPage <= l.endPdfPage))) throw new GenerationError("invalid_request");
      const records = audited.slice(startPdfPage - 1, endPdfPage);
      if (status === "HUMAN_REVIEWED" && (!records.every(pageApproved) || titleApproved !== true || boundaryApproved !== true)) throw new GenerationError("source_unreviewed");
      const next = { ...review, [id]: { status, titleAr: titleAr.trim(), startPdfPage, endPdfPage,
        reviewedAt: new Date().toISOString(), reviewer: reviewer.trim(), titleApproved, boundaryApproved, ...textProvenance(records) } };
      const pending = join(pilotRoot, "review.json.tmp");
      writeFileSync(pending, JSON.stringify(next, null, 2) + "\n", { mode: 0o600 });
      renameSync(pending, join(pilotRoot, "review.json"));
      const updated = raw.map((lesson) => applyReview(lesson, next[lesson.id], pages));
      refreshLessonIndex(updated);
      const finalApprovals = approvalsFor(updated, audited, next);
      writeReviewedLessons(pilotRoot, updated.map((item) => displayLesson(item, next)), audited, finalApprovals, source);
      saveReviewSummaries(pilotRoot, audited, finalApprovals);
    },
  };
}

export function worksheetTextbookRepository(identity: TextbookSourceIdentity) {
  if (identity.assignmentId === pilot.assignmentId && identity.bookEditionId === pilot.bookEditionId)
    return textbookRepository();
  return makeTextbookRepository(identity);
}

export function makeTextbookRepository(identity: TextbookSourceIdentity) {
  const resolved = resolveTextbookSource(identity);
  const { pages, lessons, units, review, audited, pdfPath } = resolved;
  const tree = JSON.parse(readFileSync("curriculum-final/TEACHER-LIBRARY-TREE.json", "utf8")) as TeacherTree;

  const missing = () => new GenerationError("source_missing");

  const displayLesson = (lesson: { id: string; unitId: string; titleAr: string; startPdfPage: number; endPdfPage: number | null; startPrintedPage: number; endPrintedPage: number | null; status: GroundingReview; confidence?: string; needsReview?: boolean; [key: string]: unknown }, overrides = review) => {
    const identity2 = pilot.lessonAliases?.[lesson.id];
    const ov = overrides[lesson.id];
    const endPage = lesson.endPdfPage ?? lesson.startPdfPage;
    const endPrintedPage = lesson.endPrintedPage ?? lesson.startPrintedPage;
    const confidence = (lesson.confidence as "HIGH" | "MEDIUM") ?? "MEDIUM";
    const needsReview = lesson.needsReview ?? false;
    return identity2
      ? { ...lesson, titleAr: ov ? lesson.titleAr : identity2.displayTitleAr,
        aliasesAr: [...new Set([identity2.displayTitleAr, ...identity2.aliasesAr])], endPdfPage: endPage, endPrintedPage, confidence, needsReview }
      : { ...lesson, endPdfPage: endPage, endPrintedPage, confidence, needsReview };
  };

  const rawLessons = lessons as unknown as PilotLesson[];
  const rawUnits = units as unknown as PilotUnit[];

  const approvalsFor = (spans: typeof rawLessons, records = audited, overrides = review) =>
    Object.fromEntries(spans.map((lesson) => [lesson.id, lessonApproval(displayLesson(lesson, overrides), records, overrides[lesson.id])]));
  const approvals = approvalsFor(rawLessons);

  function getLessonSource(id: string) {
    const lesson = rawLessons.find((entry) => entry.id === id);
    if (!lesson) throw missing();
    const start = lesson.startPdfPage;
    const end = lesson.endPdfPage ?? start;
    const records = audited.slice(start - 1, end);
    const selected = pages.slice(start - 1, end).map((page, i) => {
      const text = effectivePageText(records[i]);
      return { ...page, text, charCount: [...text].length };
    });
    return { ...displayLesson(lesson), approval: approvals[id], textProvenance: textProvenance(records),
      pages: selected, text: selected.map((page) => page.text).join("\n\n"),
      assignmentId: resolved.assignmentId, bookEditionId: resolved.bookEditionId, fileSha256: resolved.fileSha256,
      sourceSpans: selected.map((page) => ({ pdfPage: page.page, startChar: 0, endChar: page.charCount })) };
  }

  function getLessonReviewReadiness(id: string): { lessonId: string; lessonGroundingReady: false; reason: string } | { lessonId: string; lessonGroundingReady: true } {
    const lesson = rawLessons.find((entry) => entry.id === id);
    if (!lesson) return { lessonId: id, lessonGroundingReady: false, reason: "lesson_not_found" as const };
    const approval = approvals[id];
    if (approval?.status !== "HUMAN_REVIEWED" || !approval.textApproved || !approval.boundaryApproved)
      return { lessonId: id, lessonGroundingReady: false, reason: "lesson/page human review incomplete" as const };
    return { lessonId: id, lessonGroundingReady: true as const };
  }

  function activeSources() {
    return rawLessons.filter(l => l.status === "HUMAN_REVIEWED").map(l => ({ lessonId: l.id }));
  }

  return {
    pdf: pdfPath, tree, pages,
    source: {
      assignmentId: resolved.assignmentId,
      bookEditionId: resolved.bookEditionId,
      fileSha256: resolved.fileSha256,
      officialUrl: resolved.officialUrl,
      physicalFile: resolved.physicalFile,
      pageCount: resolved.pageCount,
      rights: resolved.rights,
    },
    lessons: rawLessons.map((lesson) => displayLesson(lesson)), units: rawUnits,
    review, audited,
    getLessonSource,
    activeSources,
    getLessonGroundingReadiness: getLessonReviewReadiness,
    getLessonReviewReadiness,
    activationReady() {
      return rawLessons.some(l => l.status === "HUMAN_REVIEWED");
    },
    getLessonPages: (id: string) => getLessonSource(id).pages,
    getLessonText: (id: string) => getLessonSource(id).text,
    getUnits: () => rawUnits,
    getLessons: (unitId: string) => rawLessons.filter((entry) => entry.unitId === unitId),
    index(allowAuto: boolean): PilotIndex {
      const active = new Set(allowAuto ? [] : activeSources().map((entry) => entry.lessonId));
      return { assignmentId: resolved.assignmentId, bookEditionId: resolved.bookEditionId,
        units: rawUnits.map((unit) => ({ ...unit, status: "AUTO_EXTRACTED" as const, lessonCount: rawLessons.filter((lesson) => lesson.unitId === unit.id).length })),
        lessons: rawLessons.filter((lesson) => {
          const start = lesson.startPdfPage;
          const end = lesson.endPdfPage ?? start;
          const blocked = audited.slice(start - 1, end).some((page) => (page as { reviewStatus?: string }).reviewStatus === "BLOCKED");
          return !blocked && (active.has(lesson.id) || allowAuto);
        }).map((lesson) => ({ ...displayLesson(lesson as PilotLesson),
          status: approvals[lesson.id].status === "HUMAN_REVIEWED" ? "HUMAN_REVIEWED" : "AUTO_EXTRACTED" as const })) };
    },
  };
}

export function splitSource(pages: readonly Page[], maxPages: number, maxChars: number) {
  if (![maxPages, maxChars].every((limit) => Number.isSafeInteger(limit) && limit > 0)) throw Error("Invalid source limits");
  const chunks: { page: number; startChar: number; endChar: number; text: string }[][] = [];
  let parts: (typeof chunks)[number] = [], count = 0;
  for (const page of pages) {
    const text = Array.from(page.text);
    for (let start = 0; start < text.length; start += maxChars) {
      const part = text.slice(start, start + maxChars);
      if (parts.length >= maxPages || count + part.length > maxChars) {
        chunks.push(parts);
        parts = [];
        count = 0;
      }
      parts.push({ page: page.page, startChar: start, endChar: start + part.length, text: part.join("") });
      count += part.length;
    }
  }
  if (parts.length) chunks.push(parts);
  return chunks;
}

export function buildTextbookContext(value: unknown, allowAuto: boolean, repository: ReturnType<typeof textbookRepository> = textbookRepository(), visual = false) {
  if (!value || typeof value !== "object") throw new GenerationError("invalid_request");
  const { selection, config, task, documentType } = value as TextbookGenerationRequest;
  if (!selection || selection.assignmentId !== repository.source.assignmentId) throw missing();
  const active = new Map<string, ReviewedLesson>(allowAuto ? [] : repository.activeSources().map((source) => [source.lessonId, source]));
  if (!allowAuto && !active.size) throw new GenerationError("source_unreviewed");
  const tree = withPilotIndex(repository.tree, repository.index(allowAuto));
  const selector = makeCurriculumRepository(tree);
  const anchor = selector.resolve(selection).snapshot;
  if (!anchor?.lesson || !anchor.unit || anchor.assignmentId !== repository.source.assignmentId) throw missing();
  const input = validateRequest({ task, ...(documentType !== undefined ? { documentType } : {}), config, selection: {
    gradeId: anchor.grade.id, subjectId: anchor.subject.id, semesterId: String(anchor.semester.number),
    unitId: anchor.unit.id, lessonId: anchor.lesson.id,
  } });
  const { config: validConfig } = input;
  const lessons = validConfig.lessonIds.map((id) => {
    const lesson = repository.getLessonSource(id);
    if (!tree.books[repository.source.bookEditionId].units.some((unit) => unit.lessons.some((entry) => entry.id === id)))
      throw new GenerationError("source_unreviewed");
    if (!allowAuto) {
      const approved = active.get(id);
      if (!approved) throw new GenerationError("source_unreviewed");
      const pages = lesson.pages.map((page, index) => {
        const stored = approved.pages[index];
        if (!stored || page.page !== stored.page) throw new GenerationError("source_unreviewed");
        return { ...page, text: stored.text, charCount: [...stored.text].length };
      });
      return { ...lesson, text: approved.text, pages,
        sourceSpans: pages.map((page) => ({ pdfPage: page.page, startChar: 0, endChar: page.charCount })) };
    }
    if (!visual && lesson.pages.some((page) => !page.text)) throw missing();
    return lesson;
  });
  const pageMap = new Map(lessons.flatMap((lesson) => lesson.pages).map((page) => [page.page, page]));
  const pages = [...pageMap.values()].sort((a, b) => a.page - b.page);
  const chunks = splitSource(pages, Number(process.env.MAX_SOURCE_PAGES ?? 12), Number(process.env.MAX_SOURCE_CHARS ?? 18000));
  const provenance = textProvenance(pages.map((page) => repository.audited[page.page - 1]));
  return { task, ...(input.documentType !== undefined ? { documentType: input.documentType } : {}), config: validConfig, input, anchor, lessons, pages, chunks, units: repository.units,
    provenance: allowAuto ? provenance : { ...provenance, reviewRevision: provenance.reviewVersion,
      reviewVersion: pilotReviewVersion, reconstructionVersion: pilotReconstructionVersion, fontMapVersion: pilotFontMapVersion } };
}

export function generateTextbookMock(value: unknown, allowAuto: boolean, repository = textbookRepository()) {
  const { task, config, anchor, lessons, chunks, units, provenance } = buildTextbookContext(value, allowAuto, repository);
  const sources = lessons.map((lesson) => ({
    lessonId: lesson.id, unitId: lesson.unitId, fileSha256: lesson.fileSha256,
    startPage: lesson.startPdfPage, endPage: lesson.endPdfPage, pages: lesson.pages.map((p) => p.page),
    printedStartPage: lesson.startPrintedPage, printedEndPage: lesson.endPrintedPage, visualDependency: lesson.approval.visualDependency, ...lesson.textProvenance,
  }));
  const selected = lessons.find((lesson) => lesson.id === anchor.lesson?.id) ?? lessons[0];
  const sourceLabel = "الكتاب المدرسي · الصفحات " + sources.map((s) => `\u2066${s.printedStartPage}–${s.printedEndPage}\u2069`).join("، ");
  const fileSha256 = selected.fileSha256;
  const includedUnits = units.filter((unit) => lessons.some((lesson) => lesson.unitId === unit.id))
    .map((unit) => ({ id: unit.id, label: cleanArabic(unit.titleAr) }));
  const samples = lessons.flatMap((lesson) => {
    const allowed = new Map(lesson.pages.map((page) => [page.page, page]));
    // Select one short independently verifiable cue per page. No passage is copied to the artifact.
    return chunks.flat().flatMap((part) => {
      const citation = allowed.get(part.page);
      if (!citation) return [];
      const words = part.text.replace(/[ً-ٟـ]/g, "").match(/[ء-ي]{5,}/g);
      const word = words?.find((value) => !/^(?:الدرس|أنشطة|المواد|الأدوات|المجالات|السؤال|الصفحة|الطلبة)$/.test(value));
      return word ? [{ word, lessonId: lesson.id, page: part.page, printedPage: citation.printedPage ?? undefined }] : [];
    }).slice(0, 4);
  });
  if (!samples.length) throw missing();

  return generateArtifact(task, {
    gradeId: anchor.grade.id, subjectId: anchor.subject.id, semesterId: String(anchor.semester.number),
    gradeLabel: anchor.grade.label, subjectLabel: anchor.subject.label, semesterLabel: anchor.semester.label,
    unitIds: includedUnits.map((unit) => unit.id), unitLabels: includedUnits.map((unit) => unit.label),
    lessonIds: lessons.map((l) => l.id), lessonLabels: lessons.map((l) => cleanArabic(l.titleAr)),
    bookEdition: anchor.bookEditionId, sourceLabel,
  }, config, "", {
    snapshot: { ...anchor, lessonIds: lessons.map((lesson) => lesson.id),
      pdfPages: [...new Set(sources.flatMap((source) => source.pages))].sort((a, b) => a - b), unitId: selected.unitId, unit: includedUnits.find((unit) => unit.id === selected.unitId),
      lessonId: selected.id, lesson: { id: selected.id, label: cleanArabic(selected.titleAr) },
      startPage: selected.startPdfPage, endPage: selected.endPdfPage, fileSha256, sources,
      ...provenance },
    samples,
  });
}
