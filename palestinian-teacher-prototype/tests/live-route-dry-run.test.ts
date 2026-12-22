import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { DatabaseSync } from "node:sqlite";
import {
  assessmentResponseSchemaVersion,
  grade8WorksheetLiveRouteDryRun,
  grade8WorksheetTeacherRequest,
  lesson01GroundingPack,
  liveRouteDryRunVersion,
  planTeacherWorksheetGeneration,
  promptCompilerVersion,
  qualityValidatorVersion,
  runAssessmentValidationGates,
  UnsupportedLiveRouteRequestError,
  type CompiledAssessmentPrompt,
  type GeneratedAssessmentResponse,
  type GeneratedQuestion,
  type LiveRouteDryRun,
} from "../src/assessment-generation/index.ts";
import { collectAssessableNodes } from "../src/assessment-generation/validators/normalize.ts";
import { defaultGenerationModel } from "../src/lib/generation-model.ts";
import { reviewedWorksheetArtifact, demoAssessmentProfile } from "../src/document-engine/fixtures.ts";
import { adaptArtifactToAssessmentDocument } from "../src/document-engine/adapter.ts";
import { renderAssessmentDocument } from "../src/document-engine/renderer.ts";
import { adaptGeneratedAssessmentToArtifact, structuredResponseAdapterVersion } from "../src/document-engine/structured-adapter.ts";
import { responsesCallFromDryRun } from "../server/curriculum/assessment-route.ts";
import type { ResponsesCall } from "../server/openai-responses.ts";
import { openAIPilotStore } from "../server/local/openai-ledger.ts";

function compiledStructure(plan: LiveRouteDryRun) {
  const text = plan.compiledPromptPreview!.generationInstructions;
  return JSON.parse(text.slice(text.indexOf("\n") + 1)) as Record<string, unknown>;
}

function rubric(marks: number, label: string) {
  return Array.from({ length: marks }, (_, index) => ({
    point: `نقطة تصحيح ${label} ${index + 1} للطالب`,
    marks: 1,
  }));
}

function question(input: {
  id: string;
  kind: string;
  prompt: string;
  marks: number;
  evidenceRefs: string[];
  cognitiveLevel: string;
  difficulty: string;
  expectedAnswer: string;
  options?: string[];
  rubric?: ReturnType<typeof rubric>;
}): GeneratedQuestion {
  return {
    id: input.id,
    kind: input.kind,
    questionType: input.kind,
    prompt: input.prompt,
    problemStatement: null,
    marks: input.marks,
    options: (input.options ?? null) as unknown as GeneratedQuestion["options"],
    expectedAnswer: input.expectedAnswer,
    rubric: input.rubric ?? rubric(input.marks, input.id),
    evidenceRefs: input.evidenceRefs,
    cognitiveLevel: input.cognitiveLevel as GeneratedQuestion["cognitiveLevel"],
    difficulty: input.difficulty as GeneratedQuestion["difficulty"],
    parts: [],
    items: [],
  };
}

/** Schema-valid baseline: one page unused and a small document-level warning only. */
function warningResponse(plan: LiveRouteDryRun): GeneratedAssessmentResponse {
  const sections = plan.blueprint!.sections;
  return withV21ResponseFields({
    metadata: {
      title: "ورقة عمل: المجاهر",
      documentType: "worksheet",
      totalMarks: plan.teacherRequest.config.target,
      durationMinutes: plan.teacherRequest.config.duration,
      sourceLessonIds: ["lesson-01-01"],
    },
    sections: [
      {
        id: sections[0]!.id,
        title: sections[0]!.titleAr,
        marks: sections[0]!.marks,
        evidenceRefs: ["lesson-01-01:page:8"],
        questions: [question({
          id: "q1", kind: "short_answer", marks: sections[0]!.marks, cognitiveLevel: "knowledge", difficulty: "easy",
          prompt: "ما دور ليفينهوك في المشاهدة المجهرية؟",
          evidenceRefs: ["lesson-01-01:concept:leeuwenhoek", "lesson-01-01:objective:1", "lesson-01-01:page:8"],
          expectedAnswer: "ساهم في تطوير المجهر واستخدمه لمراقبة الكائنات الدقيقة.",
          rubric: rubric(4, "ليفينهوك"),
        })],
      },
      {
        id: sections[1]!.id,
        title: sections[1]!.titleAr,
        marks: sections[1]!.marks,
        evidenceRefs: ["lesson-01-01:page:10"],
        questions: [
          question({
            id: "q2", kind: "mcq", marks: sections[1]!.marks - 3, cognitiveLevel: "understanding", difficulty: "balanced",
            prompt: "كيف يحسب التكبير الكلي في المجهر المركب؟",
            evidenceRefs: ["lesson-01-01:concept:compound", "lesson-01-01:fact:leeuwenhoek_magnification", "lesson-01-01:objective:2", "lesson-01-01:page:9"],
            expectedAnswer: "ضرب تكبير المجهر المركب",
            options: ["ضرب تكبير المجهر المركب", "جمع تكبير المجهر المركب", "طرح تكبير المجهر المركب"],
          }),
          question({
            id: "q3", kind: "true_false", marks: 3, cognitiveLevel: "application", difficulty: "challenging",
            prompt: "شاهد هوك خلايا الفلين باستخدام المجهر.",
            evidenceRefs: ["lesson-01-01:concept:hooke_cells", "lesson-01-01:objective:5", "lesson-01-01:page:10"],
            expectedAnswer: "صحيح",
          }),
        ],
      },
      {
        id: sections[2]!.id,
        title: sections[2]!.titleAr,
        marks: sections[2]!.marks,
        evidenceRefs: ["lesson-01-01:page:13"],
        questions: [question({
          id: "q4", kind: "comparison", marks: sections[2]!.marks, cognitiveLevel: "analysis", difficulty: "easy",
          prompt: "قارن بين المجهر الإلكتروني والمجهر المركب من حيث مجال الاستخدام.",
          evidenceRefs: ["lesson-01-01:concept:electron", "lesson-01-01:objective:7", "lesson-01-01:page:13"],
          expectedAnswer: "يستخدم الإلكتروني لدراسة بنية الخلية بدقة أعلى، بينما يستخدم المركب لمراقبة العينات العامة.",
        })],
      },
    ],
  }, plan);
}

function withV21ResponseFields(response: GeneratedAssessmentResponse, plan: LiveRouteDryRun): GeneratedAssessmentResponse {
  const blueprintSections = plan.blueprint!.sections;
  response.sections.forEach((section, index) => {
    section.purpose = section.purpose ?? blueprintSections[index]?.purposeAr ?? null;
    for (const question of section.questions ?? []) question.visualRef = question.visualRef ?? null;
  });
  for (const question of response.questions ?? []) question.visualRef = question.visualRef ?? null;
  return response;
}

function gate(plan: LiveRouteDryRun, response: unknown) {
  return runAssessmentValidationGates({
    response,
    compiledPrompt: { responseSchema: plan.compiledPromptPreview!.responseSchema } as unknown as CompiledAssessmentPrompt,
    blueprint: plan.blueprint!,
    groundingPack: lesson01GroundingPack,
    grade: 8,
    subject: "science",
    requestedMarks: plan.teacherRequest.config.target,
    requestedDuration: plan.teacherRequest.config.duration,
    requestedQuestionCount: plan.teacherSelection.requestedQuestionCount,
  });
}

test("Grade 8 worksheet dry run exposes the exact future structured request", () => {
  const plan = grade8WorksheetLiveRouteDryRun;
  assert.equal(plan.kind, "LIVE-ROUTE DRY RUN");
  assert.equal(plan.version, liveRouteDryRunVersion);
  assert.equal(plan.status, "READY");
  assert.equal(plan.modelCalls, 0);
  assert.equal(plan.documentType, "worksheet");
  assert.equal(plan.lessonId, "lesson-01-01");
  assert.equal(plan.groundingPackStatus, "HIT");
  assert.equal(plan.groundingPack?.packKey, "e6e060f52f9f340d17938baaac8f035e1c750d3efbdb7054cf13c3a755e58eee");
  assert.deepEqual(plan.groundingPack?.physicalPages, [8, 9, 10, 11, 12, 13, 14]);
  assert.equal(plan.groundingPack?.contributionCharacters, plan.estimatedPromptSize?.groundingCharacters);

  const selection = plan.teacherRequest.selection;
  assert.equal(selection.gradeId, "grade-08");
  assert.equal(selection.subjectId, "science");
  assert.equal(selection.assignmentId, "official-375efc827963afb6f9");
  assert.equal(selection.lessonId, "lesson-01-01");
  assert.deepEqual(plan.teacherSelection.selectedLessonIds, ["lesson-01-01"]);
  assert.equal(plan.teacherSelection.requestedMarks, 13);
  assert.equal(plan.teacherSelection.requestedDuration, 45);
  assert.equal(plan.teacherSelection.requestedQuestionCount, 10);
  assert.equal(plan.teacherSelection.difficulty, "balanced");

  assert.equal(plan.promptCompilerVersion, promptCompilerVersion);
  assert.equal(plan.qualityValidatorVersion, qualityValidatorVersion);
  assert.equal(plan.responseSchemaVersion, assessmentResponseSchemaVersion);
  assert.equal(plan.strictSchemaConformance, "PASS");
  assert.deepEqual(plan.strictSchemaErrors, []);
  assert.deepEqual(plan.styleVersions, {
    assessmentStyleVersion: "palestinian-school-v1",
    subjectProfileVersion: "science-v1",
    documentProfileVersion: "worksheet-v2",
    gradeBand: "grades-8-10",
    gradeBandVersion: "grades-8-10-v1",
  });
  assert.equal(plan.estimatedPromptSize?.estimatedTokens, 7899);
  assert.equal(plan.estimatedPromptSize?.characters, 31596);
  assert.match(plan.estimatedPromptSize!.duplicationNotes.join(" "), /No repeated prompt prose detected/iu);

  const request = plan.request!;
  assert.equal(request.model, defaultGenerationModel);
  assert.equal(request.name, "palestinian_teacher_worksheet");
  assert.equal(request.instructions, plan.compiledPromptPreview!.systemInstructions);
  assert.equal(request.input.length, 1);
  assert.equal(request.input[0]!.role, "user");
  assert.deepEqual(request.input[0]!.content[0], {
    type: "input_text", text: plan.compiledPromptPreview!.generationInstructions,
  });
  assert.match(request.input[0]!.content[1]!.text, /"requestedQuestionCount":10/);
  assert.deepEqual(request.schema, plan.compiledPromptPreview!.responseSchema);
  assert.equal(request.cacheKey, undefined, "the future provider request carries compiled input, not an internal grounding cache key");
  assert.equal(request.outputLimit, 7300);
  assert.equal(plan.outputBudget?.outputLimit, request.outputLimit);
  assert.equal(plan.outputBudget?.version, "assessment-output-budget-v1");
  assert.ok(request.outputLimit > 4160);

  const serialized = JSON.stringify(request);
  const sentInput = JSON.stringify(request.input);
  assert.doesNotMatch(serialized, /OPENAI_API_KEY|api[_-]?key|authorization|bearer/iu);
  assert.doesNotMatch(sentInput, /input_image|application\/pdf|base64|data:|ocr_text/iu);
  assert.deepEqual(request.input[0]!.content.map((part) => part.type), ["input_text", "input_text"]);

  const call: ResponsesCall = responsesCallFromDryRun(plan, "attempt-id");
  assert.equal(call.model, request.model);
  assert.equal(call.instructions, request.instructions);
  assert.deepEqual(call.input, request.input);
  assert.deepEqual(call.schema, request.schema);
  assert.equal(call.cacheKey, request.cacheKey);
  assert.equal(call.generationRequestId, "attempt-id");
  assert.equal(call.imagePaths, undefined);
});

test("resolved AssessmentBlueprint is the sole worksheet structure authority", () => {
  const plan = grade8WorksheetLiveRouteDryRun;
  const compiled = compiledStructure(plan);
  const structure = compiled.structure as Record<string, unknown>;
  const blueprint = plan.blueprint!;
  assert.equal(structure.documentType, blueprint.documentType);
  assert.equal(structure.totalMarks, blueprint.totalMarks);
  assert.equal(structure.requestedQuestionCount, 10);
  assert.equal(structure.difficulty, blueprint.difficultyTarget.level);
  assert.deepEqual(structure.sections, blueprint.sections.map((section) => ({
    id: section.id,
    titleAr: section.titleAr,
    marks: section.marks,
    cognitiveLevels: section.cognitiveTargets.filter((target) => target.marks > 0).map((target) => target.level),
    preferredTypes: section.questionTypeTargets.slice(0, 4).map((target) => target.type),
    subpartsAllowed: section.subpartsAllowed,
    answerSpaceAr: section.answerSpace,
    purposeAr: section.purposeAr,
  })));
  assert.deepEqual(structure.coverage, blueprint.coverageTargets);
  assert.deepEqual(structure.visualOpportunities, blueprint.visualOpportunityTargets
    .filter((target) => target.emphasis === "primary").map((target) => target.opportunity));
  assert.ok((structure.preferredTypes as string[]).includes(blueprint.questionTypeTargets[0]!.type));

  assert.equal(plan.teacherSelection.legacyStructureConflict.detected, true);
  const source = String(compiled.generationInstructions);
  assert.doesNotMatch(source, /4 MCQ|3 True.False|3 short answer|four multiple.choice/iu);
  assert.doesNotMatch(JSON.stringify(structure), /"(mcqCount|trueFalseCount|shortCount|universalMix)"/iu);
});

test("cached GroundingPack MISS blocks before compilation and provider work", () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (() => { throw new Error("Terra network call attempted"); }) as typeof fetch;
  try {
    const plan = planTeacherWorksheetGeneration({
      request: grade8WorksheetTeacherRequest,
      lookup: () => ({ status: "MISS", reason: "No cached grounding pack for this lesson." }),
    });
    assert.equal(plan.status, "BLOCKED");
    assert.equal(plan.groundingPackStatus, "MISS");
    assert.equal(plan.modelCalls, 0);
    assert.equal(plan.request, undefined);
    assert.equal(plan.blueprint, undefined);
    assert.equal(plan.compiledPromptPreview, undefined);
    assert.deepEqual(plan.stoppedBefore, ["budget_reservation", "model_request", "artifact_persistence"]);
    assert.match(plan.blockers.join(" "), /No cached grounding pack/iu);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("GroundingPack from another lesson cannot satisfy the pilot route", () => {
  const plan = planTeacherWorksheetGeneration({
    request: grade8WorksheetTeacherRequest,
    lookup: () => ({ status: "HIT", pack: { ...lesson01GroundingPack, lessonId: "lesson-99-99" } }),
  });
  assert.equal(plan.status, "BLOCKED");
  assert.equal(plan.groundingPackStatus, "MISS");
  assert.match(plan.blockers.join(" "), /another lesson/iu);
  assert.equal(plan.request, undefined);
});

test("invalid requested question counts are rejected before lookup or compilation", () => {
  const badCount = structuredClone(grade8WorksheetTeacherRequest);
  badCount.config.rows[0]!.count = 0;
  let lookups = 0;
  assert.throws(() => planTeacherWorksheetGeneration({
    request: badCount,
    lookup: () => { lookups += 1; return { status: "HIT", pack: lesson01GroundingPack }; },
  }), (error: unknown) => error instanceof UnsupportedLiveRouteRequestError && /question count/iu.test(error.message));
  assert.equal(lookups, 0);

  const badMarks = structuredClone(grade8WorksheetTeacherRequest);
  badMarks.config.target = -1;
  assert.throws(() => planTeacherWorksheetGeneration({
    request: badMarks,
    lookup: () => { lookups += 1; return { status: "HIT", pack: lesson01GroundingPack }; },
  }), (error: unknown) => error instanceof UnsupportedLiveRouteRequestError && /target marks/iu.test(error.message));
  assert.equal(lookups, 0);
});

test("dry run makes no provider call, budget reservation or persistence", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "live-route-dry-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const dbPath = join(dir, "ledger.sqlite3");
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (() => { throw new Error("network call attempted during dry run"); }) as typeof fetch;
  try {
    const plan = planTeacherWorksheetGeneration({
      request: grade8WorksheetTeacherRequest,
      lookup: () => ({ status: "HIT", pack: lesson01GroundingPack }),
    });
    assert.equal(plan.status, "READY");
    assert.equal(plan.modelCalls, 0);
  } finally {
    globalThis.fetch = originalFetch;
  }

  const store = openAIPilotStore(dbPath);
  store.close();
  const db = new DatabaseSync(dbPath);
  for (const table of ["ai_usage_events", "pilot_budget_reservations", "provider_response_diagnostics"]) {
    assert.equal(Number(db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get()?.n), 0, table);
  }
  db.close();

  const source = readFileSync("src/assessment-generation/live-route.ts", "utf8");
  assert.doesNotMatch(source, /\bfetch\s*\(|reserveBudget|openAIPilotStore|provider_response_diagnostics/iu);
  assert.doesNotMatch(source, /from ["'][^"']*(openai-responses|openai-ledger|guarded-openai|visual-pilot)/iu);
});

test("ordered gates accept warnings but reject schema, evidence, quality and document failures", () => {
  const plan = grade8WorksheetLiveRouteDryRun;
  const baseline = warningResponse(plan);
  const accepted = gate(plan, baseline);
  assert.equal(accepted.status, "WARNING");
  assert.equal(accepted.stage, "complete");
  assert.equal(accepted.schema.ok, true);
  assert.equal(accepted.documentErrors.length, 0);
  assert.equal(accepted.findings.some((finding) => finding.severity === "FAIL"), false);
  assert.ok(accepted.findings.some((finding) => finding.code === "page_coverage_diagnostic" && finding.severity === "WARNING"));
  assert.ok(accepted.documentWarnings.some((warning) => /teacher requested 10/iu.test(warning)));

  const schemaFailure = gate(plan, { ...structuredClone(baseline), sections: baseline.sections.slice(0, 2) });
  assert.equal(schemaFailure.status, "FAIL");
  assert.equal(schemaFailure.stage, "schema");

  const missingAnswer = structuredClone(baseline);
  missingAnswer.sections[0]!.questions![0]!.expectedAnswer = "";
  assert.equal(gate(plan, missingAnswer).stage, "schema");

  const unsupported = structuredClone(baseline);
  unsupported.sections[0]!.questions![0]!.evidenceRefs = ["lesson-01-01:concept:not_in_pack"];
  const evidenceFailure = gate(plan, unsupported);
  assert.equal(evidenceFailure.status, "FAIL");
  assert.equal(evidenceFailure.stage, "evidence");
  assert.ok(evidenceFailure.evidenceFindings.some((finding) => finding.code === "unsupported_evidence_ref"));

  const wrongLesson = structuredClone(baseline);
  wrongLesson.sections[0]!.questions![0]!.evidenceRefs = ["lesson-02-01:concept:leeuwenhoek"];
  const wrongLessonFailure = gate(plan, wrongLesson);
  assert.equal(wrongLessonFailure.status, "FAIL");
  assert.equal(wrongLessonFailure.stage, "evidence");

  const ambiguous = structuredClone(baseline);
  ambiguous.sections[1]!.questions![0]!.options = [
    "ضرب تكبير المجهر المركب", "ضرب تكبير المجهر المركب", "جمع تكبير المجهر المركب",
  ];
  const ambiguousFailure = gate(plan, ambiguous);
  assert.equal(ambiguousFailure.status, "FAIL");
  assert.equal(ambiguousFailure.stage, "quality");
  assert.ok(ambiguousFailure.findings.some((finding) => finding.code === "ambiguous_mcq"));

  const badRubric = structuredClone(baseline);
  badRubric.sections[0]!.questions![0]!.rubric = rubric(3, "ليفينهوك");
  const rubricFailure = gate(plan, badRubric);
  assert.equal(rubricFailure.status, "FAIL");
  assert.equal(rubricFailure.stage, "quality");
  assert.ok(rubricFailure.findings.some((finding) => finding.code === "rubric_mark_mismatch"));

  const duplicate = structuredClone(baseline);
  duplicate.sections[0]!.questions!.push(structuredClone(duplicate.sections[0]!.questions![0]!));
  const duplicateFailure = gate(plan, duplicate);
  assert.equal(duplicateFailure.status, "FAIL");
  assert.equal(duplicateFailure.stage, "quality");
  assert.ok(duplicateFailure.findings.some((finding) => finding.code === "duplicate_question"));

  const documentFailure = gate(plan, { ...structuredClone(baseline), metadata: {
    ...baseline.metadata!, sourceLessonIds: [],
  } });
  assert.equal(documentFailure.status, "FAIL");
  assert.equal(documentFailure.stage, "document");
  assert.ok(documentFailure.documentErrors.some((error) => /sourceLessonIds/iu.test(error)));
});

test("structured adapter flattens nested parts/items into the frozen worksheet renderer", () => {
  const response = warningResponse(grade8WorksheetLiveRouteDryRun);
  const first = response.sections[0]!.questions![0]!;
  first.items = undefined;
  first.parts = [{
    id: "part-1",
    marks: 4,
    items: [
      question({
        id: "q1a", kind: "definition", marks: 2, cognitiveLevel: "knowledge", difficulty: "easy",
        prompt: "عرّف المجهر المركب بعبارة واضحة.",
        evidenceRefs: ["lesson-01-01:concept:compound", "lesson-01-01:objective:2"],
        expectedAnswer: "مجهر يستخدم عدستين للتكبير.",
        rubric: rubric(2, "التعريف"),
      }),
      question({
        id: "q1b", kind: "explanation", marks: 2, cognitiveLevel: "understanding", difficulty: "balanced",
        prompt: "فسر سبب استخدام المجهر لمراقبة العينات الصغيرة.",
        evidenceRefs: ["lesson-01-01:concept:model", "lesson-01-01:objective:8"],
        expectedAnswer: "لأن العينات الصغيرة لا تُرى بالعين المجردة.",
        rubric: rubric(2, "التعليل"),
      }),
    ],
  }];

  assert.equal(collectAssessableNodes(response).length, 5);
  const adapted = adaptGeneratedAssessmentToArtifact(response, lesson01GroundingPack, {
    title: response.metadata!.title!,
    instructions: "أجب عن الأسئلة الآتية بخط واضح.",
    lessonId: "lesson-01-01",
  });
  assert.equal(adapted.questions.length, 5);
  assert.deepEqual(adapted.questions.slice(0, 2).map((entry) => entry.id), ["q1a", "q1b"]);
  assert.equal(adapted.questions[2]!.type, "mcq");
  assert.equal(adapted.questions[2]!.options.length, 3);
  assert.ok(adapted.questions[0]!.sources?.some((source) => source.page === 9));
  assert.equal(adapted.questions[0]!.sourceEvidence?.length, 2);

  const artifact = { ...reviewedWorksheetArtifact, ...adapted };
  const document = adaptArtifactToAssessmentDocument(artifact, { template: "worksheet", profile: demoAssessmentProfile });
  const student = renderAssessmentDocument(document, "STUDENT", demoAssessmentProfile);
  const teacher = renderAssessmentDocument(document, "TEACHER", demoAssessmentProfile);
  assert.match(student, /المجهر المركب/iu);
  assert.match(teacher, /التعريف/iu);
  assert.doesNotMatch(student, /lesson-01-01:concept:/iu);
  assert.doesNotMatch(teacher, /lesson-01-01:objective:/iu);
  assert.equal(structuredResponseAdapterVersion, "assessment-response-adapter-v2.1");
});

test("live route uses one compiled prompt and blocks FAIL before persistence", () => {
  const cached = readFileSync("server/curriculum/cached-openai.ts", "utf8");
  assert.match(cached, /assessmentEngineApplies\(scope, options\.useAssessmentEngine === true\)/);
  assert.match(cached, /const assessmentPlan = !monthlyPlan && assessmentEngineApplies\([\s\S]*?\?\s*planLiveRouteWorksheet\(/u);
  assert.match(cached, /responsesCallFromDryRun\(plan/);
  assert.match(cached, /else if \(assessmentPlan\) \{\s*document = await generateAssessment/);
  assert.match(cached, /const base = buildCachedGenerationSpec/);

  const failIndex = cached.indexOf('if (gate.status === "FAIL")');
  const adapterIndex = cached.indexOf("adaptGeneratedAssessmentToArtifact(response");
  const artifactIndex = cached.indexOf("assembleVisualArtifact(");
  assert.ok(failIndex > -1 && adapterIndex > failIndex && artifactIndex > failIndex);

  const books = readFileSync("server/curriculum/books.ts", "utf8");
  assert.match(books, /useAssessmentEngine: !lessonPlan && !options\.resolveGrounding/);
  assert.match(books, /claimLogical\(principal\.id, token, fingerprint\)/);
  assert.match(books, /REQUEST_ALREADY_IN_PROGRESS/);

  const main = readFileSync("src/main.tsx", "utf8");
  assert.match(main, /if \(running\.current\) return;/);
  assert.match(main, /unresolvedGeneration\.current/);
  assert.match(main, /generationRequestId = unresolvedGeneration\.current\.id/);
});

test("duplicate live request keeps one in-flight claim and cannot be replaced", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "live-route-idempotency-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const path = join(dir, "ledger.sqlite3");
  const store = openAIPilotStore(path);
  const id = "33333333-3333-4333-8333-333333333333";
  const fingerprint = "grade-08|lesson-01-01|worksheet";
  assert.equal(store.claimLogical("teacher-a", id, fingerprint).status, "OWNED");
  assert.equal(store.claimLogical("teacher-a", id, fingerprint).status, "IN_PROGRESS");
  assert.equal(store.claimLogical("teacher-a", id, "different").status, "CONFLICT");
  store.finishLogical("teacher-a", id, "artifact-id");
  store.close();

  const reopened = openAIPilotStore(path);
  const completed = reopened.claimLogical("teacher-a", id, fingerprint);
  assert.equal(completed.status, "COMPLETED");
  assert.equal(completed.artifact_id, "artifact-id");
  assert.equal(completed.request_fingerprint, fingerprint);
  reopened.close();
});
