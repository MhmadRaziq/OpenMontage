#!/usr/bin/env node
import { readFileSync } from 'node:fs';

const tree = JSON.parse(readFileSync('curriculum-final/TEACHER-LIBRARY-TREE.json', 'utf-8'));

// Check if assignment exists in full tree
console.log('Full tree assignments count:', Object.keys(tree.assignments).length);
console.log('Has target assignment:', 'official-256248a80fb60abf45' in tree.assignments);
if ('official-256248a80fb60abf45' in tree.assignments) {
  const a = tree.assignments['official-256248a80fb60abf45'];
  console.log('Assignment bookEditionId:', a.bookEditionId);
  console.log('Assignment currentApplicability:', a.currentApplicability);
}

// Check the book
console.log('Book exists:', 'ps-edition-c7c61c84958a9f0b9570' in tree.books);
if ('ps-edition-c7c61c84958a9f0b9570' in tree.books) {
  const b = tree.books['ps-edition-c7c61c84958a9f0b9570'];
  console.log('Book grade:', b.grade);
  console.log('Book current_status:', b.current_status);
  console.log('Book file_verified:', b.file_verified);
  console.log('Book current_applicability_verified:', b.current_applicability_verified);
}

// Find the grade and branch for the assignment
let foundGrade, foundBranch, foundSemester, foundSubject;
for (const grade of tree.grades) {
  for (const branch of grade.branches) {
    for (const semester of branch.semesters) {
      for (const subject of semester.subjects) {
        if (subject.bookIds.includes('ps-edition-c7c61c84958a9f0b9570')) {
          foundGrade = grade;
          foundBranch = branch;
          foundSemester = semester;
          foundSubject = subject;
          console.log('Found in: grade', grade.grade, 'branch', branch.key, 'semester', semester.number, 'subject', subject.subjectId);
          console.log('AssignmentIds:', subject.assignmentIds);
        }
      }
    }
  }
}

// Verify assignment is in subject's bookIds
if (foundSubject) {
  const hasAssignment = foundSubject.assignmentIds.includes('official-256248a80fb60abf45');
  console.log('Assignment in subject assignmentIds:', hasAssignment);
  
  // Simulate canTeacherAccessAssignment with full tree
  // The resolve function checks:
  // 1. grade exists
  // 2. branch exists  
  // 3. semester exists
  // 4. subject exists in semester
  // 5. assignment is in bookChoices for that subject
  
  console.log('\nAll resolve checks should pass for full tree');
  console.log('grade-01 exists:', tree.grades.some(g => g.id === 'grade-01'));
  console.log('branch exists:', foundGrade.branches.some(b => b.id === 'path-a833885365632ac9'));
  console.log('semester 1 exists:', foundSemester.number === 1);
  console.log('subject exists:', foundSubject.id === 'subject-aad37fef17ca931970cd');
  
  // Check if assignment resolves correctly
  const resolveResult = {
    assignmentId: foundSubject.assignmentIds.find(id => id === 'official-256248a80fb60abf45'),
    bookEditionId: foundSubject.bookIds.find(id => id === 'ps-edition-c7c61c84958a9f0b9570')
  };
  console.log('Resolve result:', JSON.stringify(resolveResult));
  console.log('selected.id matches:', resolveResult.assignmentId === 'official-256248a80fb60abf45');
}
