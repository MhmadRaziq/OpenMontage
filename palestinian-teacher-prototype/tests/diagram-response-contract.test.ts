import assert from "node:assert/strict";
import { test } from "node:test";
import { lesson01BlueprintFixtures } from "../src/assessment-style/fixtures.ts";
import {
  assertStrictResponseSchema,
  compileAssessmentPrompt,
  grade8ScienceCompiledPrompts,
  grade8SciencePromptInputs,
  grade8WorksheetLiveRouteDryRun,
  lesson01GroundingPack,
  resolveVisualReference,
  validateResponseSchema,
  validateStrictResponseSchema,
  v21Grade8WorksheetResponse,
  type GeneratedAssessmentResponse,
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
  return record(valueAt(value, ...keys));
}

function valueAt(value: unknown, ...keys: string[]): unknown {
  let current: unknown = value;
  for (const key of keys) current = record(current)[key];
  return current;
}

function questionVariants(schema: Record<string, unknown>): Record<string, unknown>[] {
  const question = at(schema, "properties", "sections", "items", "properties", "questions", "items");
  assert.ok(Array.isArray(question.anyOf));
  return question.anyOf.map((variant) => record(variant));
}

function response(): GeneratedAssessmentResponse {
  return structuredClone(v21Grade8WorksheetResponse);
}

const liveSchema = grade8WorksheetLiveRouteDryRun.compiledPromptPreview!.responseSchema;

function toNonDiagram(candidate: GeneratedAssessmentResponse): void {
  const question = candidate.sections[1]!.questions![1]!;
  question.kind = "explanation";
  question.questionType = "explanation";
  question.visualRef = null;
  question.items = [];
}

test("worksheet question schema uses nested anyOf with no root anyOf", () => {
  const schema = grade8ScienceCompiledPrompts.worksheet.responseSchema;
  assert.equal(Object.hasOwn(schema, "anyOf"), false);
  const variants = questionVariants(schema);
  assert.equal(variants.length, 2);

  for (const variant of variants) {
    assert.equal(variant.type, "object");
    assert.equal(variant.additionalProperties, false);
    const required = variant.required as string[];
    for (const property of Object.keys(record(variant.properties))) {
      assert.equal(required.includes(property), true, `missing required property ${property}`);
    }
    assert.equal(required.some((property) => !Object.hasOwn(record(variant.properties), property)), false);
  }

  const diagram = variants[0]!;
  const standard = variants[1]!;
  assert.deepEqual(valueAt(diagram, "properties", "questionType", "enum"), ["diagram"]);
  assert.equal(valueAt(diagram, "properties", "items", "minItems"), 1);
  const standardTypes = valueAt(standard, "properties", "questionType", "enum") as string[];
  assert.equal(standardTypes.includes("diagram"), false);
  assert.ok(standardTypes.length > 0);
});

test("diagram question minItems rejects an empty canonical ref item list", () => {
  assert.equal(validateResponseSchema(response(), liveSchema).ok, true);

  const empty = response();
  empty.sections[1]!.questions![1]!.items = [];
  const result = validateResponseSchema(empty, liveSchema);
  assert.equal(result.ok, false);
  assert.ok(result.errors.some((error) => /fewer than minItems/u.test(error)), result.errors.join("\n"));
});

test("canonical visual refs are the selected lesson's grounded figures and tables", () => {
  const schema = grade8ScienceCompiledPrompts.worksheet.responseSchema;
  const variants = questionVariants(schema);
  const expected = [
    ...lesson01GroundingPack.figures.map((_, index) => `lesson-01-01:figure:${index + 1}`),
    ...lesson01GroundingPack.tables.map((_, index) => `lesson-01-01:table:${index + 1}`),
  ];
  assert.deepEqual(expected, [
    "lesson-01-01:figure:1",
    "lesson-01-01:figure:2",
    "lesson-01-01:figure:3",
    "lesson-01-01:figure:4",
    "lesson-01-01:figure:5",
  ]);
  assert.deepEqual(valueAt(variants[0]!, "properties", "visualRef", "enum"), expected);
  assert.deepEqual(valueAt(variants[1]!, "properties", "visualRef", "enum"), [...expected, null]);
});

test("invented visual refs are rejected by the schema and renderer resolver", () => {
  for (const invented of [
    "https://example.com/figure.png",
    "assets/page-011.jpg",
    "lesson-01-01:figure:99",
    "lesson-01-01:concept:pond_organisms",
  ]) {
    const candidate = response();
    candidate.sections[1]!.questions![1]!.visualRef = invented;
    assert.equal(validateResponseSchema(candidate, liveSchema).ok, false, invented);
    assert.equal(resolveVisualReference(invented, lesson01GroundingPack), undefined, invented);
  }
  const resolved = resolveVisualReference("lesson-01-01:figure:3", lesson01GroundingPack);
  assert.ok(resolved);
  assert.equal(resolved.kind, "figure");
});

test("no usable visual refs excludes diagram from the compiled contract", () => {
  const compiled = compileAssessmentPrompt({
    ...grade8SciencePromptInputs.worksheet,
    requestedDuration: 45,
    groundingPack: { ...lesson01GroundingPack, figures: [], tables: [] },
  });
  const variants = questionVariants(compiled.responseSchema);
  assert.equal(variants.length, 1);
  assert.equal((valueAt(variants[0]!, "properties", "questionType", "enum") as string[]).includes("diagram"), false);
  assert.deepEqual(valueAt(variants[0]!, "properties", "visualRef", "enum"), [null]);

  const withDiagram = response();
  assert.equal(validateResponseSchema(withDiagram, compiled.responseSchema).ok, false);

  const withoutDiagram = response();
  toNonDiagram(withoutDiagram);
  assert.equal(validateResponseSchema(withoutDiagram, compiled.responseSchema).ok, true);
});

test("non-diagram questions keep empty items valid", () => {
  const nonDiagram = response();
  toNonDiagram(nonDiagram);
  assert.equal(validateResponseSchema(nonDiagram, liveSchema).ok, true);
});

test("compiled prompt states the compact diagram contract exactly", () => {
  const instructions = grade8ScienceCompiledPrompts.worksheet.generationInstructions;
  const compact = [
    "Use questionType=diagram only when one of the supplied allowed visual references is selected.",
    "A diagram question must contain at least one assessable item.",
    "Never invent visual references.",
  ].join(" ");
  assert.ok(instructions.includes(compact), instructions);
});

test("worksheet, monthly and formal strict schemas pass with nested anyOf", () => {
  for (const key of ["worksheet", "monthly_exam", "formal_exam"] as const) {
    const schema = grade8ScienceCompiledPrompts[key].responseSchema;
    assert.deepEqual(validateStrictResponseSchema(schema), { ok: true, errors: [] });
    assert.equal(Object.hasOwn(schema, "anyOf"), false, key);
    assert.equal(questionVariants(schema).length, 2, key);
    assert.doesNotThrow(() => assertStrictResponseSchema(schema), key);
  }
});

test("strict assertion rejects if/then/else and other unsupported keywords", () => {
  const keywords = ["if", "then", "else", "allOf", "not", "dependentRequired", "dependentSchemas"] as const;
  for (const keyword of keywords) {
    const schema = {
      type: "object",
      additionalProperties: false,
      properties: { value: { type: "string", [keyword]: {} } },
      required: ["value"],
    };
    const result = validateStrictResponseSchema(schema);
    assert.equal(result.ok, false, keyword);
    assert.ok(result.errors.some((error) => error.includes(`unsupported keyword ${keyword}`)), result.errors.join("\n"));
    assert.throws(() => assertStrictResponseSchema(schema), /conformance failed/iu, keyword);
  }
});

test("canonical diagram response still adapts and renders without exposing refs", () => {
  const artifact = adaptGeneratedAssessmentToArtifact(response(), lesson01GroundingPack, {
    title: "ورقة عمل علوم: المجاهر",
    instructions: "أجب عن الأسئلة الآتية.",
    lessonId: "lesson-01-01",
  });
  const document = adaptArtifactToAssessmentDocument({ ...reviewedWorksheetArtifact, ...artifact }, {
    template: "worksheet",
    blueprint: lesson01BlueprintFixtures.worksheet,
  });
  const html = renderAssessmentDocument(document, "STUDENT", demoAssessmentProfile);
  assert.match(html, /assessment-figure--grounded/u);
  assert.doesNotMatch(html, /lesson-01-01:/u);
});

test("legacy flat worksheets still render without the sectioned diagram contract", () => {
  const legacy = { ...reviewedWorksheetArtifact, sections: undefined };
  const document = adaptArtifactToAssessmentDocument(legacy, {
    template: "worksheet",
    profile: demoAssessmentProfile,
  });
  const html = renderAssessmentDocument(document, "STUDENT", demoAssessmentProfile);
  for (const question of legacy.questions) assert.ok(html.includes(question.prompt));
  assert.doesNotMatch(html, /lesson-01-01:/u);
});
