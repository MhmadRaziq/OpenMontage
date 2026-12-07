import { createHash, randomUUID } from "node:crypto";
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { PilotLesson } from "../../src/data/textbook-pilot.ts";
import { GenerationError } from "../../src/lib/generation-contract.ts";

export type ReviewedTable = { type: "table"; page: number; headers: string[]; rows: string[][] };
export type ProposalDecision = "accept" | "reject" | "edit";
export type VisualDependency = "NONE" | "SUPPORTING" | "REQUIRED";
export type ReviewBasis = { sourceLayer: "reconstructedText"; reconstructionVersion: string; fontMapVersion: string;
  reconstructionHash: string; version: string; proposalDecisions: Record<string, ProposalDecision>;
  sourcePdfHash?: string; candidateHash?: string; page73Decision?: ProposalDecision; proposalEdits?: Record<string, string>;
  structuredTables?: ReviewedTable[];
  /** New candidates are reviewed as ordered records, not as a lossy text-only projection. */
  candidateVersion?: "legacy_text_v1" | "structured_v2";
  structuredCandidateFingerprint?: string };
export type AuditedPage = {
  pdfPage: number; printedPage: number | null; rawText: string; normalizedText: string; reviewedText: string | null;
  normalizationVersion: string; normalizedTextHash: string; extractionStatus: "CLEAN" | "AUTO_NORMALIZED" | "NEEDS_REVIEW" | "BLOCKED";
  reviewStatus: "UNREVIEWED" | "AUTO_NORMALIZED" | "HUMAN_REVIEWED" | "BLOCKED" | "REVIEW_REQUIRED_AGAIN";
  issues: string[]; reviewFlags: string[]; remainingCharacterIssues: string[]; hasFigures: boolean;
  visualReferences: unknown[]; visualAuditNote?: string | null; visualDependency?: boolean; reviewer?: string; reviewedAt?: string;
  correctionHistory?: { normalizedText: string; text: string; issues: string[]; reason: string; reviewedAt: string }[];
  sourceLayer?: "reconstructedText"; reconstructionVersion?: string; fontMapVersion?: string;
  reconstructionHash?: string; layoutVerified?: boolean; reviewRevision?: string;
  proposalDecisions?: Record<string, ProposalDecision>; proposalEdits?: Record<string, string>; structuredTables?: ReviewedTable[];
  visualDependencyLevel?: VisualDependency; notationReviewed?: boolean; layoutReviewed?: boolean;
  sourcePdfHash?: string; candidateHash?: string; page73Decision?: ProposalDecision; approvalHash?: string; decision?: "APPROVE";
  reviewVersion?: string; reviewedTextHash?: string; notationVerified?: boolean; visualContextResolved?: boolean; reviewedAgainst?: string; reviewNote?: string;
  candidateVersion?: "legacy_text_v1" | "structured_v2"; structuredCandidateFingerprint?: string;
};

export const sourceHash = (text: string) => createHash("sha256").update(text).digest("hex");
export function pageApprovalHash(page: AuditedPage) {
  const legacy = [page.sourcePdfHash, page.candidateHash, page.page73Decision, page.reconstructionHash,
    page.reconstructionVersion, page.fontMapVersion, page.reviewedTextHash, page.reviewVersion,
    page.reviewer, page.reviewedAt, page.reviewRevision, page.decision,
    Object.entries(page.proposalDecisions ?? {}).sort(), Object.entries(page.proposalEdits ?? {}).sort(),
    page.notationReviewed, page.notationVerified, page.layoutReviewed, page.layoutVerified,
    page.visualContextResolved, page.visualDependencyLevel, page.visualDependency, page.structuredTables];
  // Keep historical hashes byte-for-byte compatible. Structured records deliberately
  // append their own versioned candidate fingerprint rather than changing legacy hashes.
  return sourceHash(JSON.stringify(page.candidateVersion === "structured_v2"
    ? [...legacy, page.candidateVersion, page.structuredCandidateFingerprint]
    : legacy));
}
export function approvalIsCurrent(page: AuditedPage, sourcePdfHash: string, candidateHash: string | undefined,
  structuredCandidateFingerprint?: string) {
  return pageApproved(page) && !!candidateHash && page.candidateHash === candidateHash &&
    page.sourcePdfHash === sourcePdfHash && page.decision === "APPROVE" &&
    (structuredCandidateFingerprint
      ? page.candidateVersion === "structured_v2" && page.structuredCandidateFingerprint === structuredCandidateFingerprint
      : page.candidateVersion !== "structured_v2") &&
    page.approvalHash === pageApprovalHash(page);
}
const invalid = () => new GenerationError("invalid_request");
// Preserve valid joining marks, Arabic diacritics, digits and mathematical notation.
export function invalidReviewedText(text: string) {
  const withoutVerifiedJoiningMarks = text.replace(/(?<=[\p{L}\p{M}])[\u200C\u200D](?=\p{L})/gu, "");
  return !text.trim() || /[\u0000-\u0008\u000B-\u001F\u007F-\u009F\p{Co}\p{Cs}\p{Cn}\p{Cf}\uFFFD]/u.test(withoutVerifiedJoiningMarks);
}
export const needsNotation = (p: AuditedPage) => p.reviewFlags.includes("MATH_EXTRACTION_REVIEW_REQUIRED");
export const needsLayout = (p: AuditedPage) => p.reviewFlags.includes("LAYOUT_REVIEW_REQUIRED");
export const pageApproved = (p: AuditedPage) => p.reviewStatus === "HUMAN_REVIEWED" &&
  !!p.reviewedText && !invalidReviewedText(p.reviewedText) && !!p.reviewVersion &&
  p.reviewedTextHash === sourceHash(p.reviewedText) && p.reviewedAgainst === p.normalizedTextHash &&
  (!needsNotation(p) || p.notationVerified === true) &&
  (!needsLayout(p) || p.layoutVerified === true) &&
  (!p.visualReferences.length || p.visualContextResolved === true) && !!p.reviewer && !!p.reviewedAt;
export const cleanBatchEligible = (p: AuditedPage) =>
  ["CLEAN", "AUTO_NORMALIZED"].includes(p.extractionStatus) && p.reviewStatus !== "BLOCKED" &&
  p.reviewStatus !== "HUMAN_REVIEWED" && !invalidReviewedText(p.normalizedText);
export const effectivePageText = (p: AuditedPage) => pageApproved(p) ? p.reviewedText! : p.normalizedText;

export function textProvenance(pages: readonly AuditedPage[]) {
  const versions = [...new Set(pages.map((page) => page.normalizationVersion))];
  const normalizationVersion = versions.join("+");
  return {
    lessonSourceHash: sourceHash(JSON.stringify([normalizationVersion, pages.map((p) => [p.pdfPage, effectivePageText(p)])])),
    sourceTextHash: sourceHash(JSON.stringify(pages.map((p) => [p.pdfPage, effectivePageText(p)]))),
    normalizationVersion,
    reviewVersion: pages.every(pageApproved) ? sourceHash(JSON.stringify(pages.map((p) => [p.pdfPage, p.reviewRevision ?? p.reviewVersion]))) : null,
  };
}

type BoundaryApproval = { status: string; reviewer: string; reviewedAt: string; sourceTextHash?: string; reviewVersion?: string | null; titleApproved?: boolean; boundaryApproved?: boolean };
export function lessonApproval(lesson: PilotLesson, pages: readonly AuditedPage[], boundary?: BoundaryApproval) {
  const span = pages.slice(lesson.startPdfPage - 1, lesson.endPdfPage);
  const text = textProvenance(span);
  const textApproved = span.length > 0 && span.every(pageApproved);
  const boundaryApproved = boundary?.status === "HUMAN_REVIEWED" && boundary.titleApproved === true &&
    boundary.boundaryApproved === true && !!boundary.reviewer && !!boundary.reviewedAt;
  const boundaryHash = boundaryApproved ? sourceHash(JSON.stringify([lesson.id, lesson.unitId, lesson.titleAr,
    lesson.startPdfPage, lesson.endPdfPage, boundary.reviewer, boundary.reviewedAt, boundary.sourceTextHash, boundary.reviewVersion])) : null;
  const approved = textApproved && boundaryApproved &&
    boundary.sourceTextHash === text.sourceTextHash && boundary.reviewVersion === text.reviewVersion;
  return { unit: lesson.unitId, lesson: lesson.titleAr, textApproved, boundaryApproved, boundaryHash, status: approved ? "HUMAN_REVIEWED" : "UNREVIEWED",
    textStatus: textApproved ? "HUMAN_REVIEWED" : span.some((p) => p.reviewStatus === "BLOCKED") ? "BLOCKED" : "UNREVIEWED",
    boundaryStatus: boundaryApproved ? "HUMAN_REVIEWED" : "UNREVIEWED",
    startPdfPage: lesson.startPdfPage, endPdfPage: lesson.endPdfPage,
    visualDependency: span.some((p) => p.visualDependency ?? p.visualReferences.length > 0),
    ...(approved && { approvedAt: boundary.reviewedAt, reviewer: boundary.reviewer }), ...text };
}

export function applyPageDecision(pages: AuditedPage[], selection: number[], value: unknown, basis?: ReviewBasis) {
  if (!value || typeof value !== "object") throw invalid();
  const { action, reviewer, reviewedText, note, visualDependency, notationVerified, visualContextResolved, layoutVerified, visualDependencyLevel } = value as {
    action: string; reviewer: string; reviewedText?: string; note?: string; visualDependency?: boolean; notationVerified?: boolean; visualContextResolved?: boolean; layoutVerified?: boolean; visualDependencyLevel?: VisualDependency;
  };
  if (!["approve", "batch-clean", "block"].includes(action) || typeof reviewer !== "string" ||
      !reviewer.trim() || reviewer.length > 120 || !selection.length ||
      (note !== undefined && (typeof note !== "string" || note.length > 1500))) throw invalid();
  const chosen = new Set(selection);
  const reviewedAt = new Date().toISOString();
  return pages.map((page) => {
    if (!chosen.has(page.pdfPage)) return page;
    if (action === "batch-clean" && !cleanBatchEligible(page)) return page;
    if (action === "block" && !note?.trim()) throw invalid();
    const text = action === "block" ? null : action === "batch-clean" ? page.normalizedText : reviewedText ?? page.normalizedText;
    if (text !== null && (typeof text !== "string" || text.length > 16_000 || invalidReviewedText(text))) throw invalid();
    if (text !== null && ((needsNotation(page) && notationVerified !== true) ||
        (page.visualReferences.length && visualContextResolved !== true) ||
        (needsLayout(page) && layoutVerified !== true) ||
        (text !== page.normalizedText && !note?.trim()))) throw invalid();
    const correctionHistory = text !== null && text !== page.normalizedText && text !== page.reviewedText
      ? [...(page.correctionHistory ?? []), { normalizedText: page.normalizedText, text,
        issues: page.issues, reason: note!.trim(), reviewedAt }] : page.correctionHistory;
    const updated: AuditedPage = { ...page, correctionHistory, reviewedText: text, reviewedTextHash: text === null ? undefined : sourceHash(text),
      notationVerified: notationVerified === true, visualContextResolved: visualContextResolved === true, reviewStatus: text === null ? "BLOCKED" as const : "HUMAN_REVIEWED" as const,
      reviewedAt, reviewer: reviewer.trim(), reviewNote: note?.trim(),
      visualDependency: typeof visualDependency === "boolean" ? visualDependency : page.visualReferences.length > 0,
      reviewVersion: text === null ? undefined : basis?.version ?? randomUUID(),
      reviewRevision: text === null ? undefined : randomUUID(), reviewedAgainst: page.normalizedTextHash,
      sourceLayer: text === null ? undefined : basis?.sourceLayer,
      reconstructionVersion: text === null ? undefined : basis?.reconstructionVersion,
      reconstructionHash: text === null ? undefined : basis?.reconstructionHash,
      fontMapVersion: text === null ? undefined : basis?.fontMapVersion,
      proposalDecisions: text === null ? undefined : basis?.proposalDecisions,
      structuredTables: text === null ? undefined : basis?.structuredTables, layoutVerified: layoutVerified === true,
      notationReviewed: notationVerified === true, layoutReviewed: layoutVerified === true, visualDependencyLevel,
      decision: text === null ? undefined : "APPROVE", sourcePdfHash: basis?.sourcePdfHash, candidateHash: basis?.candidateHash, page73Decision: basis?.page73Decision,
      proposalEdits: text === null ? undefined : basis?.proposalEdits,
      candidateVersion: text === null ? undefined : basis?.candidateVersion,
      structuredCandidateFingerprint: text === null ? undefined : basis?.structuredCandidateFingerprint,
      approvalHash: undefined };
    return text !== null && basis?.candidateHash ? { ...updated, approvalHash: pageApprovalHash(updated) } : updated;
  });
}

export function readAuditedPages(root: string): AuditedPage[] {
  return readFileSync(join(root, "reviewed/pages.jsonl"), "utf8").trimEnd().split("\n").map((line) => JSON.parse(line) as AuditedPage);
}

export function atomicReviewWrite(path: string, body: string) {
  const pending = path + ".tmp";
  writeFileSync(pending, body, { mode: 0o600 });
  renameSync(pending, path);
}

export function saveReviewSummaries(root: string, pages: AuditedPage[], approvals: Record<string, ReturnType<typeof lessonApproval>>) {
  atomicReviewWrite(join(root, "reviewed/lesson-approvals.json"), JSON.stringify(approvals, null, 2) + "\n");
  const approved = Object.values(approvals).filter((entry) => entry.status === "HUMAN_REVIEWED").length;
  const quality = { pages: pages.length,
    cleanPages: pages.filter((page) => page.extractionStatus === "CLEAN").length,
    autoNormalizedPages: pages.filter((page) => page.rawText !== page.normalizedText).length,
    needsReviewPages: pages.filter((page) => page.extractionStatus === "NEEDS_REVIEW" && !pageApproved(page)).length,
    reviewedPages: pages.filter(pageApproved).length,
    blockedPages: pages.filter((page) => page.reviewStatus === "BLOCKED").length,
    lessons: Object.keys(approvals).length, approvedLessons: approved,
    textReviewGatePassed: approved > 0 && approved === Object.keys(approvals).length,
  };
  atomicReviewWrite(join(root, "reviewed/quality-summary.json"), JSON.stringify(quality, null, 2) + "\n");
  savePilotReports(root, pages, approvals);
}

export type RepairProposal = { pdfPage: number; start: number; original: string; replacement: string;
  issueType: string; reason: string; normalizedTextHash: string; checkedAt: string };

export function repairDraft(page: AuditedPage, proposals: readonly RepairProposal[]) {
  const edits = proposals.filter((entry) => entry.pdfPage === page.pdfPage).sort((a, b) => a.start - b.start);
  const points = Array.from(page.normalizedText);
  let cursor = 0;
  let draft = "";
  for (const entry of edits) {
    const end = entry.start + Array.from(entry.original).length;
    if (entry.normalizedTextHash !== page.normalizedTextHash || entry.start < cursor ||
        points.slice(entry.start, end).join("") !== entry.original) throw Error("Stale or overlapping repair proposal");
    draft += points.slice(cursor, entry.start).join("") + entry.replacement;
    cursor = end;
  }
  return draft + points.slice(cursor).join("");
}

export function readRepairProposals(root: string): RepairProposal[] {
  const path = join(root, "reviewed/repair-proposals.json");
  return existsSync(path) ? JSON.parse(readFileSync(path, "utf8")) as RepairProposal[] : [];
}

export function reviewCounts(text: string) {
  return { replacements: (text.match(/\uFFFD/gu) ?? []).length, privateUse: (text.match(/\p{Co}/gu) ?? []).length };
}

export function reviewProgress(pages: AuditedPage[], approvals: Record<string, ReturnType<typeof lessonApproval>>) {
  const lessonPages = pages.filter((p) => Object.values(approvals).some((l) =>
    p.pdfPage >= l.startPdfPage && p.pdfPage <= l.endPdfPage));
  const counts = lessonPages.map((p) => reviewCounts(effectivePageText(p)));
  return {
    lessonPages: lessonPages.length, lessonPagesReviewed: lessonPages.filter(pageApproved).length,
    pagesReviewed: pages.filter(pageApproved).length, lessonsApproved: Object.values(approvals).filter((l) => l.status === "HUMAN_REVIEWED").length,
    replacementRemaining: counts.reduce((total, p) => total + p.replacements, 0),
    privateUseRemaining: counts.reduce((total, p) => total + p.privateUse, 0),
    notationRemaining: lessonPages.filter((p) => needsNotation(p) && (!pageApproved(p) || !p.notationVerified)).length,
    layoutRemaining: lessonPages.filter((p) => needsLayout(p) && (!pageApproved(p) || !p.layoutVerified)).length,
    notationTotal: lessonPages.filter(needsNotation).length,
    layoutTotal: lessonPages.filter(needsLayout).length,
    textApproved: Object.values(approvals).filter((l) => l.textApproved).length,
    boundariesApproved: Object.values(approvals).filter((l) => l.boundaryApproved).length,
    blocked: pages.filter((p) => p.reviewStatus === "BLOCKED").length,
  };
}

export function csv(rows: (string | number | boolean | null | undefined)[][]) {
  return rows.map((row) => row.map((value) => '"' + String(value ?? "").replaceAll('"', '""') + '"').join(",")).join("\n") + "\n";
}

function savePilotReports(root: string, pages: AuditedPage[], approvals: Record<string, ReturnType<typeof lessonApproval>>) {
  const proposals = readRepairProposals(root);
  const replacements = pages.flatMap((page) => {
    const points = Array.from(page.normalizedText);
    return points.flatMap((char, position) => {
      if (char !== "\uFFFD") return [];
      const proposal = proposals.find((edit) => edit.pdfPage === page.pdfPage &&
        position >= edit.start && position < edit.start + Array.from(edit.original).length);
      return [{ pdfPage: page.pdfPage, position, context: points.slice(Math.max(0, position - 15), position + 16).join(""),
        resolved: pageApproved(page), proposalAvailable: !!proposal }];
    });
  });
  const spans = Object.values(approvals);
  const queue = pages.map((page) => {
    const lessonPage = spans.some((l) => page.pdfPage >= l.startPdfPage && page.pdfPage <= l.endPdfPage);
    const counts = reviewCounts(effectivePageText(page));
    const priority = !lessonPage ? 6 : counts.replacements ? 1 : counts.privateUse ? 2 :
      needsNotation(page) ? 3 : page.visualReferences.length ? 4 : 5;
    return { pdfPage: page.pdfPage, printedPage: page.printedPage, lessonPage, priority,
      ...counts, reviewStatus: page.reviewStatus, proposalCount: proposals.filter((p) => p.pdfPage === page.pdfPage).length };
  }).sort((a, b) => a.priority - b.priority || a.pdfPage - b.pdfPage);
  atomicReviewWrite(join(root, "REVIEW-QUEUE.json"), JSON.stringify({ offsetBasis: "normalized Unicode code points, zero-based",
    progress: reviewProgress(pages, approvals), pages: queue, replacementOccurrences: replacements }, null, 2) + "\n");
  atomicReviewWrite(join(root, "LESSON-REVIEW-STATUS.csv"), csv([
    ["unit", "lesson", "start_pdf_page", "end_pdf_page", "pages", "pages_reviewed", "glyph_issues_remaining",
      "math_issues_remaining", "visual_dependency", "text_approved", "boundary_approved", "production_ready"],
    ...spans.map((lesson) => {
      const selected = pages.slice(lesson.startPdfPage - 1, lesson.endPdfPage);
      const glyphs = selected.reduce((sum, page) => {
        const counts = reviewCounts(effectivePageText(page));
        return sum + counts.replacements + counts.privateUse;
      }, 0);
      return [lesson.unit, lesson.lesson, lesson.startPdfPage, lesson.endPdfPage, selected.length,
        selected.filter(pageApproved).length, glyphs, selected.filter((p) => needsNotation(p) && !pageApproved(p)).length,
        lesson.visualDependency, lesson.textApproved, lesson.boundaryApproved, lesson.status === "HUMAN_REVIEWED"];
    }),
  ]));
  atomicReviewWrite(join(root, "TEXT-CORRECTIONS.csv"), csv([
    ["pdf_page", "printed_page", "original", "normalized", "reviewed", "issue_type", "reason", "reviewed_at"],
    ...proposals.map((p) => [p.pdfPage, pages[p.pdfPage - 1].printedPage, pages[p.pdfPage - 1].rawText, p.original, p.replacement,
      "PROPOSED / " + p.issueType, p.reason + " Visually checked " + p.checkedAt, ""]),
    ...pages.flatMap((p) => (p.correctionHistory ?? []).map((entry) =>
      [p.pdfPage, p.printedPage, p.rawText, entry.normalizedText, entry.text, entry.issues.join(" / "), entry.reason, entry.reviewedAt])),
  ]));
}
