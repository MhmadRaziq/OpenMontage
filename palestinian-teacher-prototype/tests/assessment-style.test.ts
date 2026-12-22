import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import {
  createAssessmentBlueprint,
  lesson01BlueprintFixtures,
  lesson01AssessmentMetadata,
  palestinianSchoolV1,
  UnsupportedProfileCombinationError,
} from "../src/assessment-style/index.ts";
import type { BlueprintInput, GroundingOpportunity, SubjectId } from "../src/assessment-style/index.ts";

const baseInput: BlueprintInput = {
  grade: 8,
  subject: "science",
  documentType: "monthly_exam",
  totalMarks: 20,
  difficulty: "balanced",
};

function collectTypeScriptFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return collectTypeScriptFiles(path);
    return entry.name.endsWith(".ts") ? [path] : [];
  });
}

test("Grade 8 Science worksheet resolves the worksheet profile", () => {
  const blueprint = lesson01BlueprintFixtures.worksheet;
  assert.equal(blueprint.assessmentStyleVersion, "palestinian-school-v1");
  assert.equal(blueprint.subjectProfile, "science");
  assert.equal(blueprint.subjectProfileVersion, "science-v1");
  assert.equal(blueprint.documentProfileVersion, "worksheet-v2");
  assert.equal(blueprint.gradeBand, "grades-8-10");
  assert.equal(blueprint.headerProfile.style, "worksheet_light");
  assert.ok(blueprint.sections.every((section) => section.titleAr.startsWith("نشاط")));
});

test("Grade 8 Science monthly exam resolves the formal monthly profile", () => {
  const blueprint = lesson01BlueprintFixtures.monthly_exam;
  assert.equal(blueprint.documentType, "monthly_exam");
  assert.equal(blueprint.documentProfileVersion, "monthly-exam-v1");
  assert.equal(blueprint.headerProfile.style, "formal");
  assert.ok(blueprint.headerProfile.showMarks);
  assert.ok(blueprint.sections.every((section) => section.titleAr.startsWith("السؤال")));
  assert.ok(blueprint.notesAr.some((note) => note.includes("ترويسة مدرسية رسمية")));
});

test("Grade 8 Science formal exam supports sections and subparts", () => {
  const blueprint = lesson01BlueprintFixtures.formal_exam;
  assert.equal(blueprint.documentProfileVersion, "final-exam-v1");
  assert.ok(blueprint.sections.length >= 3);
  assert.ok(blueprint.sections.some((section) => section.subpartsAllowed));
  assert.ok(blueprint.answerSpaceHints.some((hint) => hint.questionType === "proof"));
});

test("Science profile does not force a 4/3/3 MCQ distribution", () => {
  const science = palestinianSchoolV1.subjects.science;
  const topTypes = science.questionTypePreferences.slice(0, 3).map((preference) => preference.type).sort();
  assert.ok(science.questionTypePreferences.length >= 8);
  assert.notDeepEqual(topTypes, ["mcq", "short_answer", "true_false"].sort());
  assert.ok(!Object.hasOwn(science, "questionTypeCounts"));
  const blueprint = createAssessmentBlueprint(baseInput);
  assert.ok(blueprint.questionTypeTargets.some((target) => target.type === "explanation"));
  assert.ok(blueprint.questionTypeTargets.some((target) => target.type === "comparison"));
});

test("Arabic and Mathematics resolve different question-type preferences", () => {
  const arabic = createAssessmentBlueprint({ ...baseInput, subject: "arabic" });
  const mathematics = createAssessmentBlueprint({ ...baseInput, subject: "mathematics" });
  const arabicTop = arabic.questionTypeTargets[0]?.type;
  const mathTop = mathematics.questionTypeTargets[0]?.type;
  assert.notEqual(arabicTop, mathTop);
  assert.ok(arabic.questionTypeTargets.some((target) => target.type === "reading_comprehension"));
  assert.ok(mathematics.questionTypeTargets.some((target) => target.type === "multi_step_calculation"));
});

test("Grades 1–4 differ from Grades 8–10", () => {
  const early = createAssessmentBlueprint({ ...baseInput, grade: 2, documentType: "worksheet", totalMarks: 10 });
  const middle = createAssessmentBlueprint({ ...baseInput, grade: 9, documentType: "worksheet", totalMarks: 10 });
  assert.equal(early.gradeBand, "grades-1-4");
  assert.equal(middle.gradeBand, "grades-8-10");
  assert.notDeepEqual(early.cognitiveTargets.map((target) => target.marks), middle.cognitiveTargets.map((target) => target.marks));
  assert.ok(early.sections.every((section) => !section.subpartsAllowed));
  assert.ok(middle.sections.some((section) => section.subpartsAllowed));
  assert.notDeepEqual(early.questionTypeTargets.map((target) => target.type), middle.questionTypeTargets.map((target) => target.type));
});

test("blueprint totals reconcile to the requested marks", () => {
  for (const blueprint of Object.values(lesson01BlueprintFixtures)) {
    const sectionTotal = blueprint.sections.reduce((sum, section) => sum + section.marks, 0);
    const cognitiveTotal = blueprint.cognitiveTargets.reduce((sum, target) => sum + target.marks, 0);
    assert.equal(sectionTotal, blueprint.totalMarks);
    assert.equal(cognitiveTotal, blueprint.totalMarks);
    for (const section of blueprint.sections) {
      const sectionCognitiveTotal = section.cognitiveTargets.reduce((sum, target) => sum + target.marks, 0);
      assert.equal(sectionCognitiveTotal, section.marks);
    }
  }
  for (const totalMarks of [1, 5, 13, 20, 100]) {
    const blueprint = createAssessmentBlueprint({ ...baseInput, totalMarks });
    assert.equal(blueprint.sections.reduce((sum, section) => sum + section.marks, 0), totalMarks);
    assert.equal(blueprint.cognitiveTargets.reduce((sum, target) => sum + target.marks, 0), totalMarks);
  }
});

test("unsupported profile combinations fail safely", () => {
  assert.throws(() => createAssessmentBlueprint({ ...baseInput, grade: 13 }), UnsupportedProfileCombinationError);
  assert.throws(() => createAssessmentBlueprint({ ...baseInput, subject: "nonexistent_subject" as SubjectId }), UnsupportedProfileCombinationError);
  assert.throws(() => createAssessmentBlueprint({ ...baseInput, documentType: "unknown" as BlueprintInput["documentType"] }), UnsupportedProfileCombinationError);
  assert.throws(() => createAssessmentBlueprint({ ...baseInput, totalMarks: 0 }), UnsupportedProfileCombinationError);
  assert.throws(
    () => createAssessmentBlueprint({ ...baseInput, groundingSignals: ["unknown" as GroundingOpportunity] }),
    UnsupportedProfileCombinationError,
  );
});

test("physical page completeness is not a blocking blueprint requirement", () => {
  const blueprint = createAssessmentBlueprint(baseInput);
  assert.equal(blueprint.pageCoveragePolicy.mode, "diagnostic_only");
  assert.equal(blueprint.pageCoveragePolicy.blocking, false);
  assert.ok(!Object.hasOwn(blueprint, "requiredPageCoverage"));
  assert.match(blueprint.pageCoveragePolicy.noteAr, /تشخيص فقط/);
  assert.ok(blueprint.coverageTargets.some((target) => target.kind === "concept"));
  assert.ok(blueprint.coverageTargets.some((target) => target.kind === "learning_objective"));
});

test("lesson-01-01 fixtures use grounding metadata without generating questions", () => {
  for (const blueprint of Object.values(lesson01BlueprintFixtures)) {
    assert.deepEqual(blueprint.sourceLessonIds, ["lesson-01-01"]);
    assert.ok(blueprint.groundingSignals.includes("concept"));
    assert.ok(blueprint.visualOpportunityTargets.some((target) => target.opportunity === "diagram" && target.emphasis === "primary"));
    assert.ok(blueprint.visualOpportunityTargets.some((target) => target.opportunity === "procedure"));
    assert.ok(!Object.hasOwn(blueprint, "questions"));
  }
  assert.equal(lesson01AssessmentMetadata.titleAr, "المجاهر");
});

test("blueprint creation performs zero provider calls", () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (() => {
    throw new Error("provider fetch called during blueprint creation");
  }) as typeof fetch;
  try {
    createAssessmentBlueprint(baseInput);
    for (const blueprint of Object.values(lesson01BlueprintFixtures)) assert.ok(blueprint.totalMarks > 0);
  } finally {
    globalThis.fetch = originalFetch;
  }
  const styleSources = collectTypeScriptFiles("src/assessment-style")
    .map((path) => readFileSync(path, "utf8"))
    .join("\n");
  assert.doesNotMatch(styleSources, /\bopenai\b|\bluna\b|\bterra\b|fetch\s*\(|api[_-]?key/i);
  const preview = readFileSync("src/features/AssessmentBlueprintPreview.tsx", "utf8");
  assert.match(preview, /createAssessmentBlueprint/);
  assert.match(preview, /الصف/);
  assert.match(preview, /المبحث/);
  assert.match(preview, /نوع الوثيقة/);
  assert.match(preview, /العلامة/);
  assert.match(preview, /المستوى/);
  assert.doesNotMatch(preview, /\bopenai\b|\bluna\b|\bterra\b|fetch\s*\(/i);
});
