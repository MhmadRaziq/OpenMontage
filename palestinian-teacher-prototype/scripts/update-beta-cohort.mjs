import { DatabaseSync } from 'node:sqlite';

const db = new DatabaseSync('data/real-beta-session-20261207.sqlite3');

// Delete existing scope for beta-teacher-1
db.prepare('DELETE FROM teacher_scope_subjects WHERE teaching_scope_id = ?').run('scope-beta-1');
db.prepare('DELETE FROM teacher_teaching_scopes WHERE id = ?').run('scope-beta-1');

// Create new scope for grade-1 with subject-aad37fef17ca931970cd (EARLY_PRIMARY - 트레이بية الوطنية والحياتية)
db.prepare('INSERT INTO teacher_teaching_scopes (id, teacher_profile_id, grade_id, branch_id, specialization_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)').run(
  'scope-beta-1',
  'teacher-beta-1',
  'grade-01',
  'path-a833885365632ac9',
  '',
  new Date().toISOString(),
  new Date().toISOString()
);

// Add subject-aad37fef17ca931970cd (التربية الوطنية والحياتية - EARLY_PRIMARY) to the scope
db.prepare('INSERT INTO teacher_scope_subjects (teaching_scope_id, subject_id, created_at) VALUES (?, ?, ?)').run(
  'scope-beta-1',
  'subject-aad37fef17ca931970cd',
  new Date().toISOString()
);

console.log('Updated beta-teacher-1 scope to grade-1 with subject-aad37fef17ca931970cd (EARLY_PRIMARY)');

// Verify
const scope = db.prepare('SELECT * FROM teacher_teaching_scopes WHERE teacher_profile_id = ?').get('teacher-beta-1');
console.log('Scope:', scope);
const subjects = db.prepare('SELECT * FROM teacher_scope_subjects WHERE teaching_scope_id = ?').all('scope-beta-1');
console.log('Subjects:', subjects);

db.close();
