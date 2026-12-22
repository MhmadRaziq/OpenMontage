import assert from "node:assert/strict";
import { test } from "node:test";
import {
  gradeBandProfileVersion,
  resolveGradeBand,
  getGradeBandProfile,
  getAllGradeBandProfiles,
  hasGradeBand,
} from "../src/lib/grade-band-profiles.ts";

test("grade band profile version", () => {
  assert.equal(gradeBandProfileVersion, "grade-band-profile-v1");
});

test("resolveGradeBand maps grade IDs to bands", () => {
  assert.equal(resolveGradeBand("grade-1"), "grades-1-4");
  assert.equal(resolveGradeBand("grade-2"), "grades-1-4");
  assert.equal(resolveGradeBand("grade-3"), "grades-1-4");
  assert.equal(resolveGradeBand("grade-4"), "grades-1-4");
  assert.equal(resolveGradeBand("grade-5"), "grades-5-7");
  assert.equal(resolveGradeBand("grade-6"), "grades-5-7");
  assert.equal(resolveGradeBand("grade-7"), "grades-5-7");
  assert.equal(resolveGradeBand("grade-8"), "grades-8-10");
  assert.equal(resolveGradeBand("grade-9"), "grades-8-10");
  assert.equal(resolveGradeBand("grade-10"), "grades-8-10");
  assert.equal(resolveGradeBand("grade-11"), "grades-11-12");
  assert.equal(resolveGradeBand("grade-12"), "grades-11-12");
});

test("resolveGradeBand throws for unknown grade", () => {
  assert.throws(() => resolveGradeBand("grade-0"), /No grade band mapping/);
  assert.throws(() => resolveGradeBand("grade-13"), /No grade band mapping/);
});

test("hasGradeBand returns true for known grades", () => {
  assert.ok(hasGradeBand("grade-1"));
  assert.ok(hasGradeBand("grade-8"));
  assert.ok(hasGradeBand("grade-11"));
});

test("hasGradeBand returns false for unknown grades", () => {
  assert.ok(!hasGradeBand("grade-0"));
  assert.ok(!hasGradeBand("grade-13"));
});

test("getAllGradeBandProfiles returns all four bands", () => {
  const all = getAllGradeBandProfiles();
  assert.equal(all.length, 4);
  const ids = new Set(all.map((p) => p.id));
  assert.ok(ids.has("grades-1-4"));
  assert.ok(ids.has("grades-5-7"));
  assert.ok(ids.has("grades-8-10"));
  assert.ok(ids.has("grades-11-12"));
});

test("every grade band profile has required fields", () => {
  for (const profile of getAllGradeBandProfiles()) {
    assert.ok(profile.id);
    assert.ok(profile.version);
    assert.ok(profile.labelAr);
    assert.ok(profile.grades);
    assert.equal(profile.grades.length, 2);
    assert.ok(profile.grades[0] < profile.grades[1]);
    assert.ok(profile.cognitiveWeights);
    assert.ok(profile.cognitiveWeights.knowledge >= 0);
    assert.ok(profile.cognitiveWeights.understanding >= 0);
    assert.ok(profile.cognitiveWeights.application >= 0);
    assert.ok(profile.cognitiveWeights.analysis >= 0);
    assert.ok(Array.isArray(profile.preferredQuestionTypes));
    assert.ok(profile.preferredQuestionTypes.length > 0);
    assert.ok(Array.isArray(profile.discouragedQuestionTypes));
    assert.ok(Array.isArray(profile.instructionGuidance));
    assert.ok(profile.instructionGuidance.length > 0);
    assert.ok(profile.densityGuidance);
    assert.ok(profile.densityGuidance.maximumMajorQuestions > 0);
    assert.ok(["minimal", "moderate", "extended"].includes(profile.densityGuidance.preferredSubparts));
    assert.ok(profile.answerSpaceGuidance);
    assert.ok(["light", "moderate", "high"].includes(profile.formalExamDensity));
  }
});

test("grade 1-4 has lighter exam density", () => {
  const profile = getGradeBandProfile("grades-1-4");
  assert.equal(profile.formalExamDensity, "light");
  assert.equal(profile.densityGuidance.preferredSubparts, "minimal");
});

test("grade 11-12 has higher exam density", () => {
  const profile = getGradeBandProfile("grades-11-12");
  assert.equal(profile.formalExamDensity, "high");
  assert.equal(profile.densityGuidance.preferredSubparts, "extended");
});

test("grade band cognitive weights sum to 100", () => {
  for (const profile of getAllGradeBandProfiles()) {
    const total =
      profile.cognitiveWeights.knowledge +
      profile.cognitiveWeights.understanding +
      profile.cognitiveWeights.application +
      profile.cognitiveWeights.analysis;
    assert.equal(total, 100, `Cognitive weights for ${profile.id} should sum to 100`);
  }
});
