import { readFileSync } from 'node:fs';

const tree = JSON.parse(readFileSync('curriculum-final/TEACHER-LIBRARY-TREE.json', 'utf-8'));

// Find books with HUMAN_REVIEWED lessons
const humanReviewedLessons = [];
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
                    humanReviewedLessons.push({
                      bookEditionId,
                      bookTitle: book.title,
                      gradeId: grade.id,
                      grade: grade.grade,
                      subjectId: subject.id,
                      branchId: branch.id,
                      lessonId: lesson.id,
                      lessonTitle: lesson.title,
                      pageStart: lesson.pageStart,
                      pageEnd: lesson.pageEnd,
                    });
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

console.log('Total HUMAN_REVIEWED lessons:', humanReviewedLessons.length);
humanReviewedLessons.forEach(l => console.log(' ', l.bookEditionId.substring(0, 30), '...|', l.subjectId, '|', l.lessonTitle, '| page', l.pageStart, '-', l.pageEnd));
