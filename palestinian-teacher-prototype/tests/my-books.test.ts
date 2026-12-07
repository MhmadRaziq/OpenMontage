import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { canTeacherAccessAssignment, getBooksForTeacher, setupChoices, teacherPrincipal } from "../server/curriculum/teacher-access.ts";
import { makeCurriculumRepository, type TeacherTree } from "../src/data/teacher-curriculum.ts";

const national = JSON.parse(readFileSync("curriculum-final/TEACHER-LIBRARY-TREE.json", "utf8")) as TeacherTree;

test("legacy saved assignments resolve to the same personalized shelf as canonical references", () => {
  const a = getBooksForTeacher(national, ["g8/science"]);
  assert.deepEqual(a, getBooksForTeacher(national, ["grade-08/science"]));
  const repository = makeCurriculumRepository(a.tree);
  const pilot = "official-375efc827963afb6f9";
  assert.equal(canTeacherAccessAssignment(a.tree, pilot), true);
  assert.equal(canTeacherAccessAssignment(a.tree, pilot, { gradeId: "8", semester: 1, subjectId: "science" }), true);
  assert.equal(canTeacherAccessAssignment(a.tree, pilot, { gradeId: "8", semester: 1, subjectId: "mathematics" }), false);
  assert.equal(canTeacherAccessAssignment(a.tree, pilot, { gradeId: "8", semester: 2, subjectId: "science" }), false);
  assert.equal(repository.searchTeacherBooks("رياضيات").length, 0);
  assert.deepEqual(repository.getGrades().map((grade) => grade.id), ["grade-08"]);
  const multi = getBooksForTeacher(national, ["g7/science", "g8/science"]);
  assert.deepEqual(multi.tree.grades.map((grade) => grade.grade), [7, 8]);
  assert.deepEqual(multi.tree.subjects.map((subject) => subject.id), ["science"]);
  for (const prefs of [[], ["g8/unknown"], ["g11/science"], ["g8/science/industrial"]]) {
    const empty = getBooksForTeacher(national, prefs);
    assert.deepEqual(empty.tree.assignments, {});
    assert.deepEqual(empty.paths, []);
  }
});

test("vocational specialization and explicitly taught shared subjects do not cross into another scope", () => {
  const sample = structuredClone(national);
  const branch = sample.grades[10].branches.find((item) => item.key === "industrial")!;
  const first = branch.semesters[0];
  const [common, mobile, automotive] = first.subjects;
  branch.semesters = [{ ...first, subjects: [common] }];
  branch.specializations = [
    { id: "mobile-applications", labelAr: "تطبيقات الهواتف الذكية", semesters: [{ ...first, subjects: [mobile] }] },
    { id: "automotive", labelAr: "كهرباء السيارات", semesters: [{ ...first, subjects: [automotive] }] },
  ];
  const pair = (subject: string, specialization: string) => ["grade-11", subject, branch.id, specialization].join("/");
  const a = getBooksForTeacher(sample, [pair(mobile.id, "mobile-applications")]);
  assert.deepEqual(Object.keys(a.tree.assignments), mobile.assignmentIds);
  assert.equal(canTeacherAccessAssignment(a.tree, automotive.assignmentIds[0]), false);
  assert.equal(canTeacherAccessAssignment(a.tree, common.assignmentIds[0]), false);
  const both = getBooksForTeacher(sample, [pair(mobile.id, "mobile-applications"), pair(common.id, "automotive")]);
  assert.equal(canTeacherAccessAssignment(both.tree, common.assignmentIds[0], {
    gradeId: "11", branchId: branch.id, specializationId: "automotive", semester: 1, subjectId: common.id,
  }), true);
  assert.equal(canTeacherAccessAssignment(both.tree, common.assignmentIds[0], {
    gradeId: "11", branchId: branch.id, specializationId: "mobile-applications", semester: 1, subjectId: common.id,
  }), false);
  assert.ok(setupChoices(sample).some((entry) => entry.specialization?.id === "mobile-applications"));
  assert.ok(setupChoices(sample).every((entry) => !("assignments" in entry) && !("books" in entry)));
});

test("standalone authentication rejects caller-supplied fixture scopes", async () => {
  const forged = { headers: { host: "localhost", "x-local-teacher-fixture": encodeURIComponent(JSON.stringify({
    id: "external", teachingPairs: ["grade-08/science"],
  })) }, socket: { remoteAddress: "127.0.0.1" } };
  assert.equal(await teacherPrincipal()(forged), null);
  assert.ok(await teacherPrincipal({ fixture: true })(forged));
  assert.equal(await teacherPrincipal({ fixture: true })({
    ...forged, headers: { ...forged.headers, host: "example.invalid" },
  }), null);
});
