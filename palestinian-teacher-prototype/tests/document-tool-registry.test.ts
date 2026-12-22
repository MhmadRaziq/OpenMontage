import assert from "node:assert/strict";
import { test } from "node:test";
import {
  documentToolRegistry,
  documentToolCapability,
  visibleDocumentToolCards,
  enabledDocumentToolCards,
  supportedDocumentTypes,
  supportedAssessmentTypes,
  documentToolRegistryVersion,
} from "../src/lib/document-tool-registry.ts";

test("document tool registry version", () => {
  assert.equal(documentToolRegistryVersion, "document-tool-registry-v1");
});

test("document tool registry contains all canonical document types", () => {
  const capabilities = Object.values(documentToolRegistry);
  const documentTypes = new Set(capabilities.map((c) => c.documentType));
  assert.ok(documentTypes.has("worksheet"));
  assert.ok(documentTypes.has("exam"));
  assert.ok(documentTypes.has("lesson_plan"));
});

test("document tool registry contains all exam document types", () => {
  const capabilities = Object.values(documentToolRegistry);
  const examTypes = new Set();
  for (const c of capabilities) {
    if (c.assessmentType) examTypes.add(c.assessmentType);
  }
  assert.ok(examTypes.has("daily_exam"));
  assert.ok(examTypes.has("monthly_exam"));
  assert.ok(examTypes.has("daily_exam_2"));
  assert.ok(examTypes.has("final_exam"));
});

test("document tool capability lookup by ID", () => {
  const worksheet = documentToolCapability("worksheet");
  assert.ok(worksheet);
  assert.equal(worksheet.id, "worksheet");
  assert.equal(worksheet.documentType, "worksheet");
  assert.equal(worksheet.enabled, true);

  const monthlyExam = documentToolCapability("monthly_exam");
  assert.ok(monthlyExam);
  assert.equal(monthlyExam.id, "monthly_exam");
  assert.equal(monthlyExam.documentType, "exam");
  assert.equal(monthlyExam.assessmentType, "monthly_exam");
  assert.equal(monthlyExam.enabled, true);

  const midtermExam = documentToolCapability("midterm_exam");
  assert.ok(midtermExam);
  assert.equal(midtermExam.enabled, false);
  assert.equal(midtermExam.disabledReason, "NOT_IMPLEMENTED_MIDTERM_EXAM");

  const lessonPlan = documentToolCapability("lesson_plan");
  assert.ok(lessonPlan);
  assert.equal(lessonPlan.documentType, "lesson_plan");
  assert.equal(lessonPlan.enabled, true);
  assert.equal(lessonPlan.disabledReason, "LESSON_PLAN_PIPELINE_UNAVAILABLE");
});

test("document tool capability lookup for unknown ID returns undefined", () => {
  assert.equal(documentToolCapability("nonexistent"), undefined);
});

test("visible document tool cards includes all enabled routes", () => {
  const cards = visibleDocumentToolCards();
  const ids = new Set(cards.map((c) => c.id));
  assert.ok(ids.has("worksheet"));
  assert.ok(ids.has("lesson_plan"));
  assert.ok(ids.has("daily_exam"));
  assert.ok(ids.has("monthly_exam"));
  assert.ok(ids.has("daily_exam_2"));
  assert.ok(ids.has("final_exam"));
  assert.ok(ids.has("midterm_exam"));
});

test("enabled document tool cards excludes disabled routes", () => {
  const cards = enabledDocumentToolCards();
  const ids = new Set(cards.map((c) => c.id));
  assert.ok(ids.has("worksheet"));
  assert.ok(ids.has("lesson_plan"));
  assert.ok(ids.has("daily_exam"));
  assert.ok(ids.has("monthly_exam"));
  assert.ok(!ids.has("midterm_exam")); // disabled
});

test("supported document types includes worksheet, exam, lesson_plan", () => {
  const types = supportedDocumentTypes();
  assert.ok(types.includes("worksheet"));
  assert.ok(types.includes("exam"));
  assert.ok(types.includes("lesson_plan"));
});

test("supported assessment types includes all exam subtypes", () => {
  const types = supportedAssessmentTypes();
  assert.ok(types.includes("daily_exam"));
  assert.ok(types.includes("monthly_exam"));
  assert.ok(types.includes("daily_exam_2"));
  assert.ok(types.includes("final_exam"));
  assert.ok(!types.includes("midterm_exam")); // disabled
});

test("every document type capability has required fields", () => {
  for (const capability of Object.values(documentToolRegistry)) {
    assert.ok(capability.id);
    assert.ok(capability.labelAr);
    assert.ok(capability.documentType);
    assert.ok(capability.route);
    assert.ok(capability.enabled !== undefined);
    assert.ok(Array.isArray(capability.gradeBands));
    assert.ok(capability.gradeBands.length > 0);
    assert.ok(Array.isArray(capability.subjectArchetypes));
    assert.ok(capability.subjectArchetypes.length > 0);
    assert.ok(capability.sourceScope);
    assert.ok(capability.marksPolicy);
    assert.ok(capability.outputSchema);
    assert.ok(capability.validationPolicy);
    assert.ok(capability.renderer);
    assert.ok(capability.teacherReview);
    assert.ok(capability.printCapability);
  }
});

test("every route has required fields", () => {
  const capabilities = Object.values(documentToolRegistry);
  for (const capability of capabilities) {
    if (capability.enabled) {
      assert.ok(capability.id, "Capability should have an ID");
      assert.ok(capability.documentType, "Capability should have a document type");
    }
  }
});
