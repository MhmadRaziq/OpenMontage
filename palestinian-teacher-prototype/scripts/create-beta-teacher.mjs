import { DatabaseSync } from 'node:sqlite';
import { createHash } from 'node:crypto';

const db = new DatabaseSync('data/real-beta-session-20261207.sqlite3');

// Create a new beta teacher profile
const teacherId = 'beta-teacher-1';
const profileId = 'teacher-beta-1';
const now = new Date().toISOString();

db.prepare(`INSERT INTO teacher_profiles (id, user_id, display_name, role, school, onboarding_step, onboarding_completed, first_resource, last_active_scope_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
  profileId,
  teacherId,
  'Beta Teacher 1',
  'school_teacher',
  'Test School',
  4,
  1,
  'worksheet',
  null,
  now,
  now
);

console.log('Created teacher profile:', profileId);

// Create teaching scope for grade-11 with subject-specialization-mobile-applications
db.prepare(`INSERT INTO teacher_teaching_scopes (id, teacher_profile_id, grade_id, branch_id, specialization_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)`).run(
  'scope-beta-1',
  profileId,
  'grade-11',
  'path-d2327ce34bb3ce50',
  'specialization-mobile-applications',
  now,
  now
);

console.log('Created scope for grade-11 with specialization-mobile-applications');

// Add subjects to the scope
db.prepare(`INSERT INTO teacher_scope_subjects (teaching_scope_id, subject_id, created_at) VALUES (?, ?, ?)`).run(
  'scope-beta-1',
  'subject-specialization-mobile-applications',
  now
);
db.prepare(`INSERT INTO teacher_scope_subjects (teaching_scope_id, subject_id, created_at) VALUES (?, ?, ?)`).run(
  'scope-beta-1',
  'subject-5a205e6d436becd462c8',
  now
);
db.prepare(`INSERT INTO teacher_scope_subjects (teaching_scope_id, subject_id, created_at) VALUES (?, ?, ?)`).run(
  'scope-beta-1',
  'subject-practical-training',
  now
);

console.log('Added subjects to scope');

// Create a session token
const token = createHash('sha256').update(`beta-token-${Date.now()}`).digest('hex');
db.prepare('INSERT INTO local_sessions (token_hash, teacher_profile_id, expires_at) VALUES (?, ?, ?)').run(
  createHash('sha256').update(token).digest('hex'),
  profileId,
  Date.now() + 7 * 24 * 60 * 60 * 1000
);

console.log('Created session token:', token.substring(0, 30) + '...');

// Verify
const teacher = db.prepare('SELECT * FROM teacher_profiles WHERE user_id = ?').get(teacherId);
console.log('\\nCreated teacher:', teacher.user_id, teacher.display_name, 'role:', teacher.role);

db.close();
