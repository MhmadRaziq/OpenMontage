import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import type { AssessmentBlueprint } from "../src/assessment-style/types.ts";
import { lesson01BlueprintFixtures } from "../src/assessment-style/fixtures.ts";
import {
  calculateAssessmentOutputBudget,
  grade8ScienceCompiledPrompts,
  grade8WorksheetLiveRouteDryRun,
  grade8WorksheetTeacherRequest,
  lesson01GroundingPack,
  maximumAssessmentOutputTokens,
  minimumAssessmentOutputTokens,
  planTeacherWorksheetGeneration,
} from "../src/assessment-generation/index.ts";
import { GenerationError } from "../src/lib/generation-contract.ts";
import { defaultConfig } from "../src/lib/generation.ts";
import { generateCachedOpenAI, providerAttemptId } from "../server/curriculum/cached-openai.ts";
import { openAIPilotStore } from "../server/local/openai-ledger.ts";
import { defaultLimits } from "../server/curriculum/visual-pilot.ts";
import { packVersion } from "../server/curriculum/grounding-pack.ts";
import { defaultOpenAIModels, openAIResponses, type ResponsesMeasuredMetadata } from "../server/openai-responses.ts";
import { syntheticGrounding } from "./fixtures/synthetic-success.ts";

const pages = [8, 9, 10, 11, 12, 13, 14];

function budgetForFixture(key: "worksheet" | "monthly_exam" | "formal_exam") {
  const blueprint = lesson01BlueprintFixtures[key];
  return calculateAssessmentOutputBudget({
    documentType: blueprint.documentType,
    blueprint,
    responseSchema: grade8ScienceCompiledPrompts[key].responseSchema,
  });
}

test("Grade 8 worksheet resolves more output capacity than the failed 4160 cap", () => {
  const plan = grade8WorksheetLiveRouteDryRun;
  assert.equal(plan.outputBudget?.version, "assessment-output-budget-v1");
  assert.equal(plan.outputBudget?.outputLimit, 7300);
  assert.equal(plan.request?.outputLimit, 7300);
  assert.ok(plan.outputBudget!.outputLimit > 4160);
  assert.ok(plan.outputBudget!.outputLimit >= minimumAssessmentOutputTokens);
  assert.ok(plan.outputBudget!.outputLimit <= maximumAssessmentOutputTokens);
  assert.equal(plan.status, "READY");
  assert.equal(plan.strictSchemaConformance, "PASS");
});

test("minimum safe floor and upper provider guardrail are enforced", () => {
  const base = lesson01BlueprintFixtures.worksheet;
  const tiny: AssessmentBlueprint = { ...base, sections: [], questionTypeTargets: [], totalMarks: 1 };
  const emptySchema: Record<string, unknown> = { type: "object", additionalProperties: false, properties: {}, required: [] };
  const floor = calculateAssessmentOutputBudget({ documentType: "worksheet", blueprint: tiny, responseSchema: emptySchema });
  assert.equal(minimumAssessmentOutputTokens, 6000);
  assert.equal(maximumAssessmentOutputTokens, 16_000);
  assert.ok(floor.computedTokens < 6000);
  assert.equal(floor.outputLimit, 6000);

  const huge: AssessmentBlueprint = {
    ...base,
    totalMarks: 200,
    sections: Array.from({ length: 80 }, (_, index) => ({ ...base.sections[0]!, id: `section-${index}`, subpartsAllowed: true })),
    questionTypeTargets: Array.from({ length: 200 }, () => base.questionTypeTargets[0]!),
  };
  const ceiling = calculateAssessmentOutputBudget({ documentType: "final_exam", blueprint: huge,
    responseSchema: grade8ScienceCompiledPrompts.formal_exam.responseSchema, requestedQuestionCount: 500 });
  assert.ok(ceiling.computedTokens > 16_000);
  assert.equal(ceiling.outputLimit, 16_000);
});

test("complexity-aware limits differ by document type and grow with formal exams", () => {
  const worksheet = budgetForFixture("worksheet");
  const monthly = budgetForFixture("monthly_exam");
  const formal = budgetForFixture("formal_exam");
  assert.equal(worksheet.outputLimit, 7000);
  assert.equal(monthly.outputLimit, 7900);
  assert.equal(formal.outputLimit, 9500);
  assert.ok(formal.outputLimit >= monthly.outputLimit);
  assert.ok(monthly.outputLimit > worksheet.outputLimit);
  assert.equal(formal.factors.sectionCount, worksheet.factors.sectionCount + 1);
  assert.ok(formal.factors.nestedPartSlots > worksheet.factors.nestedPartSlots);
});

test("output budget calculation is deterministic", () => {
  const blueprint = lesson01BlueprintFixtures.worksheet;
  const input = { documentType: blueprint.documentType, blueprint,
    responseSchema: grade8ScienceCompiledPrompts.worksheet.responseSchema, requestedQuestionCount: 10 };
  const first = calculateAssessmentOutputBudget(input);
  const second = calculateAssessmentOutputBudget(structuredClone(input));
  assert.deepEqual(first, second);
  assert.equal(first.factors.questionCount, 10);
  assert.equal(first.factors.rubricTokens, 13 * 30);
  assert.equal(first.computedTokens, 7276);
});

test("prompt, schema and validators are untouched by the budget change", () => {
  const plan = grade8WorksheetLiveRouteDryRun;
  assert.equal(plan.promptCompilerVersion, "palestinian-assessment-prompt-v2.1");
  assert.equal(plan.estimatedPromptSize?.estimatedTokens, 7899);
  assert.equal(plan.estimatedPromptSize?.characters, 31596);
  assert.deepEqual(plan.request?.schema, plan.compiledPromptPreview?.responseSchema);
  assert.deepEqual(plan.request?.input[0]?.content[0], {
    type: "input_text", text: plan.compiledPromptPreview!.generationInstructions,
  });
});

test("incomplete max_output_tokens maps to OUTPUT_LIMIT_EXCEEDED after usage is recorded", async (t) => {
  const folder = mkdtempSync(join(tmpdir(), "assessment-output-limit-"));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  const path = join(folder, "budget.sqlite3");
  let calls = 0;
  let metadata: ResponsesMeasuredMetadata | undefined;
  const transport: typeof fetch = async () => {
    calls++;
    return Response.json({ status: "incomplete", incomplete_details: { reason: "max_output_tokens" },
      model: defaultOpenAIModels.generation, usage: { input_tokens: 4443, output_tokens: 4160 }, output: [] });
  };
  const adapter = openAIResponses("test-only-key", transport, { path, limitMicroUsd: 1_000_000 });
  await assert.rejects(adapter({ model: defaultOpenAIModels.generation, name: "assessment", instructions: "fixture",
    input: "fixture", outputLimit: 7300, generationRequestId: "incomplete-attempt",
    schema: { type: "object", additionalProperties: false, properties: {}, required: [] } },
  (_usage, _model, measured) => { metadata = measured; }), (error: unknown) => {
    assert.ok(error instanceof GenerationError);
    assert.equal(error.code, "OUTPUT_LIMIT_EXCEEDED");
    assert.equal(error.diagnostic?.validator, "openai_responses");
    return true;
  });
  assert.equal(calls, 1);
  assert.equal(metadata?.providerStatus, "incomplete");
  assert.equal(metadata?.incompleteReason, "max_output_tokens");

  const db = new DatabaseSync(path);
  const reservation = db.prepare("SELECT status, actual_microusd FROM pilot_budget_reservations WHERE request_id='incomplete-attempt'").get() as
    | { status: string; actual_microusd: number } | undefined;
  assert.equal(reservation?.status, "COMPLETED");
  assert.ok(Number(reservation?.actual_microusd) > 0);
  assert.equal(Number(db.prepare("SELECT COUNT(*) AS n FROM provider_response_diagnostics").get()?.n), 0);
  db.close();
});

test("completed invalid JSON remains a distinct invalid_output diagnostic", async () => {
  const folder = mkdtempSync(join(tmpdir(), "assessment-invalid-json-"));
  try {
    const transport: typeof fetch = async () => Response.json({ status: "completed", model: defaultOpenAIModels.generation,
      usage: { input_tokens: 10, output_tokens: 5 }, output_text: "{not-json" });
    const adapter = openAIResponses("test-only-key", transport, { path: join(folder, "budget.sqlite3"), limitMicroUsd: 1_000_000 });
    await assert.rejects(adapter({ model: defaultOpenAIModels.generation, name: "assessment", instructions: "fixture",
      input: "fixture", outputLimit: 7300, generationRequestId: "invalid-json-attempt",
      schema: { type: "object", additionalProperties: false, properties: {}, required: [] } }, () => {}), (error: unknown) => {
      assert.ok(error instanceof GenerationError);
      assert.equal(error.code, "invalid_output");
      assert.notEqual(error.code, "OUTPUT_LIMIT_EXCEEDED");
      return true;
    });
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
});

test("incomplete provider metadata is retained without partial response text", (t) => {
  const folder = mkdtempSync(join(tmpdir(), "assessment-diagnostic-"));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  const path = join(folder, "diagnostic.sqlite3");
  const store = openAIPilotStore(path);
  t.after(() => store.close());
  store.retainProviderFailure({ attemptId: "logical:generate:8,9:1", requestId: "logical", model: defaultOpenAIModels.generation,
    usage: { inputTokens: 4443, outputTokens: 4160 }, outputLimit: 7300, errorCode: "OUTPUT_LIMIT_EXCEEDED",
    providerRequestId: "provider-1", httpStatus: 200, providerStatus: "incomplete", incompleteReason: "max_output_tokens" });

  const db = new DatabaseSync(path);
  const row = db.prepare("SELECT * FROM provider_response_diagnostics WHERE provider_attempt_id='logical:generate:8,9:1'").get() as
    | Record<string, string> | undefined;
  assert.equal(row?.logical_request_id, "logical");
  assert.equal(row?.provider_request_id, "provider-1");
  assert.equal(row?.http_status, 200);
  assert.equal(row?.structured_response, "{}");
  assert.equal(row?.validation_state, "PROVIDER_INCOMPLETE");
  assert.deepEqual(JSON.parse(row!.usage), { inputTokens: 4443, outputTokens: 4160 });
  assert.deepEqual(JSON.parse(row!.validation_diagnostic), {
    errorCode: "OUTPUT_LIMIT_EXCEEDED", providerStatus: "incomplete", incompleteReason: "max_output_tokens",
    configuredOutputLimit: 7300, inputTokens: 4443, outputTokens: 4160,
    logicalRequestId: "logical", attemptId: "logical:generate:8,9:1",
  });
  assert.doesNotMatch(JSON.stringify(row), /test-only-key|api[_-]?key|authorization/iu);
  db.close();
});

test("live route persists an incomplete diagnostic before throwing", async (t) => {
  const folder = mkdtempSync(join(tmpdir(), "assessment-route-incomplete-"));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  const path = join(folder, "artifacts.sqlite3");
  const store = openAIPilotStore(path);
  t.after(() => store.close());
  const scope = syntheticGrounding();
  scope.provenance.requestId = "route-incomplete-request";
  const config = defaultConfig("worksheet", "synthetic-lesson");
  scope.context.config = config;
  scope.context.input.config = config;
  const pack = { key: "pinned-incomplete-pack", assignmentId: scope.provenance.assignmentId,
    bookEditionId: scope.provenance.bookEditionId, pdfSha256: scope.provenance.pdfSha256,
    unitId: "synthetic-unit", lessonId: "synthetic-lesson", physicalPages: pages,
    printedPages: pages.map((page) => page - 4), lessonTitle: scope.lessons[0]!.title,
    schemaVersion: packVersion.schema, promptVersion: packVersion.prompt, provider: "openai" as const,
    model: defaultOpenAIModels.grounding, groundingMode: "VISUAL_ONLY", generatedAt: new Date(0).toISOString(),
    concepts: [{ id: "c1", label: "مفهوم تجريبي", explanation: "وصف تجريبي", sourcePages: pages }],
    facts: [], definitions: [], relationships: [], scientificNotation: [], tables: [], figures: [],
    learningObjectivesSuggested: [], questionOpportunities: [] };
  assert.equal(store.claim(pack.key, "pack-lease"), true);
  assert.equal(store.store(pack.key, "pack-lease", JSON.stringify(pack)), true);

  let calls = 0;
  const transport: typeof fetch = async () => {
    calls++;
    return Response.json({ status: "incomplete", incomplete_details: { reason: "max_output_tokens" },
      model: defaultOpenAIModels.generation, usage: { input_tokens: 100, output_tokens: 200 }, output: [] },
    { headers: { "x-request-id": "provider-request-1" } });
  };
  const adapter = openAIResponses("test-only-key", transport, { path, limitMicroUsd: 1_000_000 });
  await assert.rejects(generateCachedOpenAI(scope, "never-read.pdf", defaultLimits, defaultOpenAIModels, adapter, store,
    "test-teacher", { cachedPackKeys: { "synthetic-lesson": pack.key }, singleGenerationAttempt: true }), /OUTPUT_LIMIT_EXCEEDED/);
  assert.equal(calls, 1);

  const attemptId = providerAttemptId("route-incomplete-request", "generate", pages, 1);
  const db = new DatabaseSync(path);
  const row = db.prepare("SELECT * FROM provider_response_diagnostics WHERE provider_attempt_id=?").get(attemptId) as
    | Record<string, string> | undefined;
  assert.equal(row?.logical_request_id, "route-incomplete-request");
  assert.equal(row?.provider_request_id, "provider-request-1");
  assert.equal(row?.http_status, 200);
  assert.equal(row?.validation_state, "PROVIDER_INCOMPLETE");
  assert.equal(row?.structured_response, "{}");
  assert.deepEqual(JSON.parse(row!.usage), { inputTokens: 100, outputTokens: 200 });
  const diagnostic = JSON.parse(row!.validation_diagnostic) as Record<string, unknown>;
  assert.equal(diagnostic.errorCode, "OUTPUT_LIMIT_EXCEEDED");
  assert.equal(diagnostic.incompleteReason, "max_output_tokens");
  assert.equal(diagnostic.configuredOutputLimit, 4500);
  assert.equal(diagnostic.attemptId, attemptId);
  const reservation = db.prepare("SELECT status FROM pilot_budget_reservations WHERE request_id=?").get(attemptId) as
    | { status: string } | undefined;
  assert.equal(reservation?.status, "COMPLETED");
  db.close();
});

test("output-budget dry run performs zero provider, budget and persistence work", () => {
  const originalFetch = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = (() => { calls++; throw new Error("provider call attempted"); }) as typeof fetch;
  try {
    const plan = planTeacherWorksheetGeneration({
      request: grade8WorksheetTeacherRequest,
      lookup: () => ({ status: "HIT", pack: lesson01GroundingPack }),
    });
    assert.equal(plan.status, "READY");
    assert.equal(plan.strictSchemaConformance, "PASS");
    assert.equal(plan.request?.outputLimit, 7300);
    assert.ok(plan.outputBudget!.outputLimit > 4160);
    assert.equal(plan.modelCalls, 0);
    assert.deepEqual(plan.stoppedBefore, ["budget_reservation", "model_request", "artifact_persistence"]);
    assert.equal(calls, 0);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
