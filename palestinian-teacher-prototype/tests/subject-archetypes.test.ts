import assert from "node:assert/strict";
import { test } from "node:test";
import {
  subjectArchetypeVersion,
  subjectArchetypeIds,
  resolveSubjectArchetype,
  getSubjectArchetype,
  getAllSubjectArchetypes,
  getSubjectsForArchetype,
  hasSubjectArchetype,
  type SubjectArchetypeId,
} from "../src/lib/subject-archetypes.ts";
import type { SubjectId } from "../src/assessment-style/types.ts";

test("subject archetype version", () => {
  assert.equal(subjectArchetypeVersion, "subject-archetype-v1");
});

test("subject archetype IDs include all expected archetypes", () => {
  const expected: SubjectArchetypeId[] = [
    "EARLY_PRIMARY",
    "LANGUAGE_ARABIC",
    "LANGUAGE_ENGLISH",
    "MATHEMATICS",
    "SCIENCE",
    "HUMANITIES_SOCIAL",
    "ISLAMIC_STUDIES",
    "COMPUTER_TECHNOLOGY",
    "VOCATIONAL_THEORY",
    "VOCATIONAL_PRACTICAL",
    "PROGRAMMING_PRACTICAL",
  ];
  for (const id of expected) {
    assert.ok(subjectArchetypeIds.includes(id), `Missing archetype: ${id}`);
  }
});

test("every canonical subject ID maps to exactly one archetype", () => {
  const subjectIds: SubjectId[] = [
    "science", "mathematics", "arabic", "english", "islamic",
    "social_studies", "technology", "vocational", "practical_training",
    "christian",
    "subject-specialization-mobile-applications",
    "subject-practical-training",
  ];
  for (const subjectId of subjectIds) {
    const archetypeId = resolveSubjectArchetype(subjectId);
    assert.ok(subjectArchetypeIds.includes(archetypeId), `Subject ${subjectId} maps to unknown archetype ${archetypeId}`);
    const archetype = getSubjectArchetype(archetypeId);
    assert.ok(archetype, `Archetype ${archetypeId} has no definition`);
  }
});

test("resolveSubjectArchetype throws for unknown subject", () => {
  assert.throws(() => resolveSubjectArchetype("nonexistent_subject" as SubjectId), /No subject archetype mapping/);
});

test("hasSubjectArchetype returns true for known subjects", () => {
  assert.ok(hasSubjectArchetype("science"));
  assert.ok(hasSubjectArchetype("mathematics"));
  assert.ok(hasSubjectArchetype("arabic"));
  assert.ok(hasSubjectArchetype("practical_training"));
});

test("hasSubjectArchetype returns false for unknown subjects", () => {
  assert.ok(!hasSubjectArchetype("nonexistent" as SubjectId));
});

test("getAllSubjectArchetypes returns all archetypes", () => {
  const all = getAllSubjectArchetypes();
  assert.equal(all.length, subjectArchetypeIds.length);
  for (const archetype of all) {
    assert.ok(subjectArchetypeIds.includes(archetype.id));
  }
});

test("getSubjectsForArchetype returns subjects for each archetype", () => {
  for (const archetypeId of subjectArchetypeIds) {
    const subjects = getSubjectsForArchetype(archetypeId);
    assert.ok(Array.isArray(subjects));
    // Some archetypes (like EARLY_PRIMARY) may not have dedicated subject IDs
    // since subject IDs are shared across grade bands
    if (subjects.length > 0) {
      for (const subjectId of subjects) {
        assert.equal(resolveSubjectArchetype(subjectId), archetypeId);
      }
    }
  }
});

test("every subject archetype has required fields", () => {
  for (const archetype of getAllSubjectArchetypes()) {
    assert.ok(archetype.id);
    assert.ok(archetype.version);
    assert.ok(archetype.labelAr);
    assert.ok(archetype.descriptionAr);
    assert.ok(archetype.cognitiveWeights);
    assert.ok(archetype.questionTypePreferences);
    assert.ok(archetype.questionTypePreferences.length > 0);
    assert.ok(archetype.discouragedPatterns);
    assert.ok(archetype.visualOpportunities);
    assert.ok(archetype.coverageTargets);
    assert.ok(archetype.answerSpaceHints);
    assert.ok(archetype.guidanceAr);
    assert.ok(archetype.supportedDocumentTypes);
    assert.ok(archetype.supportedAssessmentTypes);
    assert.ok(archetype.allowsObjectiveQuestions !== undefined);
    assert.ok(archetype.isProgrammingPractical !== undefined);
    assert.ok(archetype.isVocationalPractical !== undefined);
  }
});

test("Practical Training archetype blocks MCQ and true/false", () => {
  const practical = getSubjectArchetype("VOCATIONAL_PRACTICAL");
  assert.ok(practical.isVocationalPractical);
  assert.ok(!practical.allowsObjectiveQuestions);
});

test("Programming Practical archetype is programming practical", () => {
  const programming = getSubjectArchetype("PROGRAMMING_PRACTICAL");
  assert.ok(programming.isProgrammingPractical);
  assert.ok(!programming.isVocationalPractical);
});

test("Science archetype allows objective questions", () => {
  const science = getSubjectArchetype("SCIENCE");
  assert.ok(science.allowsObjectiveQuestions);
  assert.ok(!science.isProgrammingPractical);
  assert.ok(!science.isVocationalPractical);
});

test("getSubjectArchetype throws for unknown archetype", () => {
  assert.throws(() => getSubjectArchetype("UNKNOWN_ARCHETYPE" as any), /No subject archetype definition/);
});
