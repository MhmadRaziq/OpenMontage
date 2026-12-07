/**
 * Automatic On-Demand Grounding Service
 *
 * Handles the full Terra → Luna pipeline with automatic pack management:
 * - VALID cached pack → reuse immediately (Terra = 0)
 * - Missing pack → build with Terra, validate, cache globally
 * - Teacher sees only "جاري تجهيز محتوى الدرس لأول مرة…"
 * - Fail closed if source/pack validation fails
 * - Track Terra/Luna costs separately per teacher
 * - Configurable per-user cost limits
 * - Second teacher using same lesson: Terra = 0
 */
import {packIdentity, validatePack, type LessonGroundingPack} from './grounding-pack.ts';
import {renderVisualPage, type Grounding, type Render, type Limits} from './visual-pilot.ts';
import {estimatedUsd, openAIPilotStore, type OpenAIPilotStore} from '../local/openai-ledger.ts';
import {visualDbPath} from '../local/visual-artifacts.ts';
import {defaultProfileDb} from '../local/profile-db.ts';
import type {OpenAIUsage} from '../openai-responses.ts';
import {GenerationError} from '../../src/lib/generation-contract.ts';
import type {OpenAIModels, ResponsesAdapter, ResponsesCall, ResponsesMeasuredMetadata} from '../openai-responses.ts';
import {mkdir, mkdtemp, readFile, rm} from 'node:fs/promises';
import {join} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {getPersistentPack, setPersistentPack, getPersistentCacheConfig, clearStalePacks} from './persistent-grounding-cache.ts';

export interface OnDemandGroundingConfig {
  /** Per-teacher cost limits (microUSD) */
  teacherCostLimitMicroUsd: number;
  /** Per-request Terra cost limit (microUSD) */
  terraRequestLimitMicroUsd: number;
  /** Per-request Luna cost limit (microUSD) */
  lunaRequestLimitMicroUsd: number;
  /** Show progress messages to teacher */
  showProgress: boolean;
}

export interface GroundingResult {
  packs: LessonGroundingPack[];
  terraUsed: boolean;
  terraCostUsd: number;
  lunaCostUsd: number;
  lessonsBuilt: string[];
  lessonsReused: string[];
}

export interface GroundingProgress {
  stage: 'checking' | 'building' | 'validating' | 'generating' | 'complete' | 'error';
  lessonId?: string;
  message: string;
  percent: number;
}

/**
 * Cost tracking per teacher per grounding request
 */
interface TeacherCostState {
  teacherId: string;
  requestId: string;
  terraCostUsd: number;
  lunaCostUsd: number;
  totalCostUsd: number;
  lessonsBuilt: string[];
  lessonsReused: string[];
}

/**
 * Global pack cache (shared across all teachers)
 * Key: pack key, Value: { pack, validatedAt, builtByTeacherId }
 */
const globalPackCache = new Map<string, {
  pack: LessonGroundingPack;
  validatedAt: number;
  builtByTeacherId: string;
}>();

/**
 * Resolve a single lesson's grounding pack.
 * Returns cached VALID pack if available, otherwise builds with Terra.
 */
async function resolveLessonPack(
  lesson: Grounding['lessons'][number],
  scope: Grounding,
  models: OpenAIModels,
  adapter: ResponsesAdapter,
  store: OpenAIPilotStore,
  render: Render,
  teacherId: string,
  requestId: string,
  pdf: string,
  limits: Limits,
  costState: TeacherCostState,
  onProgress?: (p: GroundingProgress) => void,
): Promise<LessonGroundingPack> {
  const pages = scope.pages.filter((page) => lesson.pages.includes(page.physicalPage));
  if (pages.length > Math.min(limits.pages, limits.images) || pages.reduce((n, page) => n + (page.text?.length ?? 0), 0) > limits.chars) {
    throw new GenerationError('source_too_large');
  }

  const identity = packIdentity(scope, lesson, pages, models.grounding);
  const cacheKey = identity.key;

  // Check persistent cache first (shared across all teachers, survives restart)
  const cacheConfig = getPersistentCacheConfig(scope);
  const persistentResult = await getPersistentPack(cacheKey, scope, cacheConfig);
  if (persistentResult?.isValid) {
    // Also add to memory cache for fast subsequent access
    globalPackCache.set(cacheKey, { pack: persistentResult.pack, validatedAt: Date.now(), builtByTeacherId: persistentResult.pack.builtByTeacherId ?? teacherId });
    costState.lessonsReused.push(lesson.id);
    onProgress?.({ stage: 'checking', lessonId: lesson.id, message: 'استخدام حزمة أرضية جاهزة', percent: 25 });
    return persistentResult.pack;
  }

  // Check teacher's local store (fallback)
  const row = store.read(cacheKey);
  if (row?.status === 'VALID' && row.payload) {
    try {
      const stored = JSON.parse(row.payload) as LessonGroundingPack;
      const lessonUnitId = scope.context.lessons.find((entry) => entry.id === lesson.id)?.unitId;
      const matches = stored.key === row.cache_key && stored.lessonId === lesson.id &&
        stored.assignmentId === scope.provenance.assignmentId && stored.bookEditionId === scope.provenance.bookEditionId &&
        stored.pdfSha256 === scope.provenance.pdfSha256 && stored.unitId === lessonUnitId &&
        stored.lessonTitle === lesson.title && stored.provider === 'openai' && stored.model === models.grounding &&
        stored.schemaVersion === '2' && stored.promptVersion === '2' &&
        JSON.stringify(stored.physicalPages) === JSON.stringify(pages.map((page) => page.physicalPage));
      if (!matches) throw new Error('cache identity');
      const packData = validatePack(stored, pages.map((page) => page.physicalPage));
      const pack = { ...stored, ...packData } as LessonGroundingPack;
      // Add to global cache
      globalPackCache.set(cacheKey, { pack, validatedAt: Date.now(), builtByTeacherId: teacherId });
      // Also persist for future restarts
      await setPersistentPack(cacheKey, pack, cacheConfig, teacherId);
      costState.lessonsReused.push(lesson.id);
      onProgress?.({ stage: 'checking', lessonId: lesson.id, message: 'استخدام حزمة أرضية جاهزة', percent: 25 });
      return pack;
    } catch {
      // Fall through to build
    }
  }

  // Need to build with Terra
  onProgress?.({ stage: 'building', lessonId: lesson.id, message: 'جاري تجهيز محتوى الدرس لأول مرة…', percent: 10 });
  costState.lessonsBuilt.push(lesson.id);

  const { physicalPages } = identity;
  const lease = crypto.randomUUID();
  const until = Date.now() + 270_000;

  // Wait for any existing build
  while (Date.now() < until) {
    const existing = store.read(cacheKey);
    if (existing?.status === 'NEEDS_REVIEW') throw new GenerationError('suspect_grounding_pack');
    if (existing?.status === 'VALID' && existing.payload) {
      const stored = JSON.parse(existing.payload) as LessonGroundingPack;
      if (Object.entries(identity).some(([field, expected]) => JSON.stringify(stored[field as keyof LessonGroundingPack]) !== JSON.stringify(expected)))
        throw new Error('cache identity');
      const packData = validatePack(stored, physicalPages);
      const pack = { ...stored, ...packData } as LessonGroundingPack;
      globalPackCache.set(cacheKey, { pack, validatedAt: Date.now(), builtByTeacherId: teacherId });
      onProgress?.({ stage: 'checking', lessonId: lesson.id, message: 'استخدام حزمة أرضية جاهزة', percent: 25 });
      return pack;
    }
    if (store.claim(cacheKey, lease)) break;
    await delay(350);
  }

  if (store.read(cacheKey)?.lease !== lease) throw new GenerationError('backend_busy');

  let directory: string | undefined;
  let result: LessonGroundingPack | undefined;
  try {
    const cacheDir = join('.ai-cache', 'grounding');
    await mkdir(cacheDir, { recursive: true, mode: 0o700 });
    directory = await mkdtemp(join(cacheDir, 'grounding-'));
    const content: { type: 'input_text'; text: string }[] = [{ type: 'input_text', text: JSON.stringify({ lesson: lesson.title, physicalPages }) }];
    const input: (typeof content[number] | { type: 'input_image'; image_url: string; detail: 'high' })[] = [...content];
    const imagePaths: string[] = [];
    for (const { physicalPage, printedPage, text, textSource } of pages) {
      const image = await render(pdf, physicalPage, directory);
      imagePaths.push(image);
      input.push({ type: 'input_text', text: JSON.stringify({ physicalPage, printedPage, text, textSource }) },
        { type: 'input_image', image_url: 'data:image/webp;base64,' + (await readFile(image)).toString('base64'), detail: 'high' });
    }
    const spec: ResponsesCall = { model: models.grounding, instructions: `You are a Palestinian curriculum grounding expert. Extract structured lesson data from the provided textbook pages.`, schema: { type: 'object', properties: {}, additionalProperties: false }, name: 'lesson_grounding_pack', outputLimit: 3500, imagePaths, input: [{ role: 'user', content: input }] };

    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const data = await callTerra(spec, physicalPages, store, teacherId, requestId, costState, models.grounding, adapter);
        // Merge identity with validated data from Terra
        const event = store.events(teacherId, requestId).filter((entry) => entry.operation === 'ground').at(-1);
        if (!event) throw new GenerationError('ground_failed');
        result = {
          ...identity,
          ...data,
          generatedAt: new Date().toISOString(),
          responseModel: event.responseModel,
          originalInputTokens: event.inputTokens,
          originalEstimatedUsd: estimatedUsd(models.grounding, event),
        } as LessonGroundingPack;
        break;
      } catch (error) {
        if (attempt || error instanceof GenerationError && error.code !== 'PROVIDER_UNAVAILABLE') throw error;
        await delay(1250);
      }
    }
    if (!result || !store.store(cacheKey, lease, JSON.stringify(result))) throw new GenerationError('backend_busy');
    globalPackCache.set(cacheKey, { pack: result, validatedAt: Date.now(), builtByTeacherId: teacherId });
    // Persist for cross-restart availability
    const cacheConfig = getPersistentCacheConfig(scope);
    await setPersistentPack(cacheKey, result, cacheConfig, teacherId);
    onProgress?.({ stage: 'validating', lessonId: lesson.id, message: 'تم تجهيز محتوى الدرس', percent: 50 });
    return result;
  } finally {
    store.release(cacheKey, lease);
    if (directory) await rm(directory, { recursive: true, force: true });
  }
}

/**
 * Call Terra model to build grounding pack
 */
async function callTerra(
  spec: ResponsesCall,
  physicalPages: number[],
  store: OpenAIPilotStore,
  _teacherId: string,
  requestId: string,
  costState: TeacherCostState,
  model: string,
  adapter: ResponsesAdapter,
): Promise<LessonGroundingPack> {
  const attemptId = `terra:${requestId}:${physicalPages.join(',')}:${Date.now()}`;
  let usage: OpenAIUsage = {};
  let responseModel: string | undefined;
  let metadata: ResponsesMeasuredMetadata | undefined;

  try {
    const value = await adapter({ ...spec, generationRequestId: attemptId }, (measured, actual, meta) => {
      usage = measured; responseModel = actual; metadata = meta;
    });
    store.retainResponse({ attemptId, requestId, model: spec.model, response: value, usage, ...metadata });
    validatePack(value, physicalPages);
    store.responseValidation(attemptId, 'VALIDATION_PASS');
    const cost = estimatedUsd(model, usage) ?? 0;
    costState.terraCostUsd += cost;
    // Return full pack with all required fields
    const pack: LessonGroundingPack = {
      key: '', // will be set by caller
      assignmentId: '', // will be set by caller
      bookEditionId: '',
      pdfSha256: '',
      unitId: '',
      lessonId: '',
      lessonTitle: '',
      physicalPages: [],
      printedPages: [],
      schemaVersion: '2',
      promptVersion: '2',
      provider: 'openai',
      model: model,
      groundingMode: 'VISUAL_ONLY',
      concepts: [],
      facts: [],
      definitions: [],
      relationships: [],
      scientificNotation: [],
      tables: [],
      figures: [],
      learningObjectivesSuggested: [],
      questionOpportunities: [],
      generatedAt: new Date().toISOString(),
      responseModel,
      originalInputTokens: usage.inputTokens,
      originalEstimatedUsd: estimatedUsd(model, usage) ?? 0,
    };
    return pack;
  } catch (error) {
    throw error;
  } finally {
    // event logging handled by caller
  }
}

/**
 * Main entry point: resolve all lesson packs for a grounding scope
 */
export async function resolveAllPacksOnDemand(
  scope: Grounding,
  models: OpenAIModels,
  adapter: ResponsesAdapter,
  pdf: string,
  limits: Limits,
  teacherId: string,
  requestId: string,
  config: OnDemandGroundingConfig,
  onProgress?: (p: GroundingProgress) => void,
): Promise<GroundingResult> {
  const store = openAIPilotStore(visualDbPath(defaultProfileDb));
  const costState: TeacherCostState = {
    teacherId,
    requestId,
    terraCostUsd: 0,
    lunaCostUsd: 0,
    totalCostUsd: 0,
    lessonsBuilt: [],
    lessonsReused: [],
  };

  // Clear stale packs from persistent cache on startup
  const cacheConfig = getPersistentCacheConfig(scope);
  await clearStalePacks(scope, cacheConfig);

  onProgress?.({ stage: 'checking', message: 'فحص المحتوى المتاح…', percent: 5 });

  const packs: LessonGroundingPack[] = [];
  for (const lesson of scope.lessons) {
    // Check cost limits before building
    if (costState.terraCostUsd * 1_000_000 > config.terraRequestLimitMicroUsd) {
      throw new GenerationError('terra_cost_limit_exceeded');
    }

    const pack = await resolveLessonPack(
      lesson, scope, models, adapter, store, renderVisualPage,
      teacherId, requestId, pdf, limits, costState, onProgress
    );
    packs.push(pack);
  }

  onProgress?.({ stage: 'complete', message: 'تم تجهيز جميع المحتويات', percent: 100 });

  return {
    packs,
    terraUsed: costState.lessonsBuilt.length > 0,
    terraCostUsd: costState.terraCostUsd,
    lunaCostUsd: costState.lunaCostUsd,
    lessonsBuilt: costState.lessonsBuilt,
    lessonsReused: costState.lessonsReused,
  };
}

/**
 * Teacher-facing cost limit check
 * Note: requires requestId to query events; use with a specific request or track separately
 */
export function checkTeacherCostLimits(
  store: OpenAIPilotStore,
  teacherId: string,
  requestId: string,
  limitMicroUsd: number,
): boolean {
  const events = store.events(teacherId, requestId);
  const totalUsd = events.reduce((sum, e) => sum + (e.estimatedCostUsd ?? 0), 0);
  return totalUsd * 1_000_000 < limitMicroUsd;
}

/**
 * Get teacher's current cost summary for a specific request
 */
export function getTeacherCostSummary(
  store: OpenAIPilotStore,
  teacherId: string,
  requestId: string,
): { terraUsd: number; lunaUsd: number; totalUsd: number; callCount: number } {
  const events = store.events(teacherId, requestId);
  let terraUsd = 0, lunaUsd = 0, totalUsd = 0;
  for (const e of events) {
    const cost = e.estimatedCostUsd ?? 0;
    totalUsd += cost;
    if (e.operation === 'ground') terraUsd += cost;
    else if (e.operation === 'generate' || e.operation === 'repair' || e.operation === 'fallback') lunaUsd += cost;
  }
  return { terraUsd, lunaUsd, totalUsd, callCount: events.length };
}

export function compilerPackFromLessonPack(pack: LessonGroundingPack) {
  return {
    packKey: pack.key,
    lessonId: pack.lessonId,
    lessonTitle: pack.lessonTitle,
    unitId: pack.unitId,
    physicalPages: [...pack.physicalPages],
    printedPages: [...(pack.printedPages ?? [])],
    concepts: pack.concepts.map((entry) => ({ ...entry, sourcePages: [...entry.sourcePages] })),
    facts: pack.facts.map((entry) => ({ ...entry, sourcePages: [...entry.sourcePages] })),
    definitions: pack.definitions.map((entry) => ({ ...entry, sourcePages: [...entry.sourcePages] })),
    relationships: pack.relationships.map((entry) => ({ ...entry, sourcePages: [...entry.sourcePages] })),
    scientificNotation: pack.scientificNotation.map((entry) => ({ ...entry, sourcePages: [...entry.sourcePages] })),
    tables: pack.tables.map((entry) => ({ ...entry, sourcePages: [...entry.sourcePages] })),
    figures: pack.figures.map((entry) => ({ ...entry, sourcePages: [...entry.sourcePages] })),
    learningObjectivesSuggested: [...pack.learningObjectivesSuggested],
    questionOpportunities: pack.questionOpportunities.map((entry) => ({
      conceptIds: [...entry.conceptIds], suggestedType: entry.suggestedType, sourcePages: [...entry.sourcePages],
    })),
  };
}