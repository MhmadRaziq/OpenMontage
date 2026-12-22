import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Readable } from "node:stream";
import test from "node:test";
import { booksHttp } from "../server/curriculum/books.ts";
import { serverEnvPrefixes } from "../server/curriculum/provider-readiness.ts";
import { validateRequest } from "../server/service.ts";
import {
  grade8ScienceMonthlyExamLiveRouteDryRun,
  grade8ScienceMonthlyExamRequest,
  lesson01GroundingPack,
  monthlyExamLiveRouteDryRunVersion,
  multiLessonMonthlyExamDiagnostic,
  planMonthlyExamLiveRoute,
  validateMonthlyExamResourceContract,
  type GroundingPack,
  type MonthlyExamGroundingPackLookup,
} from "../src/assessment-generation/index.ts";
import { resolveLiveDocumentType } from "../src/lib/generation-contract.ts";
import { failureMessage } from "../src/lib/providers.ts";

const ready = grade8ScienceMonthlyExamLiveRouteDryRun;

function postMonthlyRequest(profileDb: string) {
  let resolverCalls = 0;
  const payload = {
    task: "exam",
    documentType: "monthly_exam",
    selection: {
      assignmentId: "official-375efc827963afb6f9",
      gradeId: "grade-08",
      subjectId: "science",
      semester: 1,
      unitId: "unit-01",
      lessonId: "lesson-01-01",
    },
    config: structuredClone(grade8ScienceMonthlyExamRequest.config),
  };
  const req = Object.assign(Readable.from([JSON.stringify(payload)]), {
    url: "/api/grounding/generate",
    method: "POST",
    socket: { remoteAddress: "127.0.0.1" },
    headers: {
      host: "127.0.0.1", origin: "http://127.0.0.1", "content-type": "application/json",
      "x-generation-request-id": "44444444-4444-4444-8444-444444444444",
    },
  }) as unknown as IncomingMessage;
  let status = 0;
  let body: Record<string, unknown> = {};
  const res = {
    writeHead(code: number) { status = code; },
    end(value: string) { body = JSON.parse(value) as Record<string, unknown>; },
  } as unknown as ServerResponse;
  const done = booksHttp(req, res, () => { throw Error("unhandled monthly route"); },
    async () => ({ id: "teacher-a", local: true, teachingPairs: ["grade-08/science"] }),
    { profileDb, resolveGrounding: () => { resolverCalls++; throw Error("flag-off must block before grounding"); } });
  return { done, get: () => ({ status, body, resolverCalls }) };
}

test("explicit documentType is a first-class live request contract", () => {
  const selection = { gradeId: "grade-08", subjectId: "science", semesterId: "1", unitId: "unit-01", lessonId: "lesson-01-01" };
  const accepted = validateRequest({
    task: "exam", documentType: "monthly_exam", selection,
    config: structuredClone(grade8ScienceMonthlyExamRequest.config),
  });
  assert.equal(accepted.documentType, "monthly_exam");
  assert.equal(resolveLiveDocumentType(accepted), "monthly_exam");
  assert.equal(resolveLiveDocumentType({ task: "worksheet" }), "worksheet");
  assert.equal(resolveLiveDocumentType({ task: "exam" }), undefined);
  assert.equal(resolveLiveDocumentType(undefined), undefined);

  assert.throws(() => validateRequest({
    task: "exam", documentType: "quiz", selection,
    config: structuredClone(grade8ScienceMonthlyExamRequest.config),
  }), /unsupported_document_type/u);
  assert.throws(() => validateRequest({
    task: "worksheet", documentType: "monthly_exam", selection,
    config: structuredClone(grade8ScienceMonthlyExamRequest.config),
  }), /invalid_request/u);
  assert.equal(failureMessage.unsupported_document_type, "نوع المستند هذا غير مدعوم للإنشاء.");
  assert.equal(failureMessage.grounding_pack_missing, "النسخة المعتمدة من مادة الدرس غير متاحة حالياً.");
  assert.ok(serverEnvPrefixes.includes("ALLOW_MONTHLY_EXAM_LIVE_GENERATION"));
});

test("canary OFF blocks before lookup, readiness, compiler or provider; no source_unreviewed reuse", () => {
  let lookupCalls = 0;
  let readinessCalls = 0;
  const blocked = planMonthlyExamLiveRoute({
    lookup: () => { lookupCalls++; throw Error("lookup must not run while disabled"); },
    readiness: () => { readinessCalls++; throw Error("readiness must not run while disabled"); },
  });
  assert.equal(blocked.status, "BLOCKED");
  assert.deepEqual(blocked.blockers, ["monthly_exam_disabled"]);
  assert.ok(blocked.devDiagnostics.includes("MONTHLY_EXAM_LIVE_GENERATION_DISABLED"));
  assert.equal(blocked.groundingPackStatus, "MISS");
  assert.equal(blocked.blueprint, undefined);
  assert.equal(blocked.providerEligibility, "BLOCKED");
  assert.equal(lookupCalls, 0);
  assert.equal(readinessCalls, 0);
  assert.equal(failureMessage.monthly_exam_disabled, "إنشاء الاختبار الشهري غير متاح حالياً.");
});

test("canary ON resolves the single ready lesson through the monthly dry run", () => {
  assert.equal(ready.kind, "MONTHLY EXAM LIVE ROUTE DRY RUN");
  assert.equal(ready.version, monthlyExamLiveRouteDryRunVersion);
  assert.equal(ready.canaryFlag, true);
  assert.equal(ready.documentType, "monthly_exam");
  assert.equal(ready.monthlyIdentityAr, "اختبار شهري");
  assert.equal(ready.requestedTask, "exam");
  assert.equal(ready.normalizedTask, "exam");
  assert.equal(ready.status, "READY");
  assert.deepEqual(ready.blockers, []);
  assert.equal(ready.providerEligibility, "PASS");
  assert.deepEqual(ready.teacherSelection.selectedLessonIds, ["lesson-01-01"]);
  assert.equal(ready.teacherSelection.requestedMarks, 20);
  assert.equal(ready.teacherSelection.requestedDuration, 35);

  assert.equal(ready.selectedLessons.length, 1);
  const selected = ready.selectedLessons[0]!;
  assert.equal(selected.lessonId, "lesson-01-01");
  assert.equal(selected.lessonGroundingReady, true);
  assert.equal(selected.activationReady, false);
  assert.equal(selected.activationReadyRequired, false);

  assert.equal(ready.groundingPackStatus, "HIT");
  assert.equal(ready.groundingPack?.lessonId, "lesson-01-01");
  assert.equal(ready.groundingPack?.lessonTitle, "المجاهر");
  assert.equal(ready.groundingPack?.cacheStatus, "VALID");
  assert.equal(ready.groundingPack?.packValid, true);
  assert.equal(ready.groundingPack?.identityMatches, true);
  assert.deepEqual(ready.groundingPack?.physicalPages, [...lesson01GroundingPack.physicalPages]);
});

test("monthly dry run uses the monthly blueprint, compiler, strict schema and real output budget", () => {
  assert.equal(ready.blueprintVersion, "monthly-exam-blueprint-v1");
  assert.equal(ready.blueprint?.documentType, "monthly_exam");
  assert.equal(ready.blueprint?.totalMarks, 20);
  assert.equal(ready.blueprint?.suggestedDuration, 35);
  assert.equal(ready.promptCompilerVersion, "palestinian-assessment-prompt-v1");
  assert.equal(ready.qualityValidatorVersion, "palestinian-assessment-quality-v1");
  assert.equal(ready.strictSchemaStatus, "PASS");
  assert.deepEqual(ready.strictSchemaErrors, []);
  assert.equal(ready.resourceContractStatus, "PASS");
  assert.deepEqual(ready.resourceContractErrors, []);
  assert.equal(ready.responseSchemaStatus, "PASS");
  assert.deepEqual(ready.responseSchemaErrors, []);
  assert.equal(ready.visualStatus, "PASS");
  assert.deepEqual(ready.visualErrors, []);
  assert.deepEqual(validateMonthlyExamResourceContract(ready.compiledPromptPreview!.responseSchema), []);

  assert.ok(ready.outputBudget);
  assert.notEqual(ready.outputBudget!.outputLimit, 7900);
  assert.ok(ready.outputBudget!.outputLimit >= 6000);
  assert.ok(ready.outputBudget!.outputLimit <= 16_000);
  assert.ok(ready.outputBudget!.computedTokens <= ready.outputBudget!.outputLimit);
  assert.equal(ready.structuredRequest?.name, "palestinian_teacher_monthly_exam");
  assert.equal(ready.structuredRequest?.outputLimit, ready.outputBudget!.outputLimit);
  assert.ok(ready.promptEstimate!.characters > 0);
  assert.ok(ready.promptEstimate!.estimatedTokens > 0);
});

test("legacy monthly_exam task alias still normalizes to exam when documentType is explicit", () => {
  const request = structuredClone(grade8ScienceMonthlyExamRequest);
  request.task = "monthly_exam";
  const plan = planMonthlyExamLiveRoute({ request, enabled: true });
  assert.equal(plan.requestedTask, "monthly_exam");
  assert.equal(plan.normalizedTask, "exam");
  assert.equal(plan.status, "READY");
});

/** Second disjoint lesson pack used to exercise the real multi-lesson grounding set. */
const lesson02GroundingPack: GroundingPack = {
  ...lesson01GroundingPack,
  packKey: "f2a4b6c8d0e1f2a3b4c5d6e7f8a9b0c1d2e3f4a5b6c7d8e9f0a1b2c3d4e5f6a7b8",
  lessonId: "lesson-01-02",
  lessonTitle: "الخلية وتركيبها",
  physicalPages: [15, 16, 17, 18],
  printedPages: [11, 12, 13, 14],
};

function multiLessonRequest() {
  const request = structuredClone(grade8ScienceMonthlyExamRequest);
  request.config.lessonIds = ["lesson-01-01", "lesson-01-02"];
  return request;
}

const multiLessonPacks = new Map<string, GroundingPack>([
  ["lesson-01-01", lesson01GroundingPack],
  ["lesson-01-02", lesson02GroundingPack],
]);

function multiLessonLookup(calls: string[]): MonthlyExamGroundingPackLookup {
  return (lessonId) => {
    calls.push(lessonId);
    const pack = multiLessonPacks.get(lessonId);
    return pack
      ? { status: "HIT", pack, cacheStatus: "VALID", packValid: true, identityMatches: true, sourcePages: [...pack.physicalPages] }
      : { status: "MISS", reason: "No cached grounding pack for this lesson.", code: "grounding_pack_missing" };
  };
}

test("multi-lesson monthly exam grounds by the union of per-lesson validated packs", () => {
  const lookupCalls: string[] = [];
  const readinessCalls: string[] = [];
  const plan = planMonthlyExamLiveRoute({
    request: multiLessonRequest(),
    enabled: true,
    readiness: (lessonId) => {
      readinessCalls.push(lessonId);
      const pack = multiLessonPacks.get(lessonId)!;
      return { lessonGroundingReady: true, activationReady: false, sourcePages: [...pack.physicalPages] };
    },
    lookup: multiLessonLookup(lookupCalls),
  });
  assert.deepEqual(readinessCalls, ["lesson-01-01", "lesson-01-02"]);
  assert.deepEqual(lookupCalls, ["lesson-01-01", "lesson-01-02"]);
  assert.equal(plan.status, "READY");
  assert.deepEqual(plan.blockers, []);
  assert.equal(plan.groundingPackStatus, "HIT");
  assert.deepEqual(plan.groundingPacks?.map((entry) => entry.lessonId), ["lesson-01-01", "lesson-01-02"]);
  assert.ok(plan.groundingPacks!.every((entry) => entry.packValid && entry.identityMatches && entry.cacheStatus === "VALID"));
  assert.equal(plan.groundingPack?.lessonId, "lesson-01-01");
  assert.deepEqual(plan.blueprint?.sourceLessonIds, ["lesson-01-01", "lesson-01-02"]);
  const grounding = plan.compiledPromptPreview!.groundingContext as Record<string, unknown>;
  assert.equal(grounding.scope, "multi_lesson_grounding_set");
  assert.equal(grounding.lessonCount, 2);
  assert.deepEqual(grounding.physicalPages, [8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18]);
  const lessons = grounding.lessons as { id: string }[];
  assert.deepEqual(lessons.map((lesson) => lesson.id), ["lesson-01-01", "lesson-01-02"]);
  const allowedRefs = grounding.allowedEvidenceRefs as string[];
  assert.ok(allowedRefs.some((ref) => ref.startsWith("lesson-01-02:")));
  assert.ok(allowedRefs.every((ref) => ref.startsWith("lesson-01-01:") || ref.startsWith("lesson-01-02:")));
});

test("multi-lesson monthly exam blocks strictly when any lesson is unready or lacks a valid pack", () => {
  const request = multiLessonRequest();

  let lookupCalls = 0;
  const unready = planMonthlyExamLiveRoute({
    request,
    enabled: true,
    readiness: (lessonId) => lessonId === "lesson-01-02"
      ? { lessonGroundingReady: false, reason: "source_unreviewed" }
      : { lessonGroundingReady: true, sourcePages: [...lesson01GroundingPack.physicalPages] },
    lookup: () => { lookupCalls++; throw Error("lookup must not run while any lesson is unready"); },
  });
  assert.equal(unready.status, "BLOCKED");
  assert.deepEqual(unready.blockers, ["source_unreviewed"]);
  assert.ok(unready.devDiagnostics.includes("SOURCE_UNREVIEWED:lesson-01-02"));
  assert.equal(unready.blueprint, undefined);
  assert.equal(lookupCalls, 0);

  const missingPack = planMonthlyExamLiveRoute({
    request,
    enabled: true,
    readiness: () => ({ lessonGroundingReady: true }),
    lookup: (lessonId) => lessonId === "lesson-01-01"
      ? { status: "HIT", pack: lesson01GroundingPack, cacheStatus: "VALID", packValid: true, identityMatches: true }
      : { status: "MISS", reason: "missing", code: "grounding_pack_missing" },
  });
  assert.equal(missingPack.status, "BLOCKED");
  assert.deepEqual(missingPack.blockers, ["grounding_pack_missing"]);
  assert.ok(missingPack.devDiagnostics.includes("GROUNDING_PACK_MISSING:lesson-01-02"));
  assert.equal(missingPack.blueprint, undefined);

  const invalidPack = planMonthlyExamLiveRoute({
    request,
    enabled: true,
    readiness: () => ({ lessonGroundingReady: true }),
    lookup: (lessonId) => lessonId === "lesson-01-01"
      ? { status: "HIT", pack: lesson01GroundingPack, cacheStatus: "VALID", packValid: true, identityMatches: true }
      : { status: "HIT", pack: lesson02GroundingPack, cacheStatus: "NEEDS_REVIEW", packValid: true, identityMatches: true },
  });
  assert.equal(invalidPack.status, "BLOCKED");
  assert.deepEqual(invalidPack.blockers, ["invalid_grounding_pack"]);
  assert.ok(invalidPack.devDiagnostics.some((entry) => entry.startsWith("INVALID_CACHED_GROUNDING_PACK:lesson-01-02:")));

  const overlapPack: GroundingPack = { ...lesson02GroundingPack, physicalPages: [8, 9] };
  const overlap = planMonthlyExamLiveRoute({
    request,
    enabled: true,
    readiness: () => ({ lessonGroundingReady: true }),
    lookup: (lessonId) => lessonId === "lesson-01-01"
      ? { status: "HIT", pack: lesson01GroundingPack, cacheStatus: "VALID", packValid: true, identityMatches: true }
      : { status: "HIT", pack: overlapPack, cacheStatus: "VALID", packValid: true, identityMatches: true },
  });
  assert.equal(overlap.status, "BLOCKED");
  assert.deepEqual(overlap.blockers, ["invalid_grounding_pack"]);
  assert.ok(overlap.devDiagnostics.includes("GROUNDING_PACK_PAGE_OVERLAP"));
});

test("multi-lesson diagnostic constant stays readable for legacy reports", () => {
  assert.equal(multiLessonMonthlyExamDiagnostic, "MULTI_LESSON_MONTHLY_EXAM_NOT_YET_ENABLED");
  assert.equal(failureMessage.MULTI_LESSON_MONTHLY_EXAM_NOT_YET_ENABLED,
    "الاختبار الشهري يدعم درساً واحداً حالياً. اختر درساً واحداً.");
});

test("unready lessons and invalid cached packs block without compiling", () => {
  const unready = planMonthlyExamLiveRoute({
    enabled: true,
    readiness: () => ({ lessonGroundingReady: false, activationReady: true }),
    lookup: () => { throw Error("lookup must not run for unready lesson"); },
  });
  assert.deepEqual(unready.blockers, ["source_unreviewed"]);
  assert.ok(unready.devDiagnostics.includes("SOURCE_UNREVIEWED:lesson-01-01"));
  assert.equal(unready.blueprint, undefined);

  const variants = [
    { lookup: () => ({ status: "MISS" as const, reason: "missing", code: "grounding_pack_missing" }), blocker: "grounding_pack_missing" },
    { lookup: () => ({ status: "HIT" as const, pack: lesson01GroundingPack }), blocker: "invalid_grounding_pack" },
    { lookup: () => ({ status: "HIT" as const, pack: lesson01GroundingPack, cacheStatus: "NEEDS_REVIEW", packValid: true, identityMatches: true }), blocker: "invalid_grounding_pack" },
    { lookup: () => ({ status: "HIT" as const, pack: lesson01GroundingPack, cacheStatus: "VALID", packValid: false, identityMatches: true }), blocker: "invalid_grounding_pack" },
    { lookup: () => ({ status: "HIT" as const, pack: lesson01GroundingPack, cacheStatus: "VALID", packValid: true, identityMatches: false }), blocker: "invalid_grounding_pack" },
    { lookup: () => ({ status: "HIT" as const, pack: lesson01GroundingPack, cacheStatus: "VALID", packValid: true, identityMatches: true, sourcePages: [999] }), blocker: "invalid_grounding_pack" },
  ];
  for (const variant of variants) {
    const blocked = planMonthlyExamLiveRoute({ enabled: true, lookup: variant.lookup });
    assert.deepEqual(blocked.blockers, [variant.blocker]);
    assert.equal(blocked.blueprint, undefined);
    assert.equal(blocked.providerEligibility, "BLOCKED");
  }
});

test("monthly gateway blocks disabled generation before grounding or any provider call", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "monthly-route-off-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const { done, get } = postMonthlyRequest(join(dir, "profiles.sqlite3"));
  await done;
  assert.deepEqual(get(), { status: 403, body: { error: "monthly_exam_disabled" }, resolverCalls: 0 });
});

test("monthly route code never reuses the worksheet planner or worksheet source_unreviewed gate", () => {
  const books = readFileSync("server/curriculum/books.ts", "utf8");
  assert.doesNotMatch(books, /grounding\.context\.task !== "worksheet"/u);
  // Monthly exams keep their own guarded branch ahead of the school-assessment
  // and worksheet paths; they never fall through to the worksheet planner.
  assert.match(books, /if \(documentType === "monthly_exam"\) \{/u);
  assert.match(books, /assertMonthlyExamLiveRouteAllowed\(grounding,\s*monthlyEnabled\)/u);
  assert.match(books, /planMonthlyExamLiveRouteFromScope\(/u);
  assert.match(books, /monthlyExamPlan: plan/u);
  assert.match(books, /if \(documentType !== "worksheet" && !lessonPlan\) throw new GenerationError\("unsupported_document_type"\)/u);

  const monthlyModule = readFileSync("src/assessment-generation/monthly-exam-dry-run.ts", "utf8");
  assert.match(monthlyModule, /resolveMonthlyExamBlueprint/u);
  assert.doesNotMatch(monthlyModule, /planTeacherWorksheetGeneration|planLiveRouteWorksheet|createAssessmentBlueprint/u);
});

test("monthly dry run stops before every live boundary with zero calls and no persistence", () => {
  for (const step of ["grounding_regeneration", "budget_reservation", "model_request", "luna_call", "terra_call", "artifact_persistence"]) {
    assert.ok(ready.stoppedBefore.includes(step));
  }
  assert.equal(ready.providerCalls, 0);
  assert.equal(ready.lunaCalls, 0);
  assert.equal(ready.terraCalls, 0);
  assert.equal(ready.budgetReservations, 0);
  assert.equal(ready.persistence, 0);
  assert.equal(ready.groundingRegenerations, 0);
});
