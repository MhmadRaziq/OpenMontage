import { readFileSync, writeFileSync } from 'node:fs';

const treePath = 'curriculum-final/TEACHER-LIBRARY-TREE.json';
const tree = JSON.parse(readFileSync(treePath, 'utf-8'));

// Collect all human-reviewed lesson IDs from the source catalog
const humanReviewedLessonIds = new Set();
for (const grade of tree.grades) {
  for (const branch of grade.branches) {
    for (const semester of branch.semesters) {
      for (const subject of semester.subjects) {
        for (const bookEditionId of subject.bookIds) {
          const book = tree.books[bookEditionId];
          if (book.units) {
            for (const unit of book.units) {
              if (unit.lessons) {
                for (const lesson of unit.lessons) {
                  if (lesson.review === 'HUMAN_REVIEWED') {
                    humanReviewedLessons.add(lesson.id);
                  }
                }
              }
            }
          }
        }
      }
    }
  }
}

console.log('Human-reviewed lesson IDs from source catalog:');
humanReviewedLessons.forEach(id => console.log(' ', id));
console.log('Total:', humanReviewedLessons.size);

// Now update INFERRED_STRUCTURE.json to mark these lessons as HUMAN_REVIEWED
const inferredPath = 'reference/production/curriculum-structure/INFERRED_STRUCTURE.json';
const inferred = JSON.parse(readFileSync(inferredPath, 'utf-8'));

let markedCount = 0;
for (const book of inferred.books) {
  for (const lesson of book.lessons) {
    if (humanReviewedLessons.has(lesson.lessonId)) {
      lesson.reviewState = 'HUMAN_REVIEWED';
      markedCount++;
      console.log('Marked:', lesson.lessonId, '|', lesson.title);
    }
  }
}

writeFileSync(inferredPath, JSON.stringify(inferred, null, 2));
console.log(`\nMarked ${markedCount} lessons as HUMAN_REVIEWED in INFERRED_STRUCTURE.json`);
