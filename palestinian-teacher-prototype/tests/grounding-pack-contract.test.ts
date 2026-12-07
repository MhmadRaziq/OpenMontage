import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { packIdentity, packInstructions, packSchema, packVersion, validatePack,
  GROUNDING_ID_PATTERN, GROUNDING_MAX_COLLECTION_ITEMS, GROUNDING_MAX_OBJECTIVES,
  GROUNDING_MAX_OBJECTIVE_LENGTH, GROUNDING_MAX_TEXT_LENGTH } from "../server/curriculum/grounding-pack.ts";
import { openAIPilotStore } from "../server/local/openai-ledger.ts";
import type { PageSource } from "../server/curriculum/visual-pilot.ts";
import { syntheticGrounding, syntheticPack } from "./fixtures/synthetic-success.ts";

const pages = [8, 9, 10, 11, 12, 13, 14];
const schemaAt = (schema: Record<string, any>, path: string[]) => path.reduce((value, key) => value[key], schema);
const allowlisted = (pattern: string, value: string) => new RegExp(pattern).test(value);

function fixture() {
  return { ...syntheticPack(),
    concepts: [{ id: "c1", label: "مفهوم تجريبي", explanation: "وصف تجريبي", sourcePages: [8, 9] }],
    questionOpportunities: [{ conceptIds: ["c1"], suggestedType: "short", sourcePages: [9] }],
    learningObjectivesSuggested: ["أن يفسر المفهوم العلمي"] };
}

test("Terra schema encodes validator cardinality, bounds, IDs, pages and required properties", () => {
  const schema = packSchema(pages) as Record<string, any>;
  const props = schema.properties;
  assert.deepEqual(schema.required, Object.keys(props));
  assert.equal(schema.additionalProperties, false);
  assert.equal(props.concepts.minItems, 1);
  assert.equal(props.concepts.maxItems, GROUNDING_MAX_COLLECTION_ITEMS);
  for (const name of ["facts", "definitions", "relationships", "scientificNotation", "tables", "figures"])
    assert.equal(props[name].maxItems, GROUNDING_MAX_COLLECTION_ITEMS, `${name} collection cap`);
  assert.equal(props.learningObjectivesSuggested.maxItems, GROUNDING_MAX_OBJECTIVES);
  assert.equal(props.questionOpportunities.maxItems, GROUNDING_MAX_COLLECTION_ITEMS);

  const concept = props.concepts.items.properties;
  assert.equal(concept.id.pattern, GROUNDING_ID_PATTERN);
  assert.equal(allowlisted(concept.id.pattern, "c_01-A"), true);
  assert.equal(allowlisted(concept.id.pattern, "غير صالح"), false);
  assert.equal(allowlisted(concept.label.pattern, "مفهوم علمي"), true);
  assert.equal(allowlisted(concept.label.pattern, "plain latin"), true, "Arabic semantics stay in prompt and validator");
  assert.equal(allowlisted(concept.label.pattern, ""), false);
  assert.equal(allowlisted(concept.explanation.pattern, "ن".repeat(GROUNDING_MAX_TEXT_LENGTH)), true);
  assert.equal(allowlisted(concept.explanation.pattern, "ن".repeat(GROUNDING_MAX_TEXT_LENGTH + 1)), false);
  assert.deepEqual(concept.sourcePages, { type: "array", minItems: 1, maxItems: pages.length,
    items: { type: "integer", enum: pages } });
  assert.equal(concept.sourcePages.minItems, 1);
  for (const name of ["facts", "definitions", "relationships", "scientificNotation", "tables", "figures"])
    assert.deepEqual(props[name].items.properties.sourcePages.items.enum, pages, `${name} page allowlist`);
  assert.equal(allowlisted(props.learningObjectivesSuggested.items.pattern, "هدف عربي"), true);
  assert.equal(allowlisted(props.learningObjectivesSuggested.items.pattern, "objective in English"), true,
    "Arabic semantics stay in prompt and validator");
  assert.equal(allowlisted(props.learningObjectivesSuggested.items.pattern, ""), false);
  assert.equal(allowlisted(props.learningObjectivesSuggested.items.pattern, "ن".repeat(GROUNDING_MAX_OBJECTIVE_LENGTH + 1)), false);
  assert.equal(allowlisted(props.tables.items.properties.title.pattern, ""), true);
  assert.equal(allowlisted(props.tables.items.properties.title.pattern, "عنوان".repeat(GROUNDING_MAX_TEXT_LENGTH + 1)), false);

  const opportunity = props.questionOpportunities.items.properties;
  assert.equal(opportunity.conceptIds.minItems, 1);
  assert.equal(opportunity.conceptIds.items.pattern, GROUNDING_ID_PATTERN);
  assert.deepEqual(opportunity.suggestedType.enum, ["mcq", "true_false", "short", "problem"]);
  assert.equal(opportunity.sourcePages.minItems, 1);
  assert.deepEqual(opportunity.sourcePages.items.enum, pages);
});

test("Terra schema physical-page allowlist is derived from each request", () => {
  const first = packSchema(pages) as Record<string, any>;
  const secondPages = [50, 51, 52];
  const second = packSchema(secondPages) as Record<string, any>;
  const firstEnum = schemaAt(first, ["properties", "concepts", "items", "properties", "sourcePages", "items", "enum"]);
  const secondEnum = schemaAt(second, ["properties", "questionOpportunities", "items", "properties", "sourcePages", "items", "enum"]);
  assert.deepEqual(firstEnum, pages);
  assert.deepEqual(secondEnum, secondPages);
  assert.equal(firstEnum.includes(50), false);
  assert.equal(secondEnum.includes(8), false);
  assert.throws(() => packSchema([]), /invalid_grounding_page_allowlist/);
});

test("Terra prompt states page, ID, reference, empty-array, Arabic and source-fidelity rules", () => {
  const prompt = packInstructions(pages);
  for (const clause of ["physical page numbers supplied in physicalPages [8, 9, 10, 11, 12, 13, 14]",
    "never invent, infer, or cite another page", "unique within its collection", "ASCII letters, digits, underscore or hyphen",
    "length 1–30", "must be non-empty", "contain no duplicates", "reference IDs in the returned concepts collection",
    "supported by at least one concept referenced", "cite each physical page at most once", "Return []",
    "concepts must contain at least one", "Concept labels and learning objectives must contain Arabic",
    "manufacture items to fill a collection", "Only include information supported"])
    assert.ok(prompt.includes(clause), `missing prompt clause: ${clause}`);
  assert.equal(prompt.includes("assignmentId"), false);
  assert.equal(prompt.includes("pdfSha256"), false);
});

test("synthetic valid GroundingPack meets the provider schema shape and production validator", () => {
  const pack = fixture();
  assert.deepEqual(validatePack(pack, pages), pack);
});

test("production semantic guards still reject invalid synthetic packs", () => {
  const expectInvalid = (pack: unknown, allowed = pages) => assert.throws(() => validatePack(pack, allowed), /invalid_grounding_pack/);
  expectInvalid({ ...fixture(), concepts: [{ ...fixture().concepts[0], sourcePages: [15] }] });
  const duplicate = fixture();
  duplicate.concepts.push({ ...duplicate.concepts[0], label: "مفهوم آخر" });
  expectInvalid(duplicate);
  expectInvalid({ ...fixture(), questionOpportunities: [{ conceptIds: ["missing"], suggestedType: "short", sourcePages: [8] }] });
  expectInvalid({ ...fixture(), concepts: [{ ...fixture().concepts[0], label: "English only" }] });
  expectInvalid({ ...fixture(), concepts: [] });
  expectInvalid({ ...fixture(), questionOpportunities: [{ conceptIds: ["c1"], suggestedType: "short", sourcePages: [10] }] });
});

test("prompt/schema version changes isolate the previous invalid cache identity", (t) => {
  const scope = syntheticGrounding();
  const lesson = scope.lessons[0];
  const sourcePages: PageSource[] = scope.pages.map((page) => ({ ...page, printedPage: page.physicalPage - 4,
    text: "synthetic text" })) as PageSource[];
  assert.deepEqual(packVersion, { schema: "2", prompt: "2" });
  const current = packIdentity(scope, lesson, sourcePages, "gpt-6.1-terra");
  const oldInvalidKey = "a028f79f8de2f7c1e2e64294c051a4e7982c9606d6b24eeedf16e1e0e8dd2946";
  assert.notEqual(current.key, oldInvalidKey);
  const folder = mkdtempSync(join(tmpdir(), "ground-contract-cache-"));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  const store = openAIPilotStore(join(folder, "pilot.sqlite3"));
  t.after(() => store.close());
  assert.equal(store.claim(oldInvalidKey, "old-invalid-lease"), true);
  store.release(oldInvalidKey, "old-invalid-lease");
  assert.equal(store.read(oldInvalidKey)?.status, "INVALID");
  assert.equal(store.read(current.key), undefined);
  assert.equal(store.claim(current.key, "new-contract-lease"), true);
});
