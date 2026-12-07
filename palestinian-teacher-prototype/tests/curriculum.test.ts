import assert from "node:assert/strict";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { catalog, initialSelection, scopeSnapshot } from "../src/data/curriculum.ts";
import { estimateContext, buildGenerationContext } from "../server/curriculum/context.ts";
import { editionFingerprints, importCurriculum, normalizeSource } from "../server/curriculum/import.ts";
import { getLessonSources, lessonSources } from "../server/curriculum/retrieval.ts";
import { validateCurriculum } from "../server/curriculum/validation.ts";
import { defaultConfig, generateArtifact } from "../src/lib/generation.ts";

test("curriculum import is deterministic and public metadata matches checked spans", () => {
  assert.equal(importCurriculum(fileURLToPath(new URL("../content/palestine/", import.meta.url)), true), 4);
});

test("exact A, B, and B+A retrieval preserves order, lesson boundaries and page provenance", () => {
  const a = initialSelection.lessonId;
  const b = "rational-1";
  const ids = (group: ReturnType<typeof getLessonSources>) =>
    group.map(lesson => [lesson.lessonId, lesson.sources.map(span => [span.lessonId, span.pageStart])]);
  assert.deepEqual(ids(getLessonSources(initialSelection, [a])), [[a, [[a, 24]]]]);
  assert.deepEqual(ids(getLessonSources({ ...initialSelection, lessonId: b }, [b])), [[b, [[b, 25]]]]);
  assert.deepEqual(ids(getLessonSources(initialSelection, [b, a])), [[b, [[b, 25]]], [a, [[a, 24]]]]);
  const otherSpan = { ...lessonSources[0], id: "another-span", pageStart: 27, pageEnd: 28 };
  assert.equal(getLessonSources(initialSelection, [a], { sources: [...lessonSources, otherSpan] })[0].sources.length, 2);
});

test("exact source retrieval rejects foreign grade, actual alternate semester, wrong edition, unit and duplicate", () => {
  const a = initialSelection.lessonId;
  const copy = structuredClone(catalog);
  copy.bookEditions.push({ ...copy.bookEditions[0], id: "math-s2", semesterId: "s2" });
  copy.units.push({ id: "math-s2-u1", bookEditionId: "math-s2", titleAr: "اختبار", order: 1 });
  copy.lessons.push({ id: "math-s2-lesson", unitId: "math-s2-u1", titleAr: "اختبار", order: 1 });
  const sources = [...lessonSources, { ...lessonSources[0], id: "math-s2-span", bookEditionId: "math-s2", lessonId: "math-s2-lesson" }];
  validateCurriculum(copy, sources);
  assert.deepEqual(getLessonSources({ ...initialSelection, semesterId: "s2", lessonId: "math-s2-lesson", unitId: "math-s2-u1" },
    ["math-s2-lesson"], { catalog: copy, sources }).map(({ lessonId }) => lessonId), ["math-s2-lesson"]);
  for (const other of ["cell-0", "math-s2-lesson", a])
    assert.throws(() => getLessonSources(initialSelection, [a, other], { catalog: copy, sources }), { code: "source_missing" });
  assert.throws(() => getLessonSources(initialSelection, [a], {
    sources: [{ ...lessonSources[0], bookEditionId: "math-s2" }],
  }), { code: "source_missing" });
  assert.throws(() => getLessonSources({ ...initialSelection, unitId: "u1" }, [a]), { code: "source_missing" });
});

test("catalog validator rejects corrupt references, ordering, spans, and duplicates", () => {
  const invalidCatalog = [
    (value: typeof catalog) => { value.lessons[0].unitId = "unknown"; },
    (value: typeof catalog) => { value.units[0].bookEditionId = "unknown"; },
    (value: typeof catalog) => { value.bookEditions[0].gradeId = "unknown"; },
    (value: typeof catalog) => { value.units[0].order = value.units[1].order; },
    (value: typeof catalog) => { value.lessons[0].order = value.lessons[1].order; },
    (value: typeof catalog) => { value.lessons.push(value.lessons[0]); },
  ];
  for (const invalid of invalidCatalog) {
    const data = structuredClone(catalog);
    invalid(data);
    assert.throws(() => validateCurriculum(data, lessonSources));
  }
  for (const invalid of [
    { lessonId: "unknown" }, { bookEditionId: "synthetic-science8-s1-v1" },
    { pageStart: 29, pageEnd: 24 }, { text: " " },
  ]) assert.throws(() => validateCurriculum(catalog, [{ ...lessonSources[0], ...invalid }]));
  assert.throws(() => validateCurriculum(catalog, [lessonSources[0], lessonSources[0]]));
});

test("cleanup preserves Arabic punctuation, numbered exercises and original math sequence", () => {
  const math = ["-3 + 7", "5 - (-2)", "3/4 + 1/4", "x = 5", "(2 + 3) × 4"];
  const content = normalizeSource("\uFEFFرأس الصفحة\r\nنص عربي\r\nمتصل، هنا.\r\n" +
    math.map((expression, index) => `${index + 1}. ${expression}`).join("\n") +
    "\n24\nتذييل\fرأس الصفحة\nتمرين جديد\n25", {
    headers: ["رأس الصفحة"], footers: ["تذييل"], pageNumbers: ["24", "25"], joinWrappedProse: true,
  });
  assert.match(content, /^نص عربي متصل، هنا\./);
  assert.ok(!content.includes("رأس الصفحة") && !content.includes("تذييل") && !content.includes("24"));
  for (const [index, expression] of math.entries()) assert.ok(content.includes(`${index + 1}. ${expression}`));
});

test("context groups exact sources, keeps teacher settings separate, and warns without truncating", () => {
  const a = initialSelection.lessonId;
  const config = defaultConfig("exam", a);
  config.lessonIds.push("rational-1");
  config.instructions = "اختر مسائل قصيرة";
  const context = buildGenerationContext({ task: "exam", selection: initialSelection, config });
  assert.deepEqual(context.input.lessonSources.map(({ sources }) => sources.map(({ id }) => id)), [["pilot-span-1"], ["pilot-span-2"]]);
  assert.equal(context.input.teacherInstructions, config.instructions);
  assert.equal(estimateContext(context).lessonCount, 2);
  const longText = "مثال ".repeat(10_000);
  const large = buildGenerationContext({ task: "exam", selection: initialSelection, config },
    [{ ...lessonSources[0], text: longText }, lessonSources[1]]);
  assert.equal(large.input.lessonSources[0].sources[0].text, longText);
  assert.equal(estimateContext(large).unusuallyLarge, true);
});

test("mock artifacts snapshot edition, exact source pages and checksums independently of later updates", () => {
  const config = defaultConfig("worksheet", initialSelection.lessonId);
  const artifact = generateArtifact("worksheet", scopeSnapshot(initialSelection, config.lessonIds), config, "");
  const snapshot = artifact.sourceSnapshot!;
  assert.deepEqual(snapshot.bookEditionIds, ["synthetic-math7-s1-u2-v1"]);
  assert.equal(snapshot.sources[0].pageStart, 24);
  assert.equal(snapshot.sources[0].provenance.checksum, lessonSources[0].provenance.checksum);
  assert.ok(!("text" in snapshot.sources[0]));
  const next = structuredClone(catalog);
  next.bookEditions.push({ ...next.bookEditions[0], id: "synthetic-math7-s1-u2-v2" });
  next.bookEditions[0].status = "retired";
  validateCurriculum(next, lessonSources);
  assert.equal(snapshot.bookEditionIds[0], next.bookEditions[0].id);
  const before = editionFingerprints(catalog, lessonSources);
  const after = editionFingerprints(next, lessonSources);
  assert.equal(before[snapshot.bookEditionIds[0]], after[snapshot.bookEditionIds[0]]);
  assert.notEqual(before[snapshot.bookEditionIds[0]],
    editionFingerprints(catalog, [{ ...lessonSources[0], pageEnd: 25 }, ...lessonSources.slice(1)])[snapshot.bookEditionIds[0]]);
});
