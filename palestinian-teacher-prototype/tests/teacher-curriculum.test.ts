import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { makeCurriculumRepository, readCurriculumQuery, type TeacherTree } from "../src/data/teacher-curriculum.ts";

const tree: TeacherTree = JSON.parse(readFileSync(new URL("../curriculum-final/TEACHER-LIBRARY-TREE.json", import.meta.url), "utf8"));
const repository = makeCurriculumRepository(tree);

test("general Grade 7 Math resolves both terms to distinct official snapshots", () => {
  const snapshots = [1, 2].map((semester) => repository.resolve({ gradeId: "7", semester, subjectId: "mathematics" }).snapshot);
  assert.ok(snapshots[0] && snapshots[1]);
  assert.notEqual(snapshots[0].assignmentId, snapshots[1].assignmentId);
  assert.notEqual(snapshots[0].bookEditionId, snapshots[1].bookEditionId);
  assert.equal(snapshots[0].branch, undefined);
  assert.equal(snapshots[0].rights, "unverified_for_commercial_ai_use");
  assert.ok(snapshots[0].provenance.length);
});

test("all Grade 10 and 12 branch choices are scoped and Grade 11 Science resolves Physics", () => {
  const scope = (gradeId: string, branchId: string) => repository.resolve({ gradeId, branchId, semester: 1 });
  assert.equal(repository.resolve({ gradeId: "10" }).terms.length, 0);
  for (const branch of ["academic", "vocational"]) assert.ok(scope("10", branch).subjects.length);
  for (const branch of ["scientific", "literary", "agricultural", "industrial", "sharia", "entrepreneurship"])
    assert.ok(scope("12", branch).subjects.length);
  assert.ok(repository.resolve({ gradeId: "11", branchId: "scientific", semester: 1, subjectId: "physics" }).snapshot);
  const industrial = scope("11", "industrial");
  assert.ok(industrial.subjects.some((subject) => subject.id === "mathematics"));
  assert.equal(industrial.specializations.length, 0);
  assert.equal(repository.search("تطبيقات الهواتف").length, 0);
  const hiddenScope = readCurriculumQuery(new URLSearchParams("grade=11&branch=industrial&specialization=mobile-applications&semester=1&subject=mathematics"));
  assert.equal(repository.resolve(hiddenScope).snapshot, undefined);
  assert.equal(repository.teachingPath("grade-11/mathematics/industrial/mobile-applications"), undefined);
});

test("the broken official scope gives only an unavailable state and rejects alternate assignment IDs", () => {
  const [notice] = tree.unavailable;
  const scope = { gradeId: "11", branchId: "sharia", semester: 2, subjectId: notice.subjectId };
  const found = repository.resolve(scope);
  assert.equal(found.isUnavailable, true);
  assert.equal(found.snapshot, undefined);
  assert.deepEqual(found.bookChoices, []);
  assert.equal(repository.resolve({ ...scope, assignmentId: Object.keys(tree.assignments)[0] }).selected, undefined);
  assert.equal(repository.search(notice.label).some((entry) =>
    entry.coordinates.gradeId === "grade-11" && entry.coordinates.branchId === notice.branchId && entry.coordinates.semester === 2), false);
});

test("published choices exactly match the checked-in finalized teacher tree", () => {
  const reference: Pick<TeacherTree,"grades"> = JSON.parse(readFileSync(new URL("../curriculum-final/TEACHER-SELECTION-TREE.json", import.meta.url), "utf8"));
  const listed = reference.grades.flatMap((grade) => grade.branches.flatMap((branch) =>
    [branch, ...branch.specializations].flatMap((scope) => scope.semesters.flatMap((term) =>
      term.subjects.flatMap((subject) => subject.assignmentIds)))));
  assert.equal(new Set(listed).size, 258);
  assert.deepEqual(new Set(Object.keys(tree.assignments)), new Set(listed));
  assert.equal(repository.teachingPath("g7/math")?.key, "grade-07/mathematics");
  assert.equal(repository.teachingPath("grade-11/physics"), undefined);
});
