import assert from "node:assert/strict";
import { test } from "node:test";
import {
  GenerationDispatcher,
  dispatchGeneration,
  type DispatchRequest,
} from "../server/curriculum/generation-dispatcher.ts";

function makeRequest(overrides: Partial<DispatchRequest> = {}): DispatchRequest {
  return {
    teacherId: "teacher-1",
    curriculum: {
      gradeId: "grade-8",
      subjectId: "science",
      lessonId: "lesson-01-01",
      lessonIds: ["lesson-01-01"],
    },
    task: "worksheet",
    config: {
      rows: [
        { type: "mcq", enabled: true, count: 5, marks: 1 },
        { type: "short", enabled: true, count: 3, marks: 2 },
      ],
      target: 11,
      duration: 45,
      difficulty: "balanced",
      approach: "guided",
      instructions: "Answer all questions",
      lessonIds: ["lesson-01-01"],
    },
    mode: "mock",
    ...overrides,
  };
}

test("GenerationDispatcher version", () => {
  // Just verify the module loads
  const dispatcher = new GenerationDispatcher();
  assert.ok(dispatcher);
});

test("dispatcher handles worksheet request", () => {
  const dispatcher = new GenerationDispatcher();
  const result = dispatcher.dispatch(makeRequest({ task: "worksheet", documentType: "worksheet" }));
  assert.ok(result);
  assert.equal(result.route, "WORKSHEET_GROUNDED");
  assert.equal(result.engineVersion, "dispatcher-v1");
  assert.equal(result.gateVersion, "assessment-validation-gates-v2.1");
  assert.ok(result.devOverride === false);
});

test("dispatcher handles exam request", () => {
  const dispatcher = new GenerationDispatcher();
  const result = dispatcher.dispatch(makeRequest({ task: "exam", documentType: "exam", assessmentType: "monthly_exam" }));
  assert.ok(result);
  assert.equal(result.route, "ASSESSMENT_GROUNDED");
  assert.equal(result.engineVersion, "dispatcher-v1");
});

test("dispatcher handles lesson_plan request", () => {
  const dispatcher = new GenerationDispatcher();
  const result = dispatcher.dispatch(makeRequest({ task: "lesson_plan", documentType: "lesson_plan" }));
  assert.ok(result);
  assert.equal(result.route, "LESSON_PLAN_GROUNDED");
  assert.equal(result.engineVersion, "dispatcher-v1");
});

test("dispatcher handles dev override", () => {
  const dispatcher = new GenerationDispatcher();
  const result = dispatcher.dispatch(makeRequest({ task: "worksheet", documentType: "worksheet", devOverride: true }));
  assert.ok(result);
  assert.equal(result.devOverride, true);
  assert.equal(result.sourceReviewStatus, "DEV_OVERRIDE");
  assert.equal(result.groundingMode, "VISUAL_ONLY");
});

test("dispatcher handles daily_exam", () => {
  const dispatcher = new GenerationDispatcher();
  const result = dispatcher.dispatch(makeRequest({ task: "exam", documentType: "exam", assessmentType: "daily_exam" }));
  assert.ok(result);
  assert.equal(result.route, "ASSESSMENT_GROUNDED");
});

test("dispatcher handles monthly_exam", () => {
  const dispatcher = new GenerationDispatcher();
  const result = dispatcher.dispatch(makeRequest({ task: "exam", documentType: "exam", assessmentType: "monthly_exam" }));
  assert.ok(result);
  assert.equal(result.route, "ASSESSMENT_GROUNDED");
});

test("dispatcher handles daily_exam_2", () => {
  const dispatcher = new GenerationDispatcher();
  const result = dispatcher.dispatch(makeRequest({ task: "exam", documentType: "exam", assessmentType: "daily_exam_2" }));
  assert.ok(result);
  assert.equal(result.route, "ASSESSMENT_GROUNDED");
});

test("dispatcher handles final_exam", () => {
  const dispatcher = new GenerationDispatcher();
  const result = dispatcher.dispatch(makeRequest({ task: "exam", documentType: "exam", assessmentType: "final_exam" }));
  assert.ok(result);
  assert.equal(result.route, "ASSESSMENT_GROUNDED");
});

test("dispatchGeneration wrapper function works", () => {
  const dispatcher = new GenerationDispatcher();
  const result = dispatchGeneration(dispatcher, makeRequest({ task: "worksheet", documentType: "worksheet" }));
  assert.ok(result);
  assert.equal(result.route, "WORKSHEET_GROUNDED");
});

test("dispatcher generates artifact with ID", () => {
  const dispatcher = new GenerationDispatcher();
  const result = dispatcher.dispatch(makeRequest({ task: "worksheet", documentType: "worksheet" }));
  assert.ok(result.artifact);
  assert.ok(result.artifact.id);
  assert.ok(result.artifact.id.startsWith("artifact-"));
});
