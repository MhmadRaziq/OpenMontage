import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

type Assignment = {
  id: string;
  grade: number;
  branch: string | null;
  branch_id: string | null;
  specialization_scope_id: string | null;
  semester_scope: string;
  subject_id: string;
  book_edition_id: string | null;
  relationship_type: string;
  file_verified: boolean;
  assignment_verified: boolean;
  current_applicability: string;
  is_teacher_selectable: boolean;
  access_status: string;
};
type Scope = { id: string; canonical_id: string; branch_id: string; grade: number; branch: string; status: string };
type Edition = { id: string; checksum: string };
type Book = { id: string; units: unknown[] };
type Subject = { bookIds: string[]; assignmentIds: string[] };
type Term = { number: number; subjects: Subject[] };
type TeacherCatalog = { grades: { grade: number; branches: { semesters: Term[] }[] }[]; books: Record<string, Book> };

function read<T>(name: string): T {
  return JSON.parse(readFileSync(new URL("../curriculum-final/" + name, import.meta.url), "utf8")) as T;
}

const seed = read<{
  assignments: Assignment[];
  scopes: Scope[];
  aliases: { canonical_id: string; alias_ar: string }[];
  officialFileEvidence: Edition[];
  alternateOfficialFiles: { edition: string; url: string; checksum: string }[];
  outlines: Record<string, { reviewStatus: string; lessons: { pageStart: number; pageEnd: number | null; reviewStatus: string }[] }[]>;
  gapDecisions: { decision_id: string; original_problem: string; final_status: string }[];
}>("DATABASE-SEED.json");

test("each specialization assignment belongs to exactly one grade-specific branch", () => {
  assert.equal(seed.scopes.length, 46);
  const scopes = new Map(seed.scopes.map((scope) => [scope.id, scope]));
  for (const assignment of seed.assignments.filter((item) => item.specialization_scope_id !== null)) {
    const scope = scopes.get(assignment.specialization_scope_id ?? "");
    assert.ok(scope);
    assert.equal(scope.grade, assignment.grade);
    assert.equal(scope.branch_id, assignment.branch_id);
    assert.equal(assignment.relationship_type, "SPECIALIZATION_SUBJECT");
  }
});

test("the four automotive specialties remain separate and the official mechatronics alias reuses its ID", () => {
  const automotive = ["automotive-electrical", "automotive-mechanics", "automechatronics", "vehicle-body-paint"];
  const assignments = automotive.map((name) => seed.assignments.filter((item) =>
    item.specialization_scope_id === `specialization-${name}:grade-11:industrial`));
  assert.deepEqual(assignments.map((rows) => rows.map((row) => row.semester_scope).sort()),
    automotive.map(() => ["semester_1", "semester_2"]));
  assert.equal(new Set(assignments.flatMap((rows) => rows.map((row) => row.book_edition_id))).size, 8);
  assert.equal(new Set(assignments.flatMap((rows) => rows.map((row) => row.subject_id))).size, 4);
  assert.equal(seed.aliases.find((alias) => alias.alias_ar === "أوتوميكاترونكس السيارات")?.canonical_id, "specialization-automechatronics");
});

test("Mobile Applications has one annual edition for Grade 11 and only an audit placement for Grade 12", () => {
  const records = seed.assignments.filter((item) => item.specialization_scope_id?.startsWith("specialization-mobile-applications:"));
  assert.equal(records.length, 1);
  const [book] = records;
  assert.equal(book.grade, 11);
  assert.equal(book.branch, "industrial");
  assert.equal(book.semester_scope, "annual");
  assert.equal(book.assignment_verified, true);
  assert.equal(book.current_applicability, "CURRENT_UNCONFIRMED");
  assert.equal(book.is_teacher_selectable, false);
  assert.ok(seed.scopes.some((row) => row.canonical_id === "specialization-mobile-applications" && row.grade === 12));
  const units = seed.outlines[book.book_edition_id ?? ""];
  assert.equal(units.length, 5);
  assert.equal(units.flatMap((unit) => unit.lessons).length, 20);
  assert.ok(units.flatMap((unit) => unit.lessons).every((lesson) =>
    lesson.reviewStatus === "AUTO_EXTRACTED" && lesson.pageStart > 0 && lesson.pageEnd === null));
});

test("shared subjects are branch-scoped and the Agricultural Technology alias does not create a copy", () => {
  const shared = seed.assignments.filter((item) => item.relationship_type === "SHARED_VOCATIONAL_SUBJECT");
  assert.ok(new Set(shared.map((item) => item.branch)).size > 1);
  assert.ok(shared.every((item) => item.specialization_scope_id === null && item.file_verified && item.assignment_verified));
  const [alternate] = seed.alternateOfficialFiles;
  assert.ok(!seed.officialFileEvidence.some((edition) => edition.checksum === alternate.checksum));
  const assignment = seed.assignments.find((item) => item.branch === "agricultural" && item.book_edition_id === alternate.edition);
  assert.equal(assignment?.semester_scope, "unknown");
  assert.equal(assignment.is_teacher_selectable, false);
});

test("the teacher tree contains exactly the high-confidence resolved assignments", () => {
  const teacher = read<TeacherCatalog>("TEACHER-SELECTION-TREE.json");
  const selectable = seed.assignments.filter((item) => item.is_teacher_selectable);
  const visible = new Set(teacher.grades.flatMap((grade) => grade.branches.flatMap((branch) =>
    branch.semesters.flatMap((semester) => semester.subjects.flatMap((subject) => subject.assignmentIds)))));
  assert.equal(teacher.grades.length, 12);
  assert.equal(visible.size, 258);
  assert.deepEqual(visible, new Set(selectable.map((item) => item.id)));
  assert.ok(selectable.every((item) => item.current_applicability === "CURRENT_CONFIRMED" &&
    item.file_verified && item.assignment_verified && item.semester_scope !== "unknown"));
  assert.equal(seed.assignments.filter((item) => item.access_status === "BROKEN_OFFICIAL_NO_REPLACEMENT").length, 1);
  const [graphic] = seed.officialFileEvidence;
  assert.ok(!(graphic.id in teacher.books));
  assert.ok(seed.assignments.some((item) => item.book_edition_id === graphic.id && item.file_verified && !item.assignment_verified));
});

test("the audit ledger retains each independently reviewed original gap", () => {
  assert.equal(seed.gapDecisions.filter((item) => item.original_problem === "UNCONFIRMED_ASSIGNMENT").length, 91);
  assert.equal(seed.gapDecisions.filter((item) => item.original_problem === "WRONG_SCOPE").length, 13);
  assert.equal(seed.gapDecisions.filter((item) => item.final_status === "UNKNOWN_PLACEMENT").length, 1);
  assert.equal(new Set(seed.gapDecisions.map((item) => item.decision_id)).size, seed.gapDecisions.length);
});
