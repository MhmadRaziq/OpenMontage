import { test } from "node:test";
import assert from "node:assert/strict";
import {
  cascade,
  initialSelection,
  scopeSnapshot,
} from "../src/data/curriculum.ts";
import {
  defaultConfig,
  deleteQuestion,
  generateArtifact,
  mixTotal,
  questionTotal,
  reorder,
  studentPayload,
} from "../src/lib/generation.ts";
import {
  commitGeneration,
  initialState,
  readState,
  saveState,
  STORAGE_KEY,
} from "../src/lib/storage.ts";

test("curriculum cascade retains compatible children and clears invalid descendants", () => {
  assert.deepEqual(
    cascade(initialSelection, "gradeId", "g7"),
    initialSelection,
  );
  assert.deepEqual(cascade(initialSelection, "gradeId", "g8"), {
    gradeId: "g8",
    subjectId: "",
    semesterId: "",
    unitId: "",
    lessonId: "",
  });
  const changed = cascade(initialSelection, "unitId", "u3");
  assert.equal(changed.subjectId, "math");
  assert.equal(changed.semesterId, "s1");
  assert.equal(changed.lessonId, "");
});
test("exam total reflects enabled rows and generated marks", () => {
  const config = defaultConfig("exam", initialSelection.lessonId);
  assert.equal(mixTotal(config), 20);
  config.rows[2].count = 1;
  assert.equal(mixTotal(config), 18);
  const artifact = generateArtifact(
    "exam",
    scopeSnapshot(initialSelection, config.lessonIds),
    config,
    "",
  );
  assert.equal(questionTotal(artifact.questions), 18);
});
test("reordering retains stable question, answer and rubric identity", () => {
  const state = initialState();
  const questions = state.artifacts[0].questions;
  const moved = reorder(questions, questions[0].id, 1);
  assert.equal(moved[1], questions[0]);
  assert.equal(moved[1].answer, questions[0].answer);
  assert.equal(moved[1].rubric, questions[0].rubric);
  assert.equal(new Set(moved.map((q) => q.id)).size, moved.length);
});
test("deletion removes a complete linked record and preserves other IDs", () => {
  const questions = initialState().artifacts[0].questions;
  const result = deleteQuestion(questions, questions[0].id);
  assert.equal(result.length, questions.length - 1);
  assert.ok(!result.some((q) => q.id === questions[0].id));
  assert.equal(result[0], questions[1]);
});
test("only a successful unique new artifact spends one allowance", () => {
  const state = initialState();
  const config = defaultConfig("worksheet", initialSelection.lessonId);
  const artifact = generateArtifact(
    "worksheet",
    scopeSnapshot(initialSelection, config.lessonIds),
    config,
    "",
  );
  const next = commitGeneration(state, artifact);
  assert.equal(next.remaining, 7);
  assert.equal(commitGeneration(next, artifact), next);
  assert.equal(
    commitGeneration({ ...state, remaining: 0 }, artifact).remaining,
    0,
  );
  assert.equal(
    state.artifacts.find((a) => a.id === state.artifacts[0].id)?.id,
    state.artifacts[0].id,
  );
  assert.equal(state.remaining, 8); // Failure/opening does not invoke commitGeneration.
});
test("student payload never serializes answers, rubrics or teacher sections", () => {
  const artifact = initialState().artifacts[0];
  artifact.questions[0].answer = "SECRET_ANSWER";
  artifact.questions[0].rubric = "SECRET_RUBRIC";
  const payload = studentPayload(artifact);
  const serialized = JSON.stringify(payload);
  assert.ok(!serialized.includes("SECRET"));
  assert.ok(!serialized.includes("rubric"));
  assert.ok(!serialized.includes('"answer"'));
  assert.ok(!("sections" in payload));
  assert.equal(payload.questions.length, artifact.questions.length);
});
test("scope snapshot excludes foreign-subject lessons and retains scope labels", () => {
  assert.throws(() => scopeSnapshot(initialSelection, ["cell-0"]));
  const scope = scopeSnapshot(initialSelection, ["rational-0", "rational-1"]);
  assert.equal(scope.lessonLabels.length, 2);
  assert.deepEqual(scope.unitIds, ["u2"]);
});

test("storage recovers from missing/corrupt state and round-trips edited artifacts", () => {
  const values = new Map<string, string>();
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, value),
    },
  });
  assert.equal(readState().remaining, 8);
  values.set(STORAGE_KEY, "{broken");
  assert.equal(readState().remaining, 8);
  values.set(STORAGE_KEY, JSON.stringify({ version: 2, remaining: -3 }));
  assert.equal(readState().remaining, 8);
  const state = initialState();
  state.artifacts[0].questions[0].prompt = "سؤال معدل";
  state.artifacts[0].saved = true;
  saveState(state);
  assert.deepEqual(readState(), JSON.parse(JSON.stringify(state)));
  assert.equal(readState("teacher-a").artifacts.length, 0);
  assert.equal(readState("teacher-a").hasPickedLesson, false);
  saveState(state, "teacher-a");
  assert.equal(readState("teacher-a").artifacts[0].questions[0].prompt, "سؤال معدل");
  assert.equal(readState("teacher-b").artifacts.length, 0);
  assert.equal(readState("teacher-b").lastLesson.lessonId, "");
  state.lastLesson = { ...initialSelection, lessonId: "retired-lesson" };
  saveState(state, "teacher-a");
  const preserved = readState("teacher-a");
  assert.equal(preserved.lastLesson.lessonId, "retired-lesson");
  assert.deepEqual(preserved.artifacts, JSON.parse(JSON.stringify(state.artifacts)));
});

test("lesson activity timings sum to selected duration", () => {
  for (const duration of [20, 30, 45, 60, 90]) {
    const config = {
      ...defaultConfig("lesson_plan", initialSelection.lessonId),
      duration,
    };
    const plan = generateArtifact(
      "lesson_plan",
      scopeSnapshot(initialSelection, config.lessonIds),
      config,
      "",
    );
    assert.equal(
      plan.sections.reduce((sum, section) => sum + (section.minutes ?? 0), 0),
      duration,
    );
  }
});
