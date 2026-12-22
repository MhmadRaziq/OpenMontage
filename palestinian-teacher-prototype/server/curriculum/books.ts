import { requestOrigin } from "../local/session.ts";
import type { Artifact } from "../../src/types.ts";
import { usageStore, usageConfig, type UsageConfig } from "../usage/store.ts";
import { teacherCostAdapter } from "../usage/adapter.ts";
import { defaultProfileDb, openProfileDb } from "../local/profile-db.ts";
import {prepareDevelopmentLessonPacks} from '../local/prepare-development-packs.ts';
import {inspectGenerationReadiness} from './generation-readiness.ts';
import {schoolPolicyForScope,withSchoolAssessment} from './school-assessments.ts';
import {developmentSelectionAllowed} from '../../src/data/development-generation.ts';
import {isSchoolAssessment} from '../../src/assessment-style/school-assessments.ts';
import { developmentGenerationCapability, developmentGrounding, developmentPackKeys } from '../local/development-generation.ts';
import { demoTeacherCatalog } from "../local/demo-catalog.ts";
import { readTeacherCatalog } from "../local/profile-db.ts";
import {QuickEditError} from '../../src/lib/quick-edit.ts';
import { teacherPreferenceStore } from "../local/teacher-preferences.ts";
import type { PreferenceAction } from "../../src/lib/teacher-preferences.ts";
import {
  assertMonthlyExamLiveRouteAllowed,
  monthlyExamDocumentFromScope,
  monthlyExamLiveGenerationEnabled,
  planMonthlyExamLiveRouteFromScope,
} from "./assessment-route.ts";
import { cachedLessonPackKeys, cachedLessonReady } from "./cached-lesson-source.ts";
import type { LessonGroundingPack } from "./grounding-pack.ts";
import { createHash } from "node:crypto";
import { failureMessage } from "../../src/lib/providers.ts";
import { execFile } from "node:child_process";
import { createReadStream, readFileSync, realpathSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { pipeline } from "node:stream/promises";
import { promisify } from "node:util";
import type { IncomingMessage, ServerResponse } from "node:http";
import { cleanArabic, type TeacherTree } from "../../src/data/teacher-curriculum.ts";
import { canTeacherAccessAssignment, getBooksForTeacher, setupChoices, type Authenticate } from "./teacher-access.ts";
import { generateVisualArtifact, resolveVisualGrounding, type Grounding, type Render, type VisualPilotSettings, type VisualRunStats } from "./visual-pilot.ts";
import { cachedGenerationEvidenceVersion, generateCachedOpenAI } from "./cached-openai.ts";
import { openAIPilotStore } from "../local/openai-ledger.ts";
import { visualArtifactStore, visualDbPath } from "../local/visual-artifacts.ts";
import type { ModelUsage } from "../visual-provider.ts";
import { isLocal } from "../local/session.ts";
import { textbookRepository, makeTextbookRepository, worksheetTextbookRepository } from "./textbook.ts";
import { GenerationError, resolveLiveDocumentType } from "../../src/lib/generation-contract.ts";
import type { CurriculumCoordinates } from "../../src/data/teacher-curriculum.ts";
import type { PilotLesson, PilotUnit } from "../../src/data/textbook-pilot.ts";
import { approvedExamPrint, approvedLessonPlanPrint, approvedWorksheetPrint, renderExamPdf, renderLessonPlanPdf, renderWorksheetPdf } from "./worksheet-pdf.ts";

type FileRecord = { sha256: string; path: string; pageCount: number; sizeBytes?: number };
type Edition = { official: boolean; resourceType?: string; file?: FileRecord };
type Assignment = {
  assignmentId: string; bookEditionId: string; teacherSelectable: boolean; teacherBookVisible?: boolean;
  currentApplicability: string; workingCopyStatus: string; officialSourceVerified: boolean;
  temporaryWorkingCopy: boolean; fullBookAvailable: boolean; replacementNeeded: boolean;
  officialUrl: string; physicalFile: string; sha256: string; pageCount: number;
};

const execute = promisify(execFile);
const validId = /^[a-zA-Z0-9][a-zA-Z0-9-]{0,95}$/;
const read = <T>(filename: string) => JSON.parse(readFileSync(filename, "utf8")) as T;
function canonical(value: unknown): string {
  if (Array.isArray(value)) return "[" + value.map(canonical).join(",") + "]";
  if (value && typeof value === "object") return "{" + Object.entries(value).sort(([a], [b]) => a.localeCompare(b))
    .map(([key, item]) => JSON.stringify(key) + ":" + canonical(item)).join(",") + "}";
  return JSON.stringify(value);
}
const storage = "curriculum-data";
export const coverPath = (root: string, sha: string) => resolve(root, "cache/book-covers-v1", sha + ".webp");

/** Assignment/book/edition resolution trace. Development only; never part of a teacher response. */
export type BookResolutionTrace = {
  stage: string; assignmentId?: string; bookEditionId?: string; lessonId?: string;
  task?: string; documentType?: string; packs?: number; model?: string; reason?: string;
  code?: string; validator?: string; path?: string; lessonIds?: string[];
};
export function traceBookResolution(trace: BookResolutionTrace) {
  if (process.env.NODE_ENV === "production") return;
  console.warn("[book-resolution]", JSON.stringify(trace));
}

/**
 * Exams always generate through OpenAI. Manual/test settings that only carry
 * `models`/`adapter` keep working via the fallback.
 */
function examGenerationProvider(settings: VisualPilotSettings | undefined) {
  const cached = settings?.cachedOpenAI;
  if (!cached) return undefined;
  if (cached.examModels) return cached.examAdapter ? { models: cached.examModels, adapter: cached.examAdapter } : undefined;
  return cached.adapter ? { models: cached.models, adapter: cached.adapter } : undefined;
}

/** Canonical assignment → book edition mapping. Fails closed; never substitutes another book or edition. */
export function resolveAssignmentBookEdition(
  assignments: Record<string, { bookEditionId?: string } | undefined>,
  assignmentId: string,
): { assignmentId: string; bookEditionId: string } {
  const bookEditionId = assignments[assignmentId]?.bookEditionId;
  if (!bookEditionId) throw new GenerationError("source_missing");
  return { assignmentId, bookEditionId };
}

export function bookVisible(row: Assignment) {
  return row.teacherSelectable === true && row.teacherBookVisible !== false &&
    row.currentApplicability === "CURRENT_CONFIRMED" && row.workingCopyStatus === "OFFICIAL_CURRENT" &&
    row.officialSourceVerified === true && row.temporaryWorkingCopy === false &&
    row.fullBookAvailable === true && row.replacementNeeded === false;
}

function readCatalog() {
  const safe = read<TeacherTree>("curriculum-final/TEACHER-LIBRARY-TREE.json");
  const rows = read<Assignment[]>(resolve(storage, "catalog/assignments.json"));
  const editions = read<Record<string, Edition>>(resolve(storage, "catalog/books.json"));
  const files = read<Record<string, FileRecord>>(resolve(storage, "catalog/files.json"));
  return { safe, rows: new Map(rows.map((row) => [row.assignmentId, row])), editions, files };
}
let catalog: ReturnType<typeof readCatalog> | undefined;
const catalogPaths = ["curriculum-final/TEACHER-LIBRARY-TREE.json",
  ...["assignments", "books", "files"].map((file) => resolve(storage, "catalog", file + ".json"))];
let version = "";
function loadCatalog() {
  const current = catalogPaths.map((path) => {
    const info = statSync(path);
    return [info.ino, info.mtimeMs, info.size].join(":");
  }).join("|");
  if (!catalog || current !== version) {
    catalog = readCatalog();
    version = current;
  }
  return catalog;
}

export function getBookForAssignment(id: string) {
  if (!validId.test(id)) return;
  const { safe, rows, editions, files } = loadCatalog();
  const publication = Object.hasOwn(safe.assignments, id) ? safe.assignments[id] : undefined;
  const row = rows.get(id);
  if (!row || !publication || !bookVisible(row) || !validId.test(publication.bookEditionId) ||
      publication.bookEditionId !== row.bookEditionId || publication.officialPdfUrl !== row.officialUrl ||
      !/^[0-9a-f]{64}$/.test(row.sha256)) return;
  const edition = editions[row.bookEditionId];
  const file = files[row.sha256];
  const canonicalPath = `catalog/files/sha256/${row.sha256.slice(0, 2)}/${row.sha256}.pdf`;
  if (!edition?.official || !file || file.path !== canonicalPath ||
      row.physicalFile !== canonicalPath || edition.file?.path !== canonicalPath ||
      edition.file.sha256 !== file.sha256 || file.pageCount !== row.pageCount || file.pageCount < 1) return;
  const root = realpathSync(storage);
  const filename = resolve(root, canonicalPath);
  try {
    if (realpathSync(filename) !== filename) return;
    const info = statSync(filename);
    if (!info.isFile() || !info.size || (file.sizeBytes && info.size !== file.sizeBytes)) return;
    return { root, filename, size: info.size, file, row, edition };
  } catch {
    return;
  }
}

export function* libraryFiles() {
  for (const id of Object.keys(loadCatalog().safe.assignments)) {
    const book = getBookForAssignment(id);
    if (book) yield book;
  }
}

function visualAvailable(settings?: VisualPilotSettings) {
  return Boolean(settings?.provider?.name === "ollama" ||
    (settings?.authorizedExternalUse && (settings.provider || settings.cachedOpenAI?.adapter)));
}

function details(book: NonNullable<ReturnType<typeof getBookForAssignment>>, _visual: boolean, profileDb?: string, publication?: TeacherTree["books"][string]) {
  const { row, edition } = book;
  const published = publication ?? loadCatalog().safe.books[row.bookEditionId];
  let units = published.units.map((unit) => ({ title: unit.title,
    id: unit.id, lessons: unit.lessons.map((lesson) => ({ id: lesson.id, title: lesson.title, page: publication?.current_status === "CURRENT_UNCONFIRMED" ? lesson.pageStart : undefined as number | undefined, groundingReady: false })) }));
  let groundingReady = false;
  const pilot = read<{ assignmentId: string; bookEditionId: string; fileSha256: string;
    lessonAliases?: Record<string, { displayTitleAr: string }> }>("textbook-grounding/pilot.json");
  if (row.assignmentId === pilot.assignmentId && row.bookEditionId === pilot.bookEditionId && row.sha256 === pilot.fileSha256) {
    try {
      const base = resolve(book.root, "catalog/lesson-spans", row.bookEditionId);
      const candidates = read<PilotLesson[]>(resolve(base, "lessons.json"));
      const repository = textbookRepository();
      const active = new Set(repository.lessons.filter(lesson => cachedLessonReady(lesson.id, visualDbPath(profileDb), repository)).map(lesson => lesson.id));
      groundingReady = active.size > 0;
      units = read<PilotUnit[]>(resolve(base, "units.json")).map((unit) => ({
        id: unit.id, title: cleanArabic(unit.titleAr),

        lessons: candidates.filter((lesson) => lesson.unitId === unit.id).map((lesson) => ({
          id: lesson.id, groundingReady: active.has(lesson.id),
          title: cleanArabic(pilot.lessonAliases?.[lesson.id]?.displayTitleAr ?? lesson.titleAr),
          page: Number.isInteger(lesson.startPdfPage) && lesson.startPdfPage >= unit.startPdfPage &&
            lesson.startPdfPage <= book.file.pageCount && lesson.endPdfPage <= unit.endPdfPage ? lesson.startPdfPage : undefined,
        })),
      }));
    } catch {
      // Browsing stays available without the optional pilot metadata.
    }
  }
  return { pageCount: book.file.pageCount, resourceType: edition.resourceType, units, groundingReady };
}

function rangeFor(header: string, size: number) {
  const match = /^bytes=(\d*)-(\d*)$/.exec(header);
  if (!match || (!match[1] && !match[2])) return;
  const start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]));
  const end = match[1] && match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
  if (start >= 0 && start <= end) return { start, end };
}

let rendering = 0;
let generatingVisual = false;
const cachedTeachers = new Set<string>();
type Options = { publicOrigin?:string; usageControl?: boolean; usageConfig?: UsageConfig; prepareMissingPacks?:(scope:Grounding)=>Promise<void>; developmentGeneration?: boolean; developmentProvider?: VisualPilotSettings; visual?: VisualPilotSettings; profileDb?: string; renderPage?: Render;
  monthlyExamLiveGenerationEnabled?: boolean;
  resolveGrounding?: (payload: unknown, allowUnreviewed: boolean) => { grounding: Grounding; pdf: string } };
async function readJson(req: IncomingMessage, limit: number) {
  let size = 0;
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    const bytes = Buffer.from(chunk);
    size += bytes.length;
    if (size > limit) throw new GenerationError("request_too_large");
    chunks.push(bytes);
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8")) as unknown;
}

async function booksHttpInternal(req: IncomingMessage, res: ServerResponse, next: () => void, authenticate: Authenticate, options: Options = {}, generationPayload?: unknown, onSend?: (status:number,value:unknown,diagnostic?:unknown)=>void) {
  const url = new URL(req.url ?? "/", "http://localhost");
  const library = url.pathname.startsWith("/api/curriculum/books/");
  const reviewCalibrationRoute=url.pathname==='/api/dev/document-review-calibration';
  const preferencesRoute=url.pathname==='/api/curriculum/preferences';
  const setup = url.pathname === "/api/curriculum/teaching-options";
  const personal = url.pathname === "/api/curriculum/my-books";
  const readinessRoute=url.pathname==="/api/grounding/readiness";
  const generation = url.pathname === "/api/grounding/generate";
  const cachedStatus = url.pathname === "/api/dev/grounding/openai-status";
  const localStatus = url.pathname === "/api/dev/grounding/local-status";
  const reviewRoute = /^\/api\/grounding\/artifacts\/([0-9a-f-]{36})\/review$/.exec(url.pathname);
  const historyRoute = /^\/api\/grounding\/artifacts\/([0-9a-f-]{36})\/history$/.exec(url.pathname);
  const documentPdfRoute = /^\/api\/grounding\/artifacts\/([0-9a-f-]{36})\/(worksheet-pdf|lesson-plan-pdf|exam-pdf)$/.exec(url.pathname);
  const artifactRoute = /^\/api\/grounding\/artifacts(?:\/([0-9a-f-]{36}))?$/.exec(url.pathname);
  if (!readinessRoute && !reviewCalibrationRoute && !preferencesRoute && !library && !setup && !personal && !generation && !artifactRoute && !reviewRoute && !historyRoute && !documentPdfRoute && !localStatus && !cachedStatus) return next();
  const send = (status: number, value: unknown, diagnostic?:unknown) => {
    onSend?.(status,value,diagnostic);
    res.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" });
    res.end(JSON.stringify(value));
  };
  const unavailable = () => send(404, { error: "book_unavailable" });
  // Tracks the last completed resolution stage so an unexpected failure can be
  // reported in development without exposing internals to the teacher.
  let resolutionTrace: BookResolutionTrace = { stage: "request_received" };
  try {
    const principal = await authenticate(req);
    if (!principal) return send(401, { error: "sign_in_required" });
    const safe = principal.catalog ?? loadCatalog().safe;
    const canUseVisual = principal.local === true && isLocal(req) && visualAvailable(options.visual);
    const developmentGeneration = isLocal(req) ? developmentGenerationCapability(principal,options.developmentGeneration===true) : undefined;
    const allowUnreviewed = canUseVisual && options.visual?.allowUnreviewed === true;
    const ownedArtifacts = () => visualArtifactStore(visualDbPath(options.profileDb));
    const sameOrigin = () => req.headers.origin === requestOrigin(req,options.publicOrigin);
    if(preferencesRoute){
      if(!principal.local||!isLocal(req))return unavailable();
      const store=teacherPreferenceStore(visualDbPath(options.profileDb),{allowDemoExamples:principal.catalog?.localDemo?.ownerId===principal.id});
      if(req.method==='GET')return send(200,store.sync(principal.id));
      if(req.method!=='POST')return unavailable();
      if(!sameOrigin())return send(403,{error:'invalid_origin'});
      if(req.headers['content-type']?.split(';')[0]!=='application/json')return send(415,{error:'invalid_request'});
      const input=await readJson(req,4096) as {id?:unknown;action?:unknown};
      if(!input||typeof input.id!=='string'||input.id.length>2000||!['disable','enable','delete','confirm','global'].includes(String(input.action)))return send(400,{error:'invalid_request'});
      try{return send(200,store.control(principal.id,input.id,input.action as PreferenceAction));}
      catch(error){if(error instanceof Error&&error.message.startsWith('preference_'))return send(409,{error:error.message});throw error;}
    }
    if (cachedStatus) {
      const settings = options.visual?.cachedOpenAI;
      if (req.method !== "GET" || !principal.local || !isLocal(req) || !settings) return unavailable();
      const id = url.searchParams.get("requestId");
      if (!id) return send(200, { configured: !!settings.adapter, authorized: options.visual?.authorizedExternalUse, models: settings.models });
      if (!/^[0-9a-f-]{36}$|^[0-9a-f]{64}$/.test(id)) return send(400, { error: "invalid_request" });
      const store = openAIPilotStore(visualDbPath(options.profileDb));
      try {
        const events = store.events(principal.id, id);
        const calls = events.filter((entry) => entry.operation !== "cache_hit");
        const hits = events.filter((entry) => entry.operation === "cache_hit");
        const sum = (numbers: (number | undefined)[]) => numbers.every((value) => value !== undefined)
          ? numbers.reduce<number>((total, value) => total + (value ?? 0), 0) : null;
        return send(200, { events, estimatedCostUsd: sum(calls.map((entry) => entry.estimatedCostUsd)),
          avoidedGroundingCalls: hits.length, avoidedInputTokens: sum(hits.map((entry) => entry.avoidedInputTokens)),
          estimatedGroundingSavingsUsd: sum(hits.map((entry) => entry.avoidedUsd)) });
      } finally { store.close(); }
    }
    if (localStatus) {
      const provider = options.visual?.provider;
      if (req.method !== "GET" || !principal.local || !isLocal(req) || provider?.name !== "ollama" || !provider.health)
        return unavailable();
      const status = await provider.health();
      const last = ownedArtifacts().list(principal.id).find((artifact) => artifact.generationMeta?.provider === "ollama");
      return send(200, { ...status, grounding: last?.generationMeta?.visualGrounding?.groundingMode ?? null, groundingModes: ["REVIEWED_TEXT_PLUS_VISUAL", "RECONSTRUCTED_TEXT_PLUS_VISUAL", "VISUAL_ONLY"],
        allowUnreviewed: options.visual?.allowUnreviewed === true });
    }
    if(reviewCalibrationRoute){
      if(req.method!=='GET'||process.env.NODE_ENV==='production'||!options.developmentGeneration||!principal.local||!isLocal(req))return unavailable();
      return send(200,ownedArtifacts().reviewCalibration(principal.id));
    }
    if(reviewRoute){
      if(process.env.NODE_ENV==='production'||!options.developmentGeneration||!principal.local||!isLocal(req))return unavailable();
      const store=ownedArtifacts();
      if(req.method==='GET'){
        const history=store.history(principal.id,reviewRoute[1]);
        return history?send(200,history):unavailable();
      }
      if(req.method!=='POST')return unavailable();
      if(!sameOrigin())return send(403,{error:'invalid_origin'});
      if(req.headers['content-type']?.split(';')[0]!=='application/json')return send(415,{error:'invalid_request'});
      const result=store.review(principal.id,reviewRoute[1],await readJson(req,16000) as Parameters<typeof store.review>[2]);
      return result?send(200,result):unavailable();
    }
    if (historyRoute) {
      if (!principal.local || !isLocal(req)) return unavailable();
      const store=ownedArtifacts();
      if(req.method==='GET') {
        const history=store.history(principal.id,historyRoute[1]);
        return history?send(200,history):unavailable();
      }
      if(req.method!=='POST') return unavailable();
      if(!sameOrigin()) return send(403,{error:'invalid_origin'});
      if(req.headers['content-type']?.split(';')[0]!=='application/json') return send(415,{error:'invalid_request'});
      const input=await readJson(req,750000) as Parameters<typeof store.historyAction>[2];
      if(!input || typeof input!=='object' || !['save','finalize','restore','duplicate'].includes(input.action)) return send(400,{error:'invalid_request'});
      try{const result=store.historyAction(principal.id,historyRoute[1],input);return result?send(200,result):unavailable();}
      catch(error){if(error instanceof QuickEditError)return send(422,{error:'quick_edit_failed',reason:error.message});throw error;}
    }
    if (documentPdfRoute) {
      if (!principal.local || !isLocal(req)) return unavailable();
      if (req.method !== "POST") return unavailable();
      if (!sameOrigin()) return send(403, { error: "invalid_origin" });
      if (req.headers["content-type"]?.split(";")[0] !== "application/json") return send(415, { error: "invalid_request" });
      const [, artifactId, kind] = documentPdfRoute;
      const documentType = kind === "worksheet-pdf" ? "worksheet" : kind === "lesson-plan-pdf" ? "lesson_plan" : "exam";
      const raw = await readJson(req, 16000);
      if (!raw || typeof raw !== "object") return send(400, { error: "invalid_request" });
      const { view, version, fingerprint } = raw as { view?: unknown; version?: unknown; fingerprint?: unknown };
      const allowedViews = documentType === "lesson_plan" ? [0] : [0, 1, 2];
      if (typeof view !== "number" || !Number.isInteger(view) || !allowedViews.includes(view)
        || typeof version !== "number" || !Number.isSafeInteger(version) || version < 1
        || typeof fingerprint !== "string" || !fingerprint) return send(400, { error: "invalid_request" });
      const artifact = ownedArtifacts().list(principal.id).find((item) => item.id === artifactId);
      if (!artifact || artifact.type !== documentType) return unavailable();
      const approved = documentType === "worksheet" ? approvedWorksheetPrint(artifact, version, fingerprint)
        : documentType === "lesson_plan" ? approvedLessonPlanPrint(artifact, version, fingerprint)
        : approvedExamPrint(artifact, version, fingerprint);
      if (!approved) return send(409, { error: "document_not_approved" });
      const pdf = documentType === "worksheet" ? await renderWorksheetPdf(artifact, view)
        : documentType === "lesson_plan" ? await renderLessonPlanPdf(artifact)
        : await renderExamPdf(artifact, view);
      if (!pdf) return send(503, { error: "pdf_renderer_busy" });
      res.writeHead(200, {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${documentType}-${artifactId}.pdf"`,
        "Cache-Control": "private, no-store",
        "Content-Length": pdf.length,
      });
      return res.end(pdf);
    }
    if (artifactRoute) {
      if (!principal.local || !isLocal(req)) return unavailable();
      if (!artifactRoute[1] && req.method === "GET") return send(200, ownedArtifacts().list(principal.id));
      if (!artifactRoute[1] || req.method !== "POST") return unavailable();
      if (!sameOrigin()) return send(403, { error: "invalid_origin" });
      if (req.headers["content-type"]?.split(";")[0] !== "application/json") return send(415, { error: "invalid_request" });
      const artifact = ownedArtifacts().update(principal.id, artifactRoute[1], await readJson(req, 750000));
      return artifact ? send(200, artifact) : unavailable();
    }
    if (setup && req.method === "GET") return send(200, setupChoices(safe));
    const shelf = getBooksForTeacher(safe, principal.teachingPairs);
    if (personal && req.method === "GET") {
      let pilot;
      try {
        const repo = textbookRepository();
        if (canTeacherAccessAssignment(shelf.tree, repo.source.assignmentId)) pilot = { ...repo.index(true), lessons: repo.index(true).lessons.filter(lesson => cachedLessonReady(lesson.id, visualDbPath(options.profileDb), repo)), visualPilot: canUseVisual };
      } catch { /* Books remain available without an installed pilot. */ }
      return send(200, { ...shelf, pilot, developmentGeneration, activeScope: principal.activeScope });
    }
    if(readinessRoute){
      if(req.method!=='POST'||!sameOrigin())return send(403,{error:'invalid_origin'});
      if(req.headers['content-type']?.split(';')[0]!=='application/json')return send(415,{error:'invalid_request'});
      const payload=await readJson(req,25000) as ({selection?:CurriculumCoordinates; task?: string;
        documentType?: string; config?: { lessonIds?: string[] }});
      resolutionTrace = { stage: "readiness_request",
        ...(payload.task ? { task: payload.task } : {}),
        ...(payload.documentType ? { documentType: payload.documentType } : {}),
        ...(payload.selection?.assignmentId ? { assignmentId: payload.selection.assignmentId } : {}),
        ...(payload.selection?.lessonId ? { lessonId: payload.selection.lessonId } : {}),
        ...(payload.config?.lessonIds ? { lessonIds: payload.config.lessonIds } : {}) };
      if(!payload?.selection?.assignmentId||!canTeacherAccessAssignment(shelf.tree,payload.selection.assignmentId,payload.selection))return unavailable();
      const dev=!!developmentGeneration&&developmentSelectionAllowed(developmentGeneration,payload.selection,principal.id);
      // Resolve assignment and bookEditionId from payload to create the correct repository
      const selection = payload?.selection;
      let repo;
      if (!dev) {
        const assignmentId = selection?.assignmentId;
        if (!assignmentId) return unavailable();
        let resolved;
        try {
          resolved = resolveAssignmentBookEdition(safe.assignments, assignmentId);
        } catch {
          traceBookResolution({ stage: "readiness_assignment_missing", assignmentId, reason: "assignment_has_no_book_edition" });
          return unavailable();
        }
        resolutionTrace = { stage: "readiness_assignment", assignmentId,
          bookEditionId: resolved.bookEditionId,
          ...(selection?.lessonId ? { lessonId: selection.lessonId } : {}),
          ...(payload?.task ? { task: payload.task } : {}) };
        const repositoryFor = payload?.task === 'worksheet' || payload?.task === 'lesson_plan'
          ? worksheetTextbookRepository : makeTextbookRepository;
        repo = repositoryFor({ assignmentId, bookEditionId: resolved.bookEditionId, lessonId: selection?.lessonId });
      }
      // allowUnreviewed here only resolves source metadata for diagnostics, never execution.
      const scope=dev?developmentGrounding(payload,principal,true):resolveVisualGrounding(payload,true,repo);
      resolutionTrace = { ...resolutionTrace, stage: "readiness_grounding_resolved",
        bookEditionId: scope.provenance.bookEditionId, lessonId: scope.provenance.lessonIds?.[0] };
      traceBookResolution(resolutionTrace);
      const result=inspectGenerationReadiness(scope,visualDbPath(options.profileDb),{developmentOverride:dev,reviewed:id=>repo!.getLessonReviewReadiness(id).lessonGroundingReady});
      const preparationSettings=options.developmentProvider??options.visual;
      return send(200,{ready:result.ready,lessons:result.lessons,...(dev&&preparationSettings?.authorizedExternalUse&&preparationSettings.cachedOpenAI?.adapter&&result.lessons.every(l=>["READY","MISSING_GROUNDING_PACK"].includes(l.status))?{canPrepare:true}:{})});
    }
    if (generation && req.method === "POST") {
      if (req.headers["content-type"]?.split(";")[0] !== "application/json") return send(415, { error: "invalid_request" });
      const payload = (generationPayload ?? await readJson(req, 25000)) as ({ selection?: CurriculumCoordinates; config?: { lessonIds?: string[] } } & {
        task?: string; documentType?: "worksheet" | "lesson_plan" | "monthly_exam" | "daily_exam" | "daily_exam_2" | "final_exam" | "midterm_exam";
      }) | null;
      resolutionTrace = { stage: "generation_request",
        ...(payload?.task ? { task: payload.task } : {}),
        ...(payload?.documentType ? { documentType: payload.documentType } : {}),
        ...(payload?.selection?.assignmentId ? { assignmentId: payload.selection.assignmentId } : {}),
        ...(payload?.selection?.lessonId ? { lessonId: payload.selection.lessonId } : {}),
        ...(payload?.config?.lessonIds ? { lessonIds: payload.config.lessonIds } : {}) };
      if (developmentGeneration && payload?.selection&&developmentSelectionAllowed(developmentGeneration,payload.selection,principal.id)) {
        if (!canTeacherAccessAssignment(shelf.tree,payload.selection.assignmentId!,payload.selection)) return unavailable();
        if (!sameOrigin()) return send(403,{error:'invalid_origin'});
        const grounding=developmentGrounding(payload,principal,true);
        schoolPolicyForScope(grounding);
        grounding.provenance.requestId=createHash('sha256').update(canonical([grounding.provenance.requestId,cachedGenerationEvidenceVersion])).digest('hex');
        const settings=options.developmentProvider??options.visual;
        const examRequest=!!payload.documentType&&isSchoolAssessment(payload.documentType);
        const generationProvider=examRequest?examGenerationProvider(settings):settings?.cachedOpenAI;
        if(!generationProvider?.adapter)throw new GenerationError('provider_unconfigured');
        if(!settings?.authorizedExternalUse)throw new GenerationError('external_use_not_authorized');
        {
          const inspected=inspectGenerationReadiness(grounding,visualDbPath(options.profileDb),{developmentOverride:true});
          if(inspected.lessons.some(l=>!['READY','MISSING_GROUNDING_PACK'].includes(l.status)))throw new GenerationError('invalid_grounding_pack');
          if(!inspected.ready){
            if(options.prepareMissingPacks)await options.prepareMissingPacks(grounding);
            else await prepareDevelopmentLessonPacks(grounding,principal,settings,options.profileDb);
          }
        }
        const cachedPackKeys=developmentPackKeys(grounding,visualDbPath(options.profileDb));
        const store=openAIPilotStore(visualDbPath(options.profileDb));
        try {
          let monthlyExamPlan;
          // Every school-assessment subtype (daily/monthly/daily-2/final) is
          // generated by the same assessment engine; the concrete type only
          // changes the marks policy and the document title. The monthly
          // canary flag gates monthly exams only, never the other subtypes.
          if(examRequest){
            const packs=Object.values(cachedPackKeys).map(key=>JSON.parse(store.read(key)!.payload!) as LessonGroundingPack);
            monthlyExamPlan=planMonthlyExamLiveRouteFromScope({scope:grounding,packs,model:generationProvider.models.generation,enabled:true,readiness:id=>({lessonGroundingReady:true,sourcePages:grounding.lessons.find(l=>l.id===id)?.pages})});
            if(monthlyExamPlan.status!=='READY')throw new GenerationError('invalid_output',{path:'gates.plan',validator:'monthly_exam_plan',expected:'READY',actual:monthlyExamPlan.blockers.join('; ')});
          }
          const generated=await generateCachedOpenAI(grounding,'',{pages:36,images:36,chars:24000},generationProvider.models,generationProvider.adapter,store,principal.id,{cachedPackKeys,monthlyExamPlan,singleGenerationAttempt:true,legacyWorksheetPilotQuality:false,normalizeEvidencePages:true,targetedEvidenceRepair:true,maxEvidenceRepairs:5});
          const artifact=withSchoolAssessment(generated,grounding);
          ownedArtifacts().record({requestId:grounding.provenance.requestId,teacherId:principal.id,task:artifact.type,bookEditionId:developmentGeneration.bookEditionId,lessonIds:artifact.scope.lessonIds,pageCount:grounding.pages.length,groundingMode:'VALIDATED_CACHED_PACK',provider:'openai',model:generationProvider.models.generation,requestedAt:artifact.createdAt,durationMs:0,status:'completed',modelCalls:1},artifact);
          return send(200,artifact);
        } finally {store.close();}
      }
      const monthlyEnabled = options.monthlyExamLiveGenerationEnabled ?? monthlyExamLiveGenerationEnabled;
      const requestedDocumentType = payload ? resolveLiveDocumentType(payload as never) : undefined;
      if (requestedDocumentType === "monthly_exam" && !monthlyEnabled)
        throw new GenerationError("monthly_exam_disabled");
      // A bare exam is ambiguous: only an explicit documentType may select a
      // live assessment route. Never infer monthly_exam from task="exam".
      if (payload?.task === "exam" && requestedDocumentType === undefined)
        throw new GenerationError("unsupported_document_type");
      // Lesson Plan requires explicit documentType="lesson_plan" with task="lesson_plan"
      if (payload?.task === "lesson_plan" && requestedDocumentType !== "lesson_plan")
        throw new GenerationError("unsupported_document_type");
      const selection = payload?.selection;
      if (!selection?.assignmentId || !canTeacherAccessAssignment(shelf.tree, selection.assignmentId, selection))
        return unavailable();
      const settings = options.visual;
      if (!settings) throw new GenerationError("provider_unconfigured");
      if (!principal.local || !isLocal(req)) return unavailable();
      if (!sameOrigin()) return send(403, { error: "invalid_origin" });
      if (settings.cachedOpenAI) {
        const examRequest = requestedDocumentType !== undefined && isSchoolAssessment(requestedDocumentType);
        const selectedProvider = examRequest ? examGenerationProvider(settings) : settings.cachedOpenAI;
        const adapter = selectedProvider?.adapter;
        const models = selectedProvider?.models;
        if (!adapter || !models) throw new GenerationError("provider_unconfigured");
        if (!settings.authorizedExternalUse) throw new GenerationError("external_use_not_authorized");
        const token = req.headers["x-generation-request-id"];
        if (typeof token !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(token))
          return send(400, { error: "invalid_request" });
        const requestId = createHash("sha256").update(canonical([principal.id, token])).digest("hex");
        const fingerprint = createHash("sha256").update(canonical({ teacher: principal.id, payload })).digest("hex");
        const store = openAIPilotStore(visualDbPath(options.profileDb));
        try {
          const claim = store.claimLogical(principal.id, token, fingerprint);
          if (claim.status === "CONFLICT") return send(409, { error: "GENERATION_REQUEST_ID_CONFLICT" });
          if (claim.status === "IN_PROGRESS") return send(409, { error: "REQUEST_ALREADY_IN_PROGRESS" });
          if (claim.status === "COMPLETED") {
            const previous = claim.artifact_id ? ownedArtifacts().list(principal.id).find((entry) => entry.id === claim.artifact_id) : undefined;
            if (previous) return send(200, previous);
          }
          if (claim.status === "FAILED") return send(409, { error: "REPLACEMENT_ID_REQUIRED" });
          if (cachedTeachers.has(principal.id) || cachedTeachers.size >= 3) {
            store.abandonLogical(principal.id, token);
            return send(429, { error: "backend_busy" });
          }
          cachedTeachers.add(principal.id);
          try {
          const startedAt = new Date().toISOString();
          const started = performance.now();
          // Resolve assignment and bookEditionId from payload to create the correct repository
          if (!selection?.assignmentId) throw new GenerationError("invalid_request");
          let resolvedIdentity;
          try {
            resolvedIdentity = resolveAssignmentBookEdition(safe.assignments, selection.assignmentId);
          } catch {
            traceBookResolution({ stage: "generation_assignment_missing", assignmentId: selection.assignmentId,
              ...(selection.lessonId ? { lessonId: selection.lessonId } : {}),
              ...(payload?.task ? { task: payload.task } : {}), reason: "assignment_has_no_book_edition" });
            throw new GenerationError("source_missing");
          }
          const { bookEditionId: resolvedBookEditionId } = resolvedIdentity;
          resolutionTrace = { stage: "generation_assignment", assignmentId: selection.assignmentId,
            bookEditionId: resolvedBookEditionId,
            ...(selection.lessonId ? { lessonId: selection.lessonId } : {}),
            ...(payload?.task ? { task: payload.task } : {}),
            ...(payload?.documentType ? { documentType: payload.documentType } : {}) };
          const repositoryFor = payload?.task === 'worksheet' || payload?.task === 'lesson_plan'
            ? worksheetTextbookRepository : makeTextbookRepository;
          const repository = options.resolveGrounding ? undefined
            : repositoryFor({ assignmentId: selection.assignmentId, bookEditionId: resolvedBookEditionId, lessonId: selection.lessonId });
          const resolved = options.resolveGrounding ? options.resolveGrounding(payload, allowUnreviewed) : (() => {
            const repo = repository || textbookRepository();
            return { grounding: resolveVisualGrounding(payload, true, repo), pdf: repo.pdf };
          })();
          const { grounding } = resolved;
          resolutionTrace = { ...resolutionTrace, stage: "generation_grounding_resolved",
            bookEditionId: grounding.provenance.bookEditionId,
            ...(grounding.provenance.lessonIds?.[0] ? { lessonId: grounding.provenance.lessonIds[0] } : {}) };
          traceBookResolution(resolutionTrace);
          if (requestId) grounding.provenance.requestId = requestId;
            const documentType = monthlyExamDocumentFromScope(grounding);
            if (documentType === "monthly_exam") {
              assertMonthlyExamLiveRouteAllowed(grounding, monthlyEnabled);
              // Monthly exams reuse the existing guarded provider path, but a
              // valid cached GroundingPack is mandatory for EVERY selected
              // lesson: no Terra regeneration. cachedLessonPackKeys enforces
              // the per-lesson source gate and pack identity, so a real
              // multi-lesson exam is grounded by the union of these packs.
              const cachedPackKeys = cachedLessonPackKeys(grounding, visualDbPath(options.profileDb));
              const packs = Object.values(cachedPackKeys).map((key) => {
                const row = store.read(key);
                if (row?.status !== "VALID" || !row.payload) throw new GenerationError("grounding_pack_missing");
                return JSON.parse(row.payload) as LessonGroundingPack;
              });
              const monthlyModels = { ...models };
              const plan = planMonthlyExamLiveRouteFromScope({
                scope: grounding,
                packs,
                model: monthlyModels.generation,
                ...(grounding.context.units.find((unit) => unit.id === grounding.context.input.selection.unitId)
                  ? { unitLabelAr: grounding.context.units.find((unit) => unit.id === grounding.context.input.selection.unitId)!.titleAr }
                  : {}),
                enabled: monthlyEnabled,
              });
              if (plan.status !== "READY") {
                throw new GenerationError(plan.blockers[0] ?? "invalid_output", {
                  path: "monthly_exam_live_route",
                  validator: "monthly_exam_live_route_dry_run",
                  expected: "READY",
                  actual: plan.blockers.join(",") || plan.status,
                });
              }
              const artifact = await generateCachedOpenAI(grounding, resolved.pdf, settings.limits, monthlyModels, adapter, store, principal.id,
                { render: options.renderPage, cachedPackKeys, singleGenerationAttempt: true, useAssessmentEngine: false,
                  monthlyExamPlan: plan });
              const completed = withSchoolAssessment({ ...artifact, schoolName: principal.school ?? "" }, grounding);
              const meta = completed.generationMeta!;
              const { bookEditionId, lessonIds, physicalPages, groundingMode } = grounding.provenance;
              ownedArtifacts().record({ requestId: grounding.provenance.requestId, teacherId: principal.id, task: completed.type,
                bookEditionId, lessonIds, pageCount: physicalPages.length, groundingMode, provider: "openai",
                model: meta.model!, requestedAt: startedAt, durationMs: Math.round(performance.now() - started), status: "completed",
                modelCalls: store.events(principal.id, grounding.provenance.requestId).filter((entry) => entry.operation !== "cache_hit").length }, completed);
              store.finishLogical(principal.id, token, completed.id);
              return send(200, completed);
            }
            if(documentType&&isSchoolAssessment(documentType)){
              schoolPolicyForScope(grounding);
              const cachedPackKeys=cachedLessonPackKeys(grounding,visualDbPath(options.profileDb));
              // Non-monthly school assessments (daily/daily-2/final) share the
              // same assessment engine; the monthly canary gates only monthly.
              const packs=Object.values(cachedPackKeys).map(key=>{
                const row=store.read(key);
                if(row?.status!=='VALID'||!row.payload)throw new GenerationError('grounding_pack_missing');
                return JSON.parse(row.payload) as LessonGroundingPack;
              });
              const assessmentModels={...models};
              const assessmentPlan=planMonthlyExamLiveRouteFromScope({scope:grounding,packs,model:assessmentModels.generation,enabled:true});
              if(assessmentPlan.status!=='READY')throw new GenerationError(assessmentPlan.blockers[0]??'invalid_output',{path:'school_assessment_live_route',validator:'school_assessment_live_route_dry_run',expected:'READY',actual:assessmentPlan.blockers.join(',')||assessmentPlan.status});
              const generated=await generateCachedOpenAI(grounding,resolved.pdf,settings.limits,assessmentModels,adapter,store,principal.id,
                {cachedPackKeys,singleGenerationAttempt:true,legacyWorksheetPilotQuality:false,normalizeEvidencePages:true,targetedEvidenceRepair:true,maxEvidenceRepairs:2,monthlyExamPlan:assessmentPlan});
              const artifact=withSchoolAssessment({...generated,schoolName:principal.school??''},grounding);
              ownedArtifacts().record({requestId:grounding.provenance.requestId,teacherId:principal.id,task:artifact.type,bookEditionId:grounding.provenance.bookEditionId,
                lessonIds:artifact.scope.lessonIds,pageCount:grounding.pages.length,groundingMode:'VALIDATED_CACHED_PACK',provider:'openai',model:artifact.generationMeta!.model!,requestedAt:artifact.createdAt,durationMs:0,status:'completed',modelCalls:store.events(principal.id,grounding.provenance.requestId).filter(e=>e.operation!=='cache_hit').length},artifact);
              store.finishLogical(principal.id,token,artifact.id);return send(200,artifact);
            }
            const lessonPlan = documentType === "lesson_plan" && grounding.context.task === "lesson_plan";
            if (documentType !== "worksheet" && !lessonPlan) throw new GenerationError("unsupported_document_type");
            resolutionTrace = { ...resolutionTrace, stage: "generation_document_type_resolved",
              ...(documentType ? { documentType } : {}) };
            traceBookResolution(resolutionTrace);
            const cachedPackKeys = options.resolveGrounding ? undefined : cachedLessonPackKeys(grounding, visualDbPath(options.profileDb));
            resolutionTrace = { ...resolutionTrace, stage: "generation_cached_packs_ready",
              ...(cachedPackKeys ? { packs: Object.keys(cachedPackKeys).length } : {}) };
            traceBookResolution(resolutionTrace);
            const artifact = await generateCachedOpenAI(grounding, resolved.pdf, settings.limits, models, adapter, store, principal.id,
              { render: options.renderPage, cachedPackKeys, singleGenerationAttempt: !options.resolveGrounding,
                useAssessmentEngine: !lessonPlan && !options.resolveGrounding });
            traceBookResolution({ ...resolutionTrace, stage: "generation_completed",
              ...(artifact.generationMeta?.model ? { model: artifact.generationMeta.model } : {}) });
            const completed = { ...artifact, schoolName: principal.school ?? "" };
            const meta = completed.generationMeta!;
            const { bookEditionId, lessonIds, physicalPages, groundingMode } = grounding.provenance;
            ownedArtifacts().record({ requestId: grounding.provenance.requestId, teacherId: principal.id, task: completed.type,
              bookEditionId, lessonIds, pageCount: physicalPages.length, groundingMode, provider: "openai",
              model: meta.model!, requestedAt: startedAt, durationMs: Math.round(performance.now() - started), status: "completed",
              modelCalls: store.events(principal.id, grounding.provenance.requestId).filter((entry) => entry.operation !== "cache_hit").length }, completed);
            store.finishLogical(principal.id, token, completed.id);
            return send(200, completed);
          } catch (error) { store.finishLogical(principal.id, token); throw error; }
          finally { cachedTeachers.delete(principal.id); }
        } finally { store.close(); }
      }
      if((requestedDocumentType&&isSchoolAssessment(requestedDocumentType)&&requestedDocumentType!=='monthly_exam')||((payload as {config?:{lessonIds?:string[]}})?.config?.lessonIds?.length??0)>1)
        throw new GenerationError('cached_grounding_pack_missing');
      if (!settings.provider) throw new GenerationError("provider_unconfigured");
      if (settings.provider.name !== "ollama" && !settings.authorizedExternalUse) throw new GenerationError("external_use_not_authorized");
      if (generatingVisual) return send(429, { error: "backend_busy" });
      generatingVisual = true;
      try {
        const repository = textbookRepository();
        const grounding = resolveVisualGrounding(payload, allowUnreviewed, repository);
        const { requestId, bookEditionId, lessonIds, physicalPages, groundingMode } = grounding.provenance;
        const { name: provider, model } = settings.provider;
        const requestedAt = new Date().toISOString();
        const start = performance.now();
        const usage: ModelUsage = {};
        const stats: VisualRunStats = {};
        let modelCalls = 0;
        const received = (value: ModelUsage) => {
          for (const key of ["inputTokens", "outputTokens", "cost", "modelLoadMs", "modelGenerationMs", "modelTotalMs"] as const)
            if (value[key] !== undefined) usage[key] = (usage[key] ?? 0) + value[key];
        };
        const adapter = { ...settings.provider, generate: (...args: Parameters<typeof settings.provider.generate>) => {
          modelCalls++;
          return settings.provider!.generate(...args);
        } };
        const log = (status: string, artifact?: Awaited<ReturnType<typeof generateVisualArtifact>>) => ownedArtifacts().record({
          requestId, teacherId: principal.id, task: grounding.context.task, bookEditionId, lessonIds, pageCount: physicalPages.length,
          groundingMode, provider, model, requestedAt, durationMs: Math.round(performance.now() - start), status, modelCalls,
          inputTokens: usage.inputTokens, outputTokens: usage.outputTokens, providerReportedCost: usage.cost, modelLoadMs: usage.modelLoadMs, modelGenerationMs: usage.modelGenerationMs,
          modelTotalMs: usage.modelTotalMs, ...stats,
        }, artifact);
        let artifact;
        try {
          await settings.provider.health?.();
          artifact = await generateVisualArtifact(grounding, adapter, settings.limits, received, repository, { stats });
        } catch (error) {
          log(error instanceof GenerationError ? error.code : "model_error");
          throw error;
        }
        const completed = { ...artifact, schoolName: principal.school ?? "" };
        log("completed", completed);
        return send(200, completed);
      } finally {
        generatingVisual = false;
      }
    }
    const match = /^\/api\/curriculum\/books\/([a-zA-Z0-9-]+)\/(details|pdf|cover|page)$/.exec(url.pathname);
    if (!match || !["GET", "HEAD"].includes(req.method ?? "")) return unavailable();
    const [, id, action] = match;
    if (!canTeacherAccessAssignment(shelf.tree, id)) return unavailable();
    let book = getBookForAssignment(id);
    const archivalPreview = !book && principal.local && isLocal(req) && principal.catalog?.localDemo?.ownerId === principal.id;
    if (archivalPreview) {
      const demo = demoTeacherCatalog(readTeacherCatalog());
      if (demo.row.assignmentId === id || demo.practical.id === id) {
        const base = read<Assignment[]>("curriculum-data/catalog/assignments.json").find(r => r.assignmentId === demo.row.assignmentId)!;
        const row = id===demo.practical.id?{...base,assignmentId:id,subjectId:demo.practical.subjectId}:base;
        const root = realpathSync("curriculum-data");
        const filename = resolve(root, demo.book.file.path);
        book = { root, filename, size: statSync(filename).size, file: demo.book.file,
          row: { ...row, sha256: demo.book.file.sha256, pageCount: demo.book.file.pageCount },
          edition: { official: true, resourceType: "student_textbook", file: demo.book.file } };
      }
    }
    if (!book) return unavailable();
    res.setHeader("X-Content-Type-Options", "nosniff");
    if (action === "details") return send(200, details(book, allowUnreviewed, options.profileDb, safe.books[book.row.bookEditionId]));
    if (action === "cover" && archivalPreview) {
      const { stdout } = await execute("pdftoppm", ["-f", "1", "-l", "1", "-singlefile", "-scale-to", "400", "-png", book.filename], { encoding: "buffer", maxBuffer: 2 * 1024 * 1024, timeout: 15000 });
      res.writeHead(200, { "Content-Type": "image/png", "Cache-Control": "private, no-store" });
      return res.end(req.method === "HEAD" ? undefined : stdout);
    }
    if (action === "cover") {
      const path = coverPath(book.root, book.file.sha256);
      let cover: Buffer;
      try { cover = readFileSync(path); } catch { return unavailable(); }
      res.writeHead(200, { "Content-Type": "image/webp", "Cache-Control": "private, no-store" });
      return res.end(req.method === "HEAD" ? undefined : cover);
    }
    if (action === "page") {
      const page = Number(url.searchParams.get("number"));
      if (!Number.isInteger(page) || page < 1 || page > book.file.pageCount) return unavailable();
      if (rendering >= 3) return send(503, { error: "reader_busy" });
      rendering++;
      try {
        const { stdout } = await execute("pdftoppm", ["-f", String(page), "-l", String(page), "-singlefile",
          "-scale-to", "1800", "-png", book.filename], { encoding: "buffer", maxBuffer: 12 * 1024 * 1024, timeout: 15000 });
        res.writeHead(200, { "Content-Type": "image/png", "Cache-Control": "private, no-store" });
        return res.end(req.method === "HEAD" ? undefined : stdout);
      } finally {
        rendering--;
      }
    }
    const range = req.headers.range ? rangeFor(req.headers.range, book.size) : undefined;
    if (req.headers.range && !range) {
      res.writeHead(416, { "Content-Range": `bytes */${book.size}` });
      return res.end();
    }
    res.writeHead(range ? 206 : 200, {
      "Content-Type": "application/pdf", "Content-Disposition": "inline", "Accept-Ranges": "bytes",
      "Cache-Control": "private, no-store", "Content-Length": range ? range.end - range.start + 1 : book.size,
      ...(range && { "Content-Range": `bytes ${range.start}-${range.end}/${book.size}` }),
    });
    if (req.method === "HEAD") return res.end();
    await pipeline(createReadStream(book.filename, range), res);
  } catch (error) {
    if (!res.headersSent && error instanceof GenerationError) {
      // Development diagnostic: name the failing request stage and validator so
      // a 400/422 on readiness or generate is never a bare status code.
      traceBookResolution({ ...resolutionTrace, stage: "request_failed", code: error.code,
        ...(error.diagnostic ? { validator: error.diagnostic.validator, path: error.diagnostic.path } : {}) });
      send(({ assessment_not_available: 403, document_history_conflict: 409, invalid_request: 400, request_too_large: 413, provider_unconfigured: 503, external_use_not_authorized: 403,
      provider_rate_limited: 429, provider_temporarily_unavailable: 503, invalid_grounding_pack: 502,
      suspect_grounding_pack: 422, unsupported_evidence: 502, unsupported_notation: 502, low_confidence: 422, source_render_failed: 503, ollama_unreachable: 503, ollama_model_missing: 503, ollama_model_not_vision: 503,
      ollama_version_unsupported: 503, ollama_remote_model: 503, ollama_invalid_config: 503, model_error: 502, invalid_output: 502,
      invalid_assessment_quality: 422, invalid_document_structure: 422, ai_timeout: 504,
      OUTPUT_LIMIT_EXCEEDED: 422, monthly_exam_disabled: 403, unsupported_document_type: 400,
      MULTI_LESSON_MONTHLY_EXAM_NOT_YET_ENABLED: 422, cached_grounding_pack_missing: 422 } as Record<string, number>)[error.code] ?? 422,
      { error: error.code,
        ...(error.diagnostic?.validator.startsWith("monthly_exam_") ? { diagnostic: error.diagnostic } : {}) },error.diagnostic);
    }
    else if (!res.headersSent && error instanceof SyntaxError) send(400, { error: "invalid_request" });
    else if (!res.headersSent) {
      traceBookResolution({ ...resolutionTrace, stage: "unhandled_error",
        reason: error instanceof Error ? (error.name + ": " + error.message).slice(0, 300) : "unknown_error" });
      send(503, { error: "book_unavailable" });
    }
    else if (!res.destroyed) res.destroy();
  }
}

/** Account/usage boundary around the unchanged source-resolution and generation pipeline. */
export async function booksHttp(req:IncomingMessage,res:ServerResponse,next:()=>void,authenticate:Authenticate,options:Options={}) {
  if(!options.usageControl || new URL(req.url??'/', 'http://localhost').pathname!=='/api/grounding/generate' || req.method!=='POST')
    return booksHttpInternal(req,res,next,authenticate,options);
  let store:ReturnType<typeof usageStore>|undefined;
  let owned=false,teacher='',token='',diagnosticStartedAt='',diagnosticTask='unknown',diagnosticDocumentType:string|undefined,diagnosticRecorded=false;
  const reply=(status:number,value:unknown)=>{res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(value));};
  const recordDiagnostic=(outcome:'succeeded'|'failed',failureReason?:string,validationReason?:string,artifactId?:string)=>{
    if(!store||!teacher||!token||!diagnosticStartedAt||diagnosticRecorded)return;
    try{store.recordDiagnostic(teacher,{requestId:token,task:diagnosticTask,documentType:diagnosticDocumentType,startedAt:diagnosticStartedAt,outcome,
      ...(failureReason?{failureReason}:{}),...(validationReason?{validationReason}:{}),
      ...(failureReason?{userMessage:failureMessage[failureReason]??'تعذر إنشاء المستند الآن. حاول مرة أخرى.'}:{}),...(artifactId?{artifactId}:{})});diagnosticRecorded=true;}catch{/* Diagnostics must not interrupt a teacher request. */}
  };
  try {
    const principal=await authenticate(req);if(!principal)return reply(401,{error:'sign_in_required'});
    teacher=principal.id;
    if(req.headers.origin !== requestOrigin(req,options.publicOrigin))return reply(403,{error:'invalid_origin'});
    if(req.headers['content-type']?.split(';')[0]!=='application/json')return reply(415,{error:'invalid_request'});
    const header=req.headers['x-generation-request-id'];
    if(typeof header!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(header))return reply(400,{error:'invalid_request'});
    token=header;
    const db=openProfileDb(options.profileDb??defaultProfileDb);
    try {if(!db.getCurrentTeacherProfile({id:teacher})?.account.setup.completed)return reply(403,{error:'TEACHER_ACCOUNT_INCOMPLETE'});}finally{db.close();}
    const payload=await readJson(req,25000);
    if(!payload||typeof payload!=='object')return reply(400,{error:'invalid_request'});
    const generationPayload=payload as {task?:unknown;documentType?:unknown};
    diagnosticTask=typeof generationPayload.task==='string'?generationPayload.task:'unknown';
    diagnosticDocumentType=typeof generationPayload.documentType==='string'?generationPayload.documentType:undefined;
    diagnosticStartedAt=new Date().toISOString();
    store=usageStore(options.profileDb??defaultProfileDb,options.usageConfig??usageConfig());
    const previous=store.begin(teacher,token,createHash('sha256').update(canonical(payload)).digest('hex'));
    if(previous)return reply(200,previous);
    owned=true;
    const guarded=(settings:VisualPilotSettings|undefined):VisualPilotSettings|undefined=>{
      if(!settings)return settings;
      if(settings.provider&&settings.provider.name!=='ollama')throw new GenerationError('PILOT_COST_ESTIMATE_UNAVAILABLE');
      return {...settings,cachedOpenAI:settings.cachedOpenAI?{...settings.cachedOpenAI,adapter:settings.cachedOpenAI.adapter&&teacherCostAdapter(settings.cachedOpenAI.adapter,store!,teacher,token,settings.cachedOpenAI.models.grounding)}:undefined};
    };
    await booksHttpInternal(req,res,next,async()=>principal,{...options,visual:guarded(options.visual),developmentProvider:guarded(options.developmentProvider)},payload,(status,value,diagnostic)=>{
      if(status===429&&value&&typeof value==='object'&&'error' in value&&value.error==='backend_busy') {
        if(store!.releaseNoWork(teacher,token))owned=false;
      }
      if(status===200&&value&&typeof value==='object'&&'id' in value){store!.finish(teacher,token,value as Artifact);recordDiagnostic('succeeded',undefined,undefined,String(value.id));}
      else if(value&&typeof value==='object'&&'error' in value){
        const code=typeof value.error==='string'?value.error:'backend_unavailable';
        const validator=diagnostic&&typeof diagnostic==='object'&&'validator' in diagnostic&&typeof diagnostic.validator==='string'?diagnostic.validator:undefined;
        recordDiagnostic('failed',code,validator);
      }
    });
  } catch(error) {
    const code=error instanceof GenerationError?error.code:'backend_unavailable';
    if(!diagnosticRecorded&&!['REQUEST_ALREADY_IN_PROGRESS','REQUEST_ALREADY_COMPLETED','GENERATION_REQUEST_ID_CONFLICT'].includes(code))recordDiagnostic('failed',code,error instanceof GenerationError?error.diagnostic?.validator:undefined);
    if(!res.headersSent)reply(code==='sign_in_required'?401:code==='invalid_request'?400:code.startsWith('TEACHER_')?403:409,{error:code});
  } finally {
    try{if(owned)store?.finish(teacher,token);}finally{store?.close();}
  }
}
