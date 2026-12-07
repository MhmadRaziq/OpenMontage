import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import type { IncomingMessage, ServerResponse } from "node:http";
import { projectProposals, readPage73Candidate, readReviewReconstruction, rejectReconstruction } from "./reconstruction-dev.ts";
import { GenerationError } from "../../src/lib/generation-contract.ts";
import { effectivePageText, needsLayout, needsNotation, pageApproved, repairDraft, reviewCounts, reviewProgress } from "./text-review.ts";
import { generateTextbookMock, textbookRepository } from "./textbook.ts";

async function readJson(req: IncomingMessage) {
  if (!req.headers["content-type"]?.startsWith("application/json")) throw new GenerationError("invalid_request");
  let payload = "";
  req.setEncoding("utf8");
  for await (const block of req) {
    payload += block;
    if (payload.length > 20_000) throw new GenerationError("invalid_request");
  }
  return JSON.parse(payload) as unknown;
}

export async function groundingDev(req: IncomingMessage, res: ServerResponse, next: () => void, allowAuto: boolean) {
  const url = new URL(req.url ?? "/", "http://localhost");
  const paths = ["/__dev/grounding/index", "/__dev/grounding/review", "/__dev/grounding/page", "/__dev/grounding/page-text", "/__dev/grounding/reconstruction", "/__dev/grounding/generate"];
  if (!paths.includes(url.pathname)) return next();
  const send = (code: number, value: unknown) => {
    res.statusCode = code;
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.end(JSON.stringify(value));
  };
  res.setHeader("Cache-Control", "no-store");
  const host = req.headers.host ?? "";
  const origin = req.headers.origin;
  if (!/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host) ||
      !["127.0.0.1", "::ffff:127.0.0.1", "::1"].includes(req.socket.remoteAddress ?? "") ||
      (origin && origin !== `http://${host}`) || (req.method === "POST" && !origin))
    return send(404, { error: "not_found" });
  try {
    const path = url.pathname;
    if (path === "/__dev/grounding/generate")
      return req.method === "POST" && allowAuto ? send(200, generateTextbookMock(await readJson(req), true))
        : send(404, { error: "not_found" });
    const input = req.method === "POST" ? await readJson(req) : undefined;
    const repo = textbookRepository();
    const edition = url.searchParams.get("edition");
    const id = url.searchParams.get("lesson");
    if (req.method === "GET" && path === "/__dev/grounding/index")
      return send(200, repo.index(allowAuto));
    if (edition !== repo.source.bookEditionId) return send(404, { error: "not_found" });
    if (req.method === "POST" && path === "/__dev/grounding/review" && id) {
      repo.saveReview(id, input);
      return send(200, { saved: true });
    }
    if (req.method === "GET" && path === "/__dev/grounding/review") {
      if (id) return send(200, { ...repo.getLessonSource(id), groundingReadiness: repo.getLessonGroundingReadiness(id) });
      const file = join("curriculum-data/catalog/lesson-spans", edition, "REVIEW-QUEUE-V2.json");
      const queue = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) as {
        pages: { pdfPage: number; replacementsAfter: number; issues: string[] }[];
        pagesWithoutUnresolvedIssueFlags: number[];
      } : null;
      const candidates = new Map(queue?.pages.map((entry) => [entry.pdfPage, entry]));
      const clean = new Set(queue?.pagesWithoutUnresolvedIssueFlags);
      const progress = reviewProgress(repo.audited, repo.approvals);
      const remaining = queue?.pages.reduce((total, entry) =>
        total + (pageApproved(repo.audited[entry.pdfPage - 1]) ? 0 : entry.replacementsAfter), 0);
      const decisions = repo.proposals.map((item) => {
        const page = repo.audited[item.pdfPage - 1];
        return pageApproved(page) ? page.proposalDecisions?.[item.start] : undefined;
      });
      return send(200, { units: repo.units, lessons: repo.lessons, approvals: repo.approvals,
        lessonGroundingReadiness: repo.lessons.map((lesson) => repo.getLessonGroundingReadiness(lesson.id)),
        activationReady: repo.activationReady(),
        correctionCounts: { proposed: decisions.length, approved: decisions.filter((d) => d === "accept").length,
          rejected: decisions.filter((d) => d === "reject").length, edited: decisions.filter((d) => d === "edit").length,
          pending: decisions.filter((d) => !d).length },
        progress: { ...progress, candidateReplacementRemaining: remaining ?? progress.replacementRemaining,
          productionReady: progress.lessonsApproved, activeLessons: repo.activeSources().length },
        pageStates: repo.audited.map((page) => {
          const stats = reviewCounts(effectivePageText(page));
          const candidate = candidates.get(page.pdfPage);
          const inScope = clean.has(page.pdfPage) || !!candidate;
          const priority = !inScope ? 6 : candidate?.replacementsAfter ? 0 :
            repo.proposals.some((entry) => entry.pdfPage === page.pdfPage) ? 1 :
            needsNotation(page) ? 2 : needsLayout(page) ? 3 : 4;
          return { pdfPage: page.pdfPage, extractionStatus: page.extractionStatus,
            reviewStatus: page.reviewStatus, ...stats, priority,
            replacements: pageApproved(page) ? stats.replacements : candidate?.replacementsAfter ??
              (clean.has(page.pdfPage) ? 0 : stats.replacements),
            chemistry: page.issues.includes("SCIENTIFIC_NOTATION"), math: page.issues.includes("MATH_EXTRACTION"),
            figures: page.visualReferences.length > 0, notation: needsNotation(page) };
        }),
        mappedPages: repo.pages.filter((page) => page.printedPage !== null).length,
        pageCount: repo.source.pageCount, rights: repo.source.rights, bookTitle: repo.tree.books[edition].title });
    }
    if (path === "/__dev/grounding/reconstruction" && req.method === "POST") {
      const page = Number(url.searchParams.get("page"));
      if (!Number.isInteger(page) || !repo.audited[page - 1]) return send(404, { error: "not_found" });
      rejectReconstruction(edition, repo.audited[page - 1], input);
      return send(200, { saved: true });
    }
    if (path === "/__dev/grounding/page-text") {
      const page = Number(url.searchParams.get("page"));
      if (req.method === "POST") {
        repo.savePageReview(page, input);
        return send(200, { saved: true });
      }
      const record = Number.isInteger(page) ? repo.audited[page - 1] : undefined;
      if (req.method === "GET" && record) {
        const reconstruction = readReviewReconstruction(edition, record);
        const allowed = url.searchParams.get("repairs");
        const edits = JSON.parse(url.searchParams.get("edits") ?? "{}") as Record<string, string>;
        const filtered = repo.proposals.filter((entry) => entry.pdfPage === page && (allowed === null ||
          allowed.split(",").includes(String(entry.start)))).map((entry) =>
            typeof edits[entry.start] === "string" && edits[entry.start].length <= 2000
              ? { ...entry, replacement: edits[entry.start] } : entry);
        return send(200, { ...record, reconstruction, currentCandidateHash: repo.fingerprint(record, reconstruction) ?? undefined,
          page73Candidate: reconstruction && readPage73Candidate(edition, reconstruction), proposalText: repairDraft(record, repo.proposals),
          reconstructedProposalText: reconstruction && projectProposals(record, reconstruction, filtered),
          proposals: repo.proposals.filter((entry) => entry.pdfPage === page) });
      }
      return send(404, { error: "not_found" });
    }
    if (req.method === "GET" && path === "/__dev/grounding/page") {
      const page = Number(url.searchParams.get("page"));
      if (!Number.isInteger(page) || page < 1 || page > repo.source.pageCount) return send(404, { error: "not_found" });
      // Evidence crops are measured against the pilot's rendered pages. Other pages
      // keep the full-page viewer because their individual notation regions are unindexed.
      const regions: Record<number, number[]> = { 2: [310, 1980, 1450, 550], 8: [170, 490, 1640, 490],
        26: [200, 260, 1600, 730], 52: [165, 160, 1680, 1330], 73: [170, 1340, 460, 710],
        80: [180, 180, 1650, 2230], 81: [250, 640, 1520, 1770] };
      const region = url.searchParams.get("crop") === "evidence" ? regions[page] : undefined;
      const resolution = region || url.searchParams.get("zoom") === "high" ? "2600" : "1150";
      const options = region ? ["-x", String(region[0]), "-y", String(region[1]),
        "-W", String(region[2]), "-H", String(region[3])] : [];
      const image = execFileSync("pdftoppm", ["-f", String(page), "-l", String(page), "-png", "-singlefile", "-scale-to", resolution, ...options, repo.pdf], { stdio: ["ignore", "pipe", "ignore"] });
      res.setHeader("Content-Type", "image/png");
      return res.end(image);
    }
    return send(405, { error: "invalid_request" });
  } catch (error) {
    if (error instanceof GenerationError) return send(422, { error: error.code });
    return send(error instanceof SyntaxError ? 400 : 503, { error: "grounding_unavailable" });
  }
}
