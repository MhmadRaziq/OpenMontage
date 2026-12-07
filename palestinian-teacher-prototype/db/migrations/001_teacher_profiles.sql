CREATE TABLE teacher_profiles (
  id TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  role TEXT CHECK (role IN ('school_teacher','private_teacher','school_admin','other')),
  school TEXT NOT NULL DEFAULT '',
  onboarding_step INTEGER NOT NULL DEFAULT 1 CHECK (onboarding_step BETWEEN 1 AND 4),
  onboarding_completed INTEGER NOT NULL DEFAULT 0 CHECK (onboarding_completed IN (0,1)),
  first_resource TEXT CHECK (first_resource IN ('worksheet','exam','lesson_plan','books')),
  last_active_scope_id TEXT REFERENCES teacher_teaching_scopes(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE teacher_teaching_scopes (
  id TEXT PRIMARY KEY NOT NULL,
  teacher_profile_id TEXT NOT NULL REFERENCES teacher_profiles(id) ON DELETE CASCADE,
  grade_id TEXT NOT NULL,
  branch_id TEXT NOT NULL DEFAULT '',
  specialization_id TEXT NOT NULL DEFAULT '' CHECK (specialization_id = '' OR branch_id <> ''),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (teacher_profile_id, grade_id, branch_id, specialization_id)
);
CREATE TABLE teacher_scope_subjects (
  teaching_scope_id TEXT NOT NULL REFERENCES teacher_teaching_scopes(id) ON DELETE CASCADE,
  subject_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (teaching_scope_id, subject_id)
);
CREATE TABLE local_sessions (
  token_hash TEXT PRIMARY KEY NOT NULL,
  teacher_profile_id TEXT NOT NULL REFERENCES teacher_profiles(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL
);
CREATE INDEX local_sessions_expiry ON local_sessions(expires_at);
