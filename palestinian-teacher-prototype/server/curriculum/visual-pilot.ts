import {runGenerationQuality} from '../../src/lib/generation-quality.ts';
import { execFile } from "node:child_process";
import { mkdir, mkdtemp, rm, stat } from "node:fs/promises";
import { join, resolve } from "node:path";
import { promisify } from "node:util";
import { cleanArabic } from "../../src/data/teacher-curriculum.ts";
import { GenerationError, type GenerationInput } from "../../src/lib/generation-contract.ts";
import type { Artifact, VisualGroundingProvenance } from "../../src/types.ts";
import { openAIModels, openAIResponses, type OpenAIModels, type ResponsesAdapter } from "../openai-responses.ts";
import { nvidiaGeneration } from "../nvidia-generation.ts";
import { nvidiaGenerationModel } from "../nvidia-model.ts";
import { ollamaVisualProvider } from "../ollama-provider.ts";
import { validateDocument } from "../service.ts";
import { realVisualProvider, type AIProvider, type ModelUsage, type VisualModelInput } from "../visual-provider.ts";
import { visualDbPath } from "../local/visual-artifacts.ts";
import { readReconstruction } from "./reconstruction-dev.ts";
import { pageApproved, sourceHash } from "./text-review.ts";
import { buildTextbookContext, textbookRepository } from "./textbook.ts";

type PageIdentity = VisualGroundingProvenance["pages"][number];
export type PageSource = PageIdentity & { text?: string; bookEditionId: string; pdfSha256: string };
export type VisualPage = PageSource & { imagePath: string };
export type Limits = { pages: number; images: number; chars: number };
type Repository = ReturnType<typeof textbookRepository>;
export type Render = (pdf: string, page: number, folder: string) => Promise<string>;

const execute = promisify(execFile);
const maxImageBytes = 4 * 1024 * 1024;
export const defaultLimits: Limits = { pages: 12, images: 12, chars: 24000 };
const fail = (code: string): never => { throw new GenerationError(code); };

export type VisualPilotSettings = {
  provider?: AIProvider; cachedOpenAI?: {
    models: OpenAIModels; adapter?: ResponsesAdapter;
    /** Exams always generate through OpenAI, even when DEFAULT_GENERATION_PROVIDER=nvidia. */
    examModels?: OpenAIModels; examAdapter?: ResponsesAdapter;
  };
  allowUnreviewed: boolean; authorizedExternalUse: boolean; limits: Limits;
};
export function visualPilotSettings(env: Record<string, string | undefined>, development: boolean, fixture: boolean): VisualPilotSettings | undefined {
  const localOllama = env.AI_PROVIDER === "ollama";
  const cached = env.AI_PROVIDER === "openai";
  // New: explicit generation provider selection. "nvidia" uses the free NVIDIA
  // Nemotron model for generation; "openai" uses the OpenAI cached-grounding
  // provider (Luna/Terra). Defaults to "openai" for backward compatibility.
  const generationProvider = (env.DEFAULT_GENERATION_PROVIDER ?? "openai").toLowerCase();
  const useNvidiaGeneration = generationProvider === "nvidia";
  // Local development may use any explicitly selected provider. Outside
  // development only the server-keyed cached OpenAI route stays available, so
  // the real beta deployment keeps working while local Ollama/real modes do not.
  if (!development && !cached) return;
  if (fixture || env.E2E_MOCK_ONLY === "1") return;
  if (!localOllama && !cached && env.AI_PROVIDER !== "real") return;
  const key = env.OPENAI_API_KEY?.trim();
  const nvidiaKey = env.NVIDIA_API_KEY?.trim();
  // The pilot ledger caps cumulative reserved spend across providers.
  const pilotBudgetMicroUsd = (() => {
    const value = Number(env.OPENAI_PILOT_BUDGET_MICROUSD ?? 1_000_000);
    if (!Number.isSafeInteger(value) || value < 1 || value > 1_000_000_000) throw new Error("Invalid OPENAI_PILOT_BUDGET_MICROUSD");
    return value;
  })();
  // Provider budget reservations must settle in the same ledger as usage,
  // artifacts and diagnostics. Defaulting to `visualDbPath()` would silently
  // split accounting into `data/teacher-platform.sqlite3` whenever the app
  // runs against another teacher database.
  const ledgerPath = visualDbPath(env.LOCAL_TEACHER_DB?.trim() || undefined);
  const openAI = key ? openAIResponses(key, undefined, { path: ledgerPath, limitMicroUsd: pilotBudgetMicroUsd }) : undefined;
  // NVIDIA adapter is created when generation provider is NVIDIA (not just in development).
  const nvidiaAdapter = useNvidiaGeneration && nvidiaKey ? nvidiaGeneration(nvidiaKey, undefined, ledgerPath) : undefined;
  const models = openAIModels(env);
  // When NVIDIA is the selected generation provider, override the generation
  // and fallback models to the NVIDIA model. Grounding stays on Terra. Every
  // document type, Lesson Plan included, follows this same global selection.
  const effectiveModels = useNvidiaGeneration
    ? { ...models, generation: nvidiaGenerationModel, fallback: nvidiaGenerationModel }
    : models;
  const adapter: ResponsesAdapter | undefined = useNvidiaGeneration ? async (call, measured) => {
    const selected = call.model === nvidiaGenerationModel ? nvidiaAdapter : openAI;
    if (!selected) throw new GenerationError("provider_unconfigured");
    return selected(call, measured);
  } : openAI;
  const authorizedExternalUse = env.ALLOW_EXTERNAL_TEXTBOOK_AI === "true";
  const bound = (value: string | undefined, fallback: number, upper: number) => {
    const number = Number(value || fallback);
    if (!Number.isSafeInteger(number) || number < 1 || number > upper) throw new Error("Invalid visual pilot limits");
    return number;
  };
  return {
    cachedOpenAI: cached ? {
      models: effectiveModels,
      adapter: useNvidiaGeneration && !nvidiaAdapter ? undefined : adapter,
      // Exams (daily/daily_2/monthly/midterm/final) always use OpenAI Luna,
      // never the free NVIDIA model, regardless of the global provider.
      examModels: models,
      examAdapter: openAI,
    } : undefined,
    provider: localOllama ? ollamaVisualProvider(env.OLLAMA_BASE_URL ?? "http://127.0.0.1:11434", env.OLLAMA_MODEL ?? "qwen3-vl:4b")
      : !cached && key ? realVisualProvider(key, env.OPENAI_MODEL || "gpt-4.1-mini") : undefined,
    allowUnreviewed: env.ALLOW_VISUAL_AI_GROUNDING === "true",
    authorizedExternalUse,
    limits: {
      pages: bound(env.MAX_AI_PAGES, defaultLimits.pages, 36),
      images: bound(env.MAX_AI_IMAGES, defaultLimits.images, 16),
      chars: bound(env.MAX_AI_TEXT_CHARS, defaultLimits.chars, 100000),
    },
  };
}

export async function renderVisualPage(pdf: string, page: number, folder: string) {
  const prefix = join(folder, "page-" + String(page).padStart(3, "0"));
  const webp = prefix + ".webp";
  try {
    await execute("pdftoppm", ["-f", String(page), "-l", String(page), "-singlefile", "-scale-to", "2400", "-png", pdf, prefix], { timeout: 20000 });
    await execute("cwebp", ["-quiet", "-q", "90", prefix + ".png", "-o", webp], { timeout: 20000 });
    const image = await stat(webp);
    if (image.size < 1000 || image.size > maxImageBytes) fail("source_render_failed");
    return webp;
  } catch {
    return fail("source_render_failed");
  } finally {
    await rm(prefix + ".png", { force: true });
  }
}

type VisualSourceRepository = Pick<ReturnType<typeof textbookRepository>, "source" | "audited">
  & Pick<NonNullable<Parameters<typeof buildTextbookContext>[2]>, "getLessonSource" | "tree" | "index" | "units">;
export function resolveVisualGrounding(payload: unknown, allowUnreviewed: boolean, repository: VisualSourceRepository = textbookRepository()) {
  const context = buildTextbookContext(payload, allowUnreviewed, repository as any, true);
  const { assignmentId, bookEditionId, fileSha256, rights } = repository.source;
  const pages: PageSource[] = context.pages.map((page) => {
    const audit = repository.audited[page.page - 1];
    const approved = pageApproved(audit);
    const reconstruction = approved ? null : readReconstruction(bookEditionId, audit);
    const text = approved ? audit.reviewedText ?? undefined : reconstruction && !reconstruction.rejection &&
      reconstruction.reconstructedText.trim() ? reconstruction.reconstructedText : undefined;
    return { physicalPage: page.page, printedPage: page.printedPage ?? undefined, bookEditionId, pdfSha256: fileSha256, text,
      textSource: approved ? "HUMAN_REVIEWED" : text ? "RECONSTRUCTED" : "NONE" };
  });
  const groundingMode = pages.some((page) => page.textSource === "RECONSTRUCTED") ? "RECONSTRUCTED_TEXT_PLUS_VISUAL"
    : pages.some((page) => page.textSource === "HUMAN_REVIEWED") ? "REVIEWED_TEXT_PLUS_VISUAL" : "VISUAL_ONLY";
  const provenance: VisualGroundingProvenance = {
    requestId: crypto.randomUUID(), assignmentId, bookEditionId, pdfSha256: fileSha256,
    unitId: (context.lessons.find((lesson) => lesson.id === context.anchor.lesson?.id) ?? context.lessons[0]).unitId, lessonIds: context.config.lessonIds, physicalPages: pages.map((page) => page.physicalPage),
    groundingMode, sourceTextHash: sourceHash(JSON.stringify(pages.map((p) => [p.physicalPage, p.text ?? null]))),
    rightsStatus: rights, pages: pages.map(({ physicalPage, printedPage, textSource }) => ({ physicalPage, printedPage, textSource })),
  };
  const lessons = context.lessons.map((lesson) => ({
    id: lesson.id, title: cleanArabic(lesson.titleAr), pages: lesson.pages.map((page) => page.page),
  }));
  return { context, provenance, pages, lessons };
}
export type Grounding = ReturnType<typeof resolveVisualGrounding>;
type Batch = { request: GenerationInput; lessons: Grounding["lessons"]; pages: PageSource[] };

export function planVisualBatches(sources: Grounding, limits: Limits): Batch[] {
  const { context, pages, lessons } = sources;
  const fits = (span: PageSource[]) => span.length <= Math.min(limits.pages, limits.images) &&
    span.reduce((length, page) => length + Array.from(page.text ?? "").length, 0) <= limits.chars;
  if (fits(pages)) return [{ request: context.input, lessons, pages }];
  if (context.task !== "exam" || lessons.length < 2) return fail("source_too_large");

  // Distribute configured question slots across complete lessons without changing total marks.
  const allocations = lessons.map(() => context.config.rows.map((row) => ({ ...row, enabled: false, count: 0 })));
  let next = 0;
  for (const [index, row] of context.config.rows.entries()) {
    if (!row.enabled) continue;
    for (let i = 0; i < row.count; i++) {
      const slot = allocations[next++ % lessons.length][index];
      slot.count++;
      slot.enabled = true;
    }
  }
  if (next < lessons.length) return fail("source_too_large");
  const sent = new Set<number>();
  return lessons.map((lesson, i) => {
    const span = pages.filter((page) => lesson.pages.includes(page.physicalPage));
    if (!fits(span) || span.some((page) => sent.has(page.physicalPage))) return fail("source_too_large");
    span.forEach((page) => sent.add(page.physicalPage));
    const rows = allocations[i].map((row) => ({ ...row, count: row.count || 1 }));
    const target = rows.reduce((marks, row) => marks + (row.enabled ? row.count * row.marks : 0), 0);
    return { request: { ...context.input, config: { ...context.config, rows, target, lessonIds: [lesson.id] } }, lessons: [lesson], pages: span };
  });
}

export function validateCitedDocument(raw: unknown, input: Pick<VisualModelInput, "request" | "lessons"> & { pages: PageSource[] }) {
  const flag = (raw as { insufficientSource?: unknown } | null)?.insufficientSource;
  if (flag === true) return fail("insufficient_source");
  if (flag !== false) return fail("invalid_output");
  const document = validateDocument(raw, input.request);
  const wire = raw as { questions?: unknown[]; sections?: Record<string, unknown>[] };
  const pages = new Map(input.pages.map((page) => [page.physicalPage, page]));
  function citation(value: unknown, lessonPages?: readonly number[]) {
    const { sourcePages, requiresVisualContext } = value as { sourcePages?: unknown; requiresVisualContext?: unknown };
    if (typeof requiresVisualContext !== "boolean" || !Array.isArray(sourcePages) || !sourcePages.length ||
      new Set(sourcePages).size !== sourcePages.length || !sourcePages.every((page) => Number.isInteger(page) &&
        pages.has(page) && (!lessonPages || lessonPages.includes(page)))) return fail("invalid_output");
    return { requiresVisualContext, sources: sourcePages.map((page: number) => ({ page, printedPage: pages.get(page)?.printedPage })) };
  }
  return { ...document,
    questions: document.questions.map((item, index) => {
      const lesson = input.lessons.find((entry) => entry.id === item.sourceLessonId) ?? fail("invalid_output");
      return { ...item, ...citation(wire.questions![index], lesson.pages) };
    }),
    sections: document.sections.map((item) => ({ ...item, ...citation(wire.sections!.find((section) => section.type === item.type)) })),
  };
}

export type VisualRunStats = {
  renderMs?: number; initialSchema?: "pass" | "fail"; repair?: "started" | "passed" | "failed";
};

export async function generateVisualArtifact(sources: Grounding, provider: AIProvider, limits: Limits,
  usage: (value: ModelUsage) => void, repository: Repository, options: { cache?: string; render?: Render; stats?: VisualRunStats } = {}): Promise<Artifact> {
  const batches = planVisualBatches(sources, limits);
  const { provenance } = sources;
  const cache = resolve(options.cache ?? ".ai-cache");
  await mkdir(cache, { recursive: true, mode: 0o700 });
  const directory = await mkdtemp(join(cache, provenance.requestId + "-"));
  const render = options.render ?? renderVisualPage;
  try {
    const documents = [];
    const { stats } = options;
    // One repair across the resource, including a multi-lesson exam.
    let repair = false;
    for (const batch of batches) {
      const pages: VisualPage[] = [];
      const start = performance.now();
      try {
        for (const page of batch.pages) pages.push({ ...page, imagePath: await render(repository.pdf, page.physicalPage, directory) });
      } finally {
        if (stats) stats.renderMs = (stats.renderMs ?? 0) + Math.round(performance.now() - start);
      }
      const input = { ...batch, pages };
      try {
        documents.push(validateCitedDocument(await provider.generate(input, false, usage), input));
        if (stats && !stats.initialSchema) stats.initialSchema = "pass";
      } catch (error) {
        if (!(error instanceof GenerationError) || error.code !== "invalid_output") throw error;
        if (stats) stats.initialSchema = "fail";
        if (repair) throw error;
        repair = true;
        if (stats) stats.repair = "started";
        try {
          documents.push(validateCitedDocument(await provider.generate(input, true, usage), input));
          if (stats) stats.repair = "passed";
        } catch (problem) {
          if (stats) stats.repair = "failed";
          throw problem;
        }
      }
    }
    return await runGenerationQuality(assembleVisualArtifact(sources, provider, documents), {config:sources.context.config,
      lessonIds:sources.provenance.lessonIds,allowedPages:sources.provenance.physicalPages});
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

export function assembleVisualArtifact(sources: Grounding, provider: Pick<AIProvider, "name" | "model">,
  documents: ReturnType<typeof validateCitedDocument>[]): Artifact {
  const { context, provenance } = sources;
  const { anchor, lessons, units, config } = context;
  const document = documents[0];
  const included = units.filter((unit) => lessons.some((lesson) => lesson.unitId === unit.id));
  const now = new Date().toISOString();
  const orderedRows = config.rows ?? [];
  const questions = documents.flatMap((part) => part.questions).sort((a, b) =>
    orderedRows.findIndex((row) => row.type === a.type) - orderedRows.findIndex((row) => row.type === b.type));
  if (context.task === "exam" && questions.reduce((sum, question) => sum + question.marks, 0) !== config.target)
    return fail("invalid_output");
  const selected = lessons.find((lesson) => lesson.id === anchor.lesson?.id) ?? lessons[0];
  return {
    ...document, questions, id: crypto.randomUUID(), type: context.task, creationConfig: config,
    createdAt: now, updatedAt: now, saved: false, schoolName: "", duration: config.duration,
    target: config.target, difficulty: config.difficulty, approach: config.approach,
    scope: {
      gradeId: anchor.grade.id, subjectId: anchor.subject.id, semesterId: String(anchor.semester.number),
      gradeLabel: anchor.grade.label, subjectLabel: anchor.subject.label, semesterLabel: anchor.semester.label,
      unitIds: included.map((unit) => unit.id), unitLabels: included.map((unit) => cleanArabic(unit.titleAr)),
      lessonIds: provenance.lessonIds, lessonLabels: sources.lessons.map((lesson) => lesson.title),
      bookEdition: anchor.bookEditionId, sourceLabel: "الكتاب المدرسي · " + provenance.physicalPages.join("، "),
    },
    curriculumSnapshot: { ...anchor, unitId: selected.unitId, lessonId: selected.id, lessonIds: provenance.lessonIds,
      startPage: selected.startPdfPage, endPage: selected.endPdfPage, pdfPages: provenance.physicalPages,
      fileSha256: provenance.pdfSha256, sourceTextHash: provenance.sourceTextHash,
      sources: lessons.map((lesson) => ({ lessonId: lesson.id, unitId: lesson.unitId, fileSha256: provenance.pdfSha256,
        startPage: lesson.startPdfPage, endPage: lesson.endPdfPage, pages: lesson.pages.map((page) => page.page),
        printedStartPage: lesson.startPrintedPage, printedEndPage: lesson.endPrintedPage, visualDependency: lesson.approval.visualDependency })),
    },
    generationMeta: { mode: "real", provider: provider.name, model: provider.model, generatedAt: now,
      sourceLessonIds: provenance.lessonIds, sourceEditionIds: [provenance.bookEditionId], visualGrounding: provenance },
  };
}
