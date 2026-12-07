/**
 * Controlled DEV canary: one real multi-lesson monthly exam DRAFT for the
 * Grade 11 smartphone-book development source. Preflight-only without
 * `--execute`; with `--execute` it performs exactly ONE guarded Luna call,
 * zero Terra calls (both lessons must already have VALID cached packs), and
 * never registers a teacher review or approval — the artifact stays
 * DRAFT / HUMAN_REVIEW_REQUIRED for manual teacher approval before calibration.
 */
import { readFile, writeFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { parseEnv } from 'node:util';
import { DatabaseSync } from 'node:sqlite';
import { defaultConfig } from '../src/lib/generation.ts';
import { demoTeacherCatalog } from '../server/local/demo-catalog.ts';
import { defaultProfileDb, readTeacherCatalog, openProfileDb } from '../server/local/profile-db.ts';
import { developmentPackKeys, digest } from '../server/local/development-generation.ts';
import { prepareDevelopmentSource, verifyDevelopmentSource } from '../server/local/development-source.ts';
import { visualArtifactStore, visualDbPath } from '../server/local/visual-artifacts.ts';
import { estimatedUsd, openAIPilotStore } from '../server/local/openai-ledger.ts';
import type { LessonGroundingPack } from '../server/curriculum/grounding-pack.ts';
import { generateCachedOpenAI } from '../server/curriculum/cached-openai.ts';
import { planMonthlyExamLiveRouteFromScope } from '../server/curriculum/assessment-route.ts';
import type { MonthlyExamReadinessLookup } from '../src/assessment-generation/monthly-exam-dry-run.ts';
import { openAIResponses, defaultOpenAIModels } from '../server/openai-responses.ts';
import { GenerationError } from '../src/lib/generation-contract.ts';
import { validateRequest } from '../server/service.ts';

const execute = process.argv.includes('--execute');
const reportFile = 'reference/demo/GRADE11-MONTHLY-EXAM-CANARY.json';
if (process.argv.some((a) => a === '--force') || process.env.NODE_ENV === 'production') throw Error('DEV_CANARY_ONLY');

const dbPath = visualDbPath(defaultProfileDb);
const demo = demoTeacherCatalog(readTeacherCatalog());
const unit = demo.outline.find((u) => u.pageStart === 63)!;
const lessonA = unit.lessons.find((l) => l.pageStart === 67)!; // programming basics, part 1
const lessonB = unit.lessons.find((l) => l.pageStart === 95)!; // programming basics, part 2
const lessonIds = [lessonA.id, lessonB.id];

const config = defaultConfig('exam', lessonA.id);
config.lessonIds = [...lessonIds];
config.instructions = [
  'أنشئ اختباراً شهرياً عربياً للصف الحادي عشر في أساسيات البرمجة بلغة Kotlin يغطي الدرسين المحددين معاً.',
  '14 سؤالاً و20 علامة: خمسة اختيار من متعدد بعلامة واحدة، وخمسة صح أو خطأ بعلامة واحدة، وسؤالان إجابات قصيرة بعلامتين، وسؤالان حسابيان بثلاث علامات.',
  'كل سؤال وإجابته من مفاهيم الدرسين فقط، وكل صفحة مستشهد بها تدعم السؤال والإجابة معاً.',
  'لا تدخل مفهوماً من درس آخر، ووزع الأدلة على صفحات الدرسين.',
  'النسخة مسودة تحتاج مراجعة المعلم.',
].join(' ');

const profiles = openProfileDb(defaultProfileDb);
const profile = profiles.getCurrentTeacherProfile({ id: 'local-teacher-1' });
profiles.close();
if (!profile?.account.setup.teachingPairs.includes(demo.pair)) throw Error('TEACHER_SCOPE_MISMATCH');
const principal = { id: 'local-teacher-1', local: true as const, teachingPairs: profile.account.setup.teachingPairs, catalog: demo.tree };

const request = {
  task: 'exam' as const,
  documentType: 'monthly_exam' as const,
  selection: { ...demo.coordinates, unitId: unit.id, lessonId: lessonA.id },
  config,
};
// Enforce the real request contract: task=exam + documentType=monthly_exam,
// 1-4 lessons, and rows that reconcile exactly to the target marks.
const validated = validateRequest({
  ...request,
  selection: {
    gradeId: demo.coordinates.gradeId,
    subjectId: demo.coordinates.subjectId,
    semesterId: String(demo.coordinates.semester),
    unitId: unit.id,
    lessonId: lessonA.id,
  },
});
if (validated.documentType !== 'monthly_exam' || validated.config.lessonIds.length !== 2) throw Error('MONTHLY_REQUEST_CONTRACT_MISMATCH');

let terraCalls = 0;
let lunaCalls = 0;
const report: Record<string, unknown> = {
  canary: 'grade11-monthly-exam',
  execute,
  lessons: lessonIds,
  sourceReadiness: 'NOT_RUN',
  grounding: 'NOT_RUN',
  evidenceValidation: 'NOT_RUN',
  examGeneration: execute ? 'NOT_RUN' : 'PREFLIGHT_ONLY',
  savedDraft: null as string | null,
  providerCalls: { terra: 0, luna: 0 },
  cost: { runUsd: 0, cumulativePilotUsd: null as number | null },
  manualReviewRequired: true,
  approved: false,
};

function cumulativePilotUsd(): number | null {
  try {
    const db = new DatabaseSync(dbPath, { readOnly: true });
    try {
      const row = db.prepare("SELECT COALESCE(SUM(json_extract(event,'$.estimatedCostUsd')),0) AS total FROM ai_usage_events").get() as { total?: number } | undefined;
      return Number(row?.total ?? 0);
    } finally { db.close(); }
  } catch { return null; }
}

async function main() {
  // 1. Verified development source (PDF identity + rendered page images). No provider call.
  const prepared = await prepareDevelopmentSource(request, principal);
  await verifyDevelopmentSource(prepared);
  const { scope } = prepared;
  const pages = scope.provenance.physicalPages;
  if (JSON.stringify(pages) !== JSON.stringify(Array.from({ length: 50 }, (_, i) => i + 67))) throw Error('LESSON_BOUNDARY_MISMATCH');
  report.source = { path: prepared.path, fingerprint: prepared.fingerprint, pages: pages.length, pdfSha256: scope.provenance.pdfSha256 };
  report.sourceReadiness = 'PASS';

  // 2. Grounding: a VALID cached Terra pack for EVERY selected lesson. Any
  //    missing/invalid pack throws; never substitutes text or a mock.
  const packKeys = developmentPackKeys(scope, dbPath); // throws cached_grounding_pack_missing
  if (JSON.stringify(Object.keys(packKeys).sort()) !== JSON.stringify([...lessonIds].sort())) throw Error('PACK_KEY_SET_MISMATCH');
  const store = openAIPilotStore(dbPath);
  try {
    const packs: LessonGroundingPack[] = scope.lessons.map((lesson) => {
      const key = packKeys[lesson.id]!;
      const row = store.read(key);
      if (row?.status !== 'VALID' || !row.payload) throw new GenerationError('grounding_pack_missing');
      return JSON.parse(row.payload) as LessonGroundingPack;
    });
    report.grounding = {
      status: 'PASS',
      packs: packs.map((pack) => ({
        lessonId: pack.lessonId, lessonTitle: pack.lessonTitle, packKey: pack.key,
        physicalPages: pack.physicalPages, provider: pack.provider, model: pack.model,
        schemaVersion: pack.schemaVersion, promptVersion: pack.promptVersion,
      })),
    };

    // 3. Source readiness for the development source: a lesson is ready only
    //    when the source is verified above AND it has a valid cached pack.
    const devReadiness: MonthlyExamReadinessLookup = (lessonId) => {
      const lesson = scope.lessons.find((entry) => entry.id === lessonId);
      if (!lesson || !packKeys[lessonId]) return undefined;
      return { lessonGroundingReady: true, activationReady: false, sourcePages: [...lesson.pages] };
    };

    // 4. The existing monthly exam assessment engine plans the live route.
    //    READY only when every lesson is ready and every pack is valid.
    const plan = planMonthlyExamLiveRouteFromScope({
      scope,
      packs,
      model: defaultOpenAIModels.generation,
      unitLabelAr: unit.title,
      enabled: true,
      readiness: devReadiness,
    });
    report.plan = {
      status: plan.status,
      blockers: plan.blockers,
      devDiagnostics: plan.devDiagnostics,
      groundingPacks: plan.groundingPacks,
      blueprintSections: plan.blueprint?.sections.length,
      multiLessonGrounding: plan.compiledPromptPreview
        ? (plan.compiledPromptPreview.groundingContext as { scope?: string }).scope
        : undefined,
    };
    if (plan.status !== 'READY') {
      report.examGeneration = 'BLOCKED';
      return;
    }
    report.examGeneration = 'READY_PENDING_EXECUTION';
    if (!execute) return;

    // 5. One idempotent, guarded Luna call. Zero Terra calls allowed.
    const env = parseEnv(await readFile('.env.local', 'utf8'));
    execFileSync('git', ['check-ignore', '-q', '.env.local'], { stdio: 'ignore' });
    if (!env.OPENAI_API_KEY?.trim()) throw Error('CREDENTIAL_NOT_CONFIGURED');
    // v3: identical contract as v1/v2; failed earlier attempts stay in the audit trail.
    const requestId = digest(JSON.stringify(['grade11-monthly-exam-canary-v3', scope.provenance, request, packKeys]));
    scope.provenance.requestId = requestId;
    const claim = store.claimLogical(principal.id, requestId, digest(JSON.stringify(request)));
    if (claim.status !== 'OWNED') throw Error('CANARY_ALREADY_ATTEMPTED_' + claim.status);
    try {
      process.env.ALLOW_EXTERNAL_TEXTBOOK_AI = 'true'; // Explicit one-process textbook-use authorization for this requested canary only.
      const adapter = openAIResponses(env.OPENAI_API_KEY, async (url, init) => {
        const body = JSON.parse(String(init?.body)) as { model?: string };
        if (body.model === defaultOpenAIModels.grounding) { terraCalls++; throw Error('TERRA_FORBIDDEN_ON_MONTHLY_CANARY'); }
        if (lunaCalls >= 1) throw Error('LUNA_SINGLE_CALL_GUARD');
        lunaCalls++;
        return fetch(url, init);
      }, { path: dbPath, limitMicroUsd: 1_000_000 });
      const artifact = await generateCachedOpenAI(scope, '', { pages: 36, images: 36, chars: 24000 }, defaultOpenAIModels, adapter, store, principal.id, {
        cachedPackKeys: packKeys,
        singleGenerationAttempt: true,
        useAssessmentEngine: false,
        monthlyExamPlan: plan,
      });
      const quality = artifact.generationMeta?.quality;
      const engine = artifact.generationMeta?.assessmentEngine;
      report.evidenceValidation = engine ? `${engine.validationStatus}@${engine.validationStage}` : 'UNKNOWN';
      report.quality = quality ? { status: quality.status, score: quality.score } : undefined;
      if (quality?.status !== 'PASS') throw Error('QUALITY_BLOCKED');
      if (engine?.validationStatus !== 'PASS' && engine?.validationStatus !== 'WARNING') throw Error('EVIDENCE_GATES_NOT_PASSED');
      report.examGeneration = artifact.generationMeta?.artifactState ?? 'UNKNOWN';
      report.reviewStatus = artifact.generationMeta?.reviewStatus ?? 'UNKNOWN';
      visualArtifactStore(dbPath).record({
        requestId, teacherId: principal.id, task: artifact.type, bookEditionId: scope.provenance.bookEditionId,
        lessonIds: scope.provenance.lessonIds, pageCount: pages.length, groundingMode: 'VALIDATED_CACHED_PACK',
        provider: 'openai', model: defaultOpenAIModels.generation, requestedAt: artifact.createdAt,
        durationMs: 0, status: 'completed', modelCalls: lunaCalls,
      }, artifact);
      store.finishLogical(principal.id, requestId, artifact.id);
      report.savedDraft = artifact.id;
      const events = store.events(principal.id, requestId);
      report.cost.runUsd = events.reduce((sum, event) => sum + (event.operation === 'cache_hit' ? 0 : (event.estimatedCostUsd ?? estimatedUsd(event.model, event) ?? 0)), 0);
      report.providerCalls = { terra: terraCalls, luna: lunaCalls, cacheHits: events.filter((event) => event.operation === 'cache_hit').length };
      report.generationEvents = events.map((event) => ({ operation: event.operation, model: event.model, status: event.status, estimatedCostUsd: event.estimatedCostUsd }));
    } catch (error) {
      store.finishLogical(principal.id, requestId);
      throw error;
    }
  } finally {
    store.close();
  }
}

try {
  await main();
} catch (error) {
  report.blocker = error instanceof GenerationError ? { code: error.code, diagnostic: error.diagnostic } : error instanceof Error ? error.message : 'UNKNOWN';
  process.exitCode = 1;
} finally {
  report.providerCalls = { ...(report.providerCalls as { cacheHits?: number } | undefined), terra: terraCalls, luna: lunaCalls };
  report.cost.cumulativePilotUsd = cumulativePilotUsd();
  report.manualReviewRequired = true;
  report.approved = false;
  await writeFile(reportFile, JSON.stringify(report, null, 2) + '\n');
  console.log(JSON.stringify(report, null, 2));
}
