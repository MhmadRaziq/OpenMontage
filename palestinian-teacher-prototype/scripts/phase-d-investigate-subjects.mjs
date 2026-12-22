import { readFileSync } from "node:fs";

const treeContent = readFileSync("curriculum-final/TEACHER-LIBRARY-TREE.json", "utf-8");
const tree = JSON.parse(treeContent);

// Collect all unique subject IDs and their books
const subjectMap = new Map();
for (const grade of tree.grades) {
  for (const branch of grade.branches) {
    const semesters = branch.semesters || [];
    for (const semester of semesters) {
      for (const subject of semester.subjects) {
        if (!subjectMap.has(subject.id)) {
          subjectMap.set(subject.id, {
            subjectId: subject.id,
            bookIds: new Set(),
            assignmentIds: new Set(),
            grades: new Set(),
          });
        }
        const info = subjectMap.get(subject.id);
        for (const bid of subject.bookIds) info.bookIds.add(bid);
        for (const aid of subject.assignmentIds) info.assignmentIds.add(aid);
        info.grades.add(grade.grade);
      }
    }
  }
}

// Known archetype mappings (from Phase B)
const KNOWN_MAPPINGS = new Map([
  ["science", "SCIENCE"],
  ["mathematics", "MATHEMATICS"],
  ["arabic", "LANGUAGE_ARABIC"],
  ["english", "LANGUAGE_ENGLISH"],
  ["islamic", "ISLAMIC_STUDIES"],
  ["social_studies", "HUMANITIES_SOCIAL"],
  ["technology", "COMPUTER_TECHNOLOGY"],
  ["vocational", "VOCATIONAL_THEORY"],
  ["practical_training", "VOCATIONAL_PRACTICAL"],
  ["subject-specialization-mobile-applications", "PROGRAMMING_PRACTICAL"],
  ["subject-practical-training", "VOCATIONAL_PRACTICAL"],
  ["christian", "HUMANITIES_SOCIAL"],
]);

console.log("=== ALL SUBJECTS IN CATALOG ===");
console.log(`Total unique subjects: ${subjectMap.size}\n`);

for (const [subjectId, info] of subjectMap) {
  const known = KNOWN_MAPPINGS.has(subjectId);
  const bookInfo = [];
  for (const bid of info.bookIds) {
    const book = tree.books[bid];
    bookInfo.push(book ? `${book.title} (grade ${book.grade})` : `UNKNOWN:${bid}`);
  }
  console.log(`${known ? "✓" : "✗"} ${subjectId}`);
  console.log(`   grades: ${[...info.grades].sort().join(", ")}, books: ${bookInfo.join(", ")}`);
  console.log(`   assignments: ${info.assignmentIds.size}`);
}
