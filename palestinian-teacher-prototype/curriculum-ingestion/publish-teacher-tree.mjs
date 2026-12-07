import { existsSync, readFileSync, writeFileSync } from "node:fs";

const read = (path) => JSON.parse(readFileSync(new URL("../" + path, import.meta.url), "utf8"));
const selection = read("curriculum-final/TEACHER-SELECTION-TREE.json");
const current = read("curriculum-final/CURRENT-PRODUCTION-TREE.json");
const seed = read("curriculum-final/DATABASE-SEED.json");
const catalog = read("curriculum-ingestion/curriculum-master.json");
const assignments = {};
for (const grade of selection.grades) {
  for (const branch of grade.branches) {
    const scopes = [branch, ...branch.specializations];
    const rows = Object.values(current.assignments).filter((row) => row.branch_id === branch.id);
    branch.key = rows[0]?.branch ?? "general";
    for (const scope of scopes) {
      for (const term of scope.semesters) {
        for (const subject of term.subjects) {
          for (const id of subject.assignmentIds) {
            const row = current.assignments[id];
            if (!row?.is_teacher_selectable || !row.file_verified || !row.assignment_verified ||
                row.current_applicability !== "CURRENT_CONFIRMED" || row.branch_id !== branch.id ||
                row.subject_id !== subject.id || !selection.books[row.book_edition_id] ||
                !subject.bookIds.includes(row.book_edition_id) || row.grade !== grade.grade ||
                !(row.semester_scope === "annual" || row.semester_scope === "semester_" + term.number))
              throw new Error("Unsafe publication for " + id);
            assignments[id] = { bookEditionId: row.book_edition_id, officialPdfUrl: row.official_pdf_url,
              currentApplicability: row.current_applicability, provenance: row.evidence };
          }
        }
      }
    }
  }
}
for (const book of Object.values(selection.books)) {
  const source = catalog.books[book.id];
  if (!source || !book.file_verified || book.current_status !== "CURRENT_CONFIRMED") throw new Error("Unsafe book " + book.id);
  book.rights = source.rights;
  book.units = book.units.map((unit) => {
    const indexed = source.units.find((candidate) => candidate.order === unit.order);
    return { ...unit, id: book.id + "-unit-" + unit.order,
      review: review(indexed?.review),
      lessons: unit.lessons.map((lesson) => {
        const entry = indexed?.lessons.find((candidate) => candidate.order === lesson.order);
        return { ...lesson, id: book.id + "-unit-" + unit.order + "-lesson-" + lesson.order,
          review: review(entry?.review), pageStart: entry?.pageStart, pageEnd: entry?.pageEnd,
          hasSource: Boolean(entry?.source) };
      }) };
  });
}
function review(value) {
  if (value === "human_reviewed") return "HUMAN_REVIEWED";
  if (value === "auto_extracted") return "AUTO_EXTRACTED";
  return "UNREVIEWED";
}
// Only publish known missing-current notices as informational rows. No hidden candidate IDs or links.
const unavailable = seed.assignments.filter((row) =>
  row.current_applicability === "CURRENT_CONFIRMED" && row.access_status === "BROKEN_OFFICIAL_NO_REPLACEMENT")
  .map((row) => ({ grade: row.grade, branchId: row.branch_id, semester: Number(row.semester_scope.at(-1)),
    subjectId: row.subject_id, label: row.subject }));
const payload = { ...selection, assignments, unavailable };
const output = new URL("../curriculum-final/TEACHER-LIBRARY-TREE.json", import.meta.url);
const published = JSON.stringify(payload) + "\n";
if (!existsSync(output) || readFileSync(output, "utf8") !== published) writeFileSync(output, published);
