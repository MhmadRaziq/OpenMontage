import assert from "node:assert/strict";
import { test } from "node:test";
import {
  assertStrictResponseSchema,
  grade8ScienceCompiledPrompts,
  grade8WorksheetLiveRouteDryRun,
  grade8WorksheetTeacherRequest,
  lesson01GroundingPack,
  legacyWorksheetResponse,
  planTeacherWorksheetGeneration,
  validateStrictResponseSchema,
} from "../src/assessment-generation/index.ts";
import { adaptArtifactToAssessmentDocument } from "../src/document-engine/adapter.ts";
import { demoAssessmentProfile, reviewedWorksheetArtifact } from "../src/document-engine/fixtures.ts";
import { renderAssessmentDocument } from "../src/document-engine/renderer.ts";
import { adaptGeneratedAssessmentToArtifact } from "../src/document-engine/structured-adapter.ts";

function record(value: unknown): Record<string, unknown> {
  assert.ok(value && typeof value === "object" && !Array.isArray(value));
  return value as Record<string, unknown>;
}

function at(value: unknown, ...keys: string[]): Record<string, unknown> {
  let current: unknown = value;
  for (const key of keys) current = record(current)[key];
  return record(current);
}

function strict(properties: Record<string, unknown>) {
  return { type: "object", additionalProperties: false, properties, required: Object.keys(properties) };
}

function propertyNames(schema: unknown, names = new Set<string>()): Set<string> {
  if (!schema || typeof schema !== "object") return names;
  const node = schema as Record<string, unknown>;
  if (node.properties && typeof node.properties === "object") {
    const properties = node.properties as Record<string, unknown>;
    for (const key of Object.keys(properties)) names.add(key);
    for (const child of Object.values(properties)) propertyNames(child, names);
  }
  if (Array.isArray(node.items)) node.items.forEach((child) => propertyNames(child, names));
  else if (node.items) propertyNames(node.items, names);
  for (const keyword of ["anyOf", "oneOf", "allOf"] as const) {
    const branches = node[keyword];
    if (Array.isArray(branches)) branches.forEach((child) => propertyNames(child, names));
  }
  return names;
}

test("object without additionalProperties:false fails", () => {
  const schema = { type: "object", properties: { title: { type: "string" } }, required: ["title"] };
  const result = validateStrictResponseSchema(schema);
  assert.equal(result.ok, false);
  assert.ok(result.errors.some((error) => /additionalProperties missing/iu.test(error)));
  assert.throws(() => assertStrictResponseSchema(schema), /additionalProperties missing/iu);
});

test("object with undeclared required key fails", () => {
  const schema = {
    type: "object",
    additionalProperties: false,
    properties: { title: { type: "string" } },
    required: ["title", "ghost"],
  };
  const result = validateStrictResponseSchema(schema);
  assert.equal(result.ok, false);
  assert.ok(result.errors.some((error) => /undeclared property ghost/iu.test(error)));
});

test("object missing a declared property from required fails", () => {
  const schema = {
    type: "object",
    additionalProperties: false,
    properties: { title: { type: "string" }, marks: { type: "integer" } },
    required: ["title"],
  };
  const result = validateStrictResponseSchema(schema);
  assert.equal(result.ok, false);
  assert.ok(result.errors.some((error) => /missing declared property marks/iu.test(error)));
});

test("array item object with unconstrained schema fails", () => {
  const schema = {
    type: "object",
    additionalProperties: false,
    properties: { sections: { type: "array", items: { type: "object" } } },
    required: ["sections"],
  };
  const result = validateStrictResponseSchema(schema);
  assert.equal(result.ok, false);
  assert.ok(result.errors.some((error) => /properties\.sections\.items: additionalProperties missing/iu.test(error)));
  assert.ok(result.errors.some((error) => /properties\.sections\.items: properties missing/iu.test(error)));
  assert.ok(result.errors.some((error) => /properties\.sections\.items: required missing/iu.test(error)));
});

test("original broken {type:object} fixture is caught", () => {
  const result = validateStrictResponseSchema({ type: "object" });
  assert.equal(result.ok, false);
  assert.equal(result.errors.length, 3);
  assert.throws(() => assertStrictResponseSchema({ type: "object" }), /conformance failed/iu);
});

test("nested question/part/item schemas pass", () => {
  const item = strict({ id: { type: "string" }, marks: { type: "integer" } });
  const part = strict({ id: { type: "string" }, items: { type: "array", items: item } });
  const question = strict({
    id: { type: "string" },
    parts: { type: "array", items: part },
    items: { type: "array", items: item },
  });
  const section = strict({ id: { type: "string" }, questions: { type: "array", items: question } });
  const document = strict({ sections: { type: "array", items: section } });
  assert.deepEqual(validateStrictResponseSchema(document), { ok: true, errors: [] });
});

test("worksheet response schema passes strict conformance", () => {
  const schema = grade8ScienceCompiledPrompts.worksheet.responseSchema;
  assert.deepEqual(validateStrictResponseSchema(schema), { ok: true, errors: [] });
  const sectionItems = at(schema, "properties", "sections", "items");
  assert.equal(Object.hasOwn(record(sectionItems.properties), "sections"), false);
  assert.equal((sectionItems.required as string[]).includes("sections"), false);
  assert.equal(Object.hasOwn(record(sectionItems.properties), "questions"), true);
  assert.equal((sectionItems.required as string[]).includes("questions"), true);

  const names = propertyNames(schema);
  for (const field of [
    "metadata", "sections", "questions", "parts", "items", "marks", "expectedAnswer",
    "rubric", "evidenceRefs", "cognitiveLevel", "questionType", "difficulty",
  ]) assert.equal(names.has(field), true, field);
});

test("monthly_exam response schema passes strict conformance", () => {
  assert.deepEqual(validateStrictResponseSchema(grade8ScienceCompiledPrompts.monthly_exam.responseSchema), { ok: true, errors: [] });
});

test("formal_exam response schema passes strict conformance", () => {
  assert.deepEqual(validateStrictResponseSchema(grade8ScienceCompiledPrompts.formal_exam.responseSchema), { ok: true, errors: [] });
});

test("adapter still flattens sections -> questions -> parts -> items", () => {
  const schema = grade8ScienceCompiledPrompts.worksheet.responseSchema;
  const questionItems = at(schema, "properties", "sections", "items", "properties", "questions", "items");
  const variants = questionItems.anyOf;
  assert.ok(Array.isArray(variants));
  assert.equal(variants.length, 2);
  for (const variant of variants) {
    const properties = record(record(variant).properties);
    assert.equal(Object.hasOwn(properties, "parts"), true);
    assert.equal(Object.hasOwn(properties, "items"), true);
  }
  const partItems = at(variants[1], "properties", "parts", "items");
  assert.equal(Object.hasOwn(record(partItems.properties), "items"), true);

  const response = structuredClone(legacyWorksheetResponse);
  const first = response.sections[0]!.questions![0]!;
  const child = { ...first, id: "nested-item", prompt: "فسر دور المجهر في دراسة الخلايا." };
  first.items = undefined;
  first.parts = [{ id: "part-1", marks: first.marks, evidenceRefs: first.evidenceRefs ?? [], items: [child] }];
  const adapted = adaptGeneratedAssessmentToArtifact(response, lesson01GroundingPack, {
    title: response.metadata!.title!,
    instructions: "أجب بخط واضح.",
    lessonId: "lesson-01-01",
  });
  assert.equal(adapted.questions[0]!.id, "nested-item");
  assert.equal(adapted.sections.length, 1);
});

test("legacy artifact still renders after the schema change", () => {
  const document = adaptArtifactToAssessmentDocument(reviewedWorksheetArtifact, {
    template: "worksheet",
    profile: demoAssessmentProfile,
  });
  const student = renderAssessmentDocument(document, "STUDENT", demoAssessmentProfile);
  const teacher = renderAssessmentDocument(document, "TEACHER", demoAssessmentProfile);
  assert.match(student, /المجهر/iu);
  assert.match(teacher, /المجهر/iu);
  assert.equal(student.includes("lesson-01-01:concept:"), false);
});

test("live-route dry run passes the strict-schema assertion and stops before provider work", () => {
  const plan = grade8WorksheetLiveRouteDryRun;
  assert.equal(plan.strictSchemaConformance, "PASS");
  assert.deepEqual(plan.strictSchemaErrors, []);
  assert.deepEqual(validateStrictResponseSchema(plan.request!.schema), { ok: true, errors: [] });
  assert.deepEqual(plan.stoppedBefore, ["budget_reservation", "model_request", "artifact_persistence"]);
  assert.equal(plan.modelCalls, 0);

  const originalFetch = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = (() => { calls += 1; throw new Error("provider call attempted"); }) as typeof fetch;
  try {
    const fresh = planTeacherWorksheetGeneration({
      request: grade8WorksheetTeacherRequest,
      lookup: () => ({ status: "HIT", pack: lesson01GroundingPack }),
    });
    assert.equal(fresh.strictSchemaConformance, "PASS");
    assert.equal(fresh.modelCalls, 0);
    assert.equal(calls, 0);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
