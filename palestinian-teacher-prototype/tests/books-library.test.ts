import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { makeCurriculumRepository, type TeacherTree } from "../src/data/teacher-curriculum.ts";
import { bookVisible, coverPath, getBookForAssignment, libraryFiles } from "../server/curriculum/books.ts";

const tree = JSON.parse(readFileSync("curriculum-final/TEACHER-LIBRARY-TREE.json", "utf8")) as TeacherTree;
const catalog = makeCurriculumRepository(tree);
const pilot = "official-375efc827963afb6f9";
const local = existsSync("curriculum-data/catalog/files.json");

test("the published library resolves general and branched grades and retains only valid filters", () => {
  for (let grade = 1; grade <= 9; grade++) {
    const scope = { gradeId: String(grade), semester: 1 };
    assert.equal(catalog.resolve(scope).branch?.key, "general");
    assert.ok(catalog.listTeacherBooks(scope).length > 0);
  }
  for (const branchId of ["academic", "vocational"]) {
    assert.ok(catalog.listTeacherBooks({ gradeId: "10", branchId }).length > 0);
  }
  assert.ok(catalog.listTeacherBooks({ gradeId: "11", branchId: "industrial" }).length > 0);
  assert.deepEqual(catalog.normalizeLibraryScope({ gradeId: "8", branchId: "industrial", specializationId: "mobile",
    semester: 1, subjectId: "science" }), {
    gradeId: "grade-08", branchId: undefined, specializationId: undefined, semester: 1, subjectId: "science",
  });
  assert.equal(catalog.getTeacherBook(pilot)?.subject.id, "science");
  assert.equal(catalog.resolve({ gradeId: "11", branchId: "sharia", semester: 2,
    subjectId: "subject-4bb6a54ccc64b39d16ea" }).isUnavailable, true);
  assert.equal(catalog.searchTeacherBooks("تَطْبيقات الهواتف").length, 0);
});

test("specializations inherit common books, preserve their own books, and deduplicate annual term mappings", () => {
  const data = structuredClone(tree);
  for (const grade of [11, 12]) {
    const branch = data.grades.find((item) => item.grade === grade)!.branches.find((item) => item.key === "industrial")!;
    const first = branch.semesters[0];
    const common = first.subjects[0];
    const template = structuredClone(first.subjects.find((entry) => entry.id !== common.id)!);
    for (const term of branch.semesters) term.subjects = term.subjects.filter((entry) => entry.id !== template.id);
    const scopeId = "fixture-specialization-" + grade;
    branch.specializations.push({ id: scopeId, labelAr: "تطبيقات الهواتف الذكية",
      semesters: [{ ...first, subjects: [template] }] });
    const repository = makeCurriculumRepository(data);
    const scoped = { gradeId: String(grade), branchId: "industrial", specializationId: scopeId };
    assert.ok(repository.listTeacherBooks(scoped).some((item) => common.assignmentIds.includes(item.id)));
    assert.ok(repository.listTeacherBooks(scoped).some((item) => template.assignmentIds.includes(item.id)));
    assert.equal(repository.listTeacherBooks({ gradeId: String(grade), branchId: "industrial" }).length, 0);
    assert.ok(repository.searchTeacherBooks("تَطبيقات الهواتف").some((item) => item.coordinates.specializationId === scopeId));
  }
  const books = catalog.listTeacherBooks({ gradeId: "1" });
  assert.equal(books.filter((entry) => entry.id === "official-71c30376b3c55af736").length, 1);
  assert.equal(books.find((entry) => entry.id === "official-71c30376b3c55af736")?.annual, true);
  assert.ok(books.some((entry) => !entry.annual));
});

test("library resolves official files only and shares a cover across assignments with the same bytes", { skip: !local }, () => {
  const book = getBookForAssignment(pilot);
  assert.ok(book);
  assert.equal(book.file.pageCount, 108);
  assert.equal(bookVisible({ ...book.row, teacherBookVisible: false }), false);
  assert.equal(bookVisible({ ...book.row, temporaryWorkingCopy: true, teacherBookVisible: true }), false);
  for (const id of ["official-ac75066b3d5d76c9b0", "../catalog/files", "/Users/mac", "constructor", "%2fetc%2fpasswd"])
    assert.equal(getBookForAssignment(id), undefined);
  const entries = [...libraryFiles()];
  assert.ok(entries.length === Object.keys(tree.assignments).length);
  assert.ok(new Set(entries.map((entry) => coverPath(entry.root, entry.file.sha256))).size < entries.length);
});

test("production library entrypoints depend on canonical curriculum-data and exclude the migration stage", () => {
  const files = ["server/curriculum/books.ts", "server/http.ts", "src/features/BooksLibrary.tsx", "src/data/teacher-curriculum.ts"];
  for (const path of files) assert.doesNotMatch(readFileSync(join(process.cwd(), path), "utf8"), /curriculum-data-v2/);
  assert.match(readFileSync(files[0], "utf8"), /storage = "curriculum-data"/);
});
