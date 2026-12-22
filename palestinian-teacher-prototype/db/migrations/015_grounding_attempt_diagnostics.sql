CREATE TABLE IF NOT EXISTS grounding_attempt_diagnostics (
  teacher_id TEXT NOT NULL REFERENCES teacher_profiles(user_id),
  logical_request_id TEXT NOT NULL,
  grounding_attempt_id TEXT NOT NULL,
  lesson_id TEXT NOT NULL,
  cache_key TEXT NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('started','completed','failed','uncertain')),
  started_at TEXT NOT NULL,
  completed_at TEXT,
  error_code TEXT,
  PRIMARY KEY(teacher_id, grounding_attempt_id)
);
CREATE INDEX IF NOT EXISTS grounding_attempt_diagnostics_recent
  ON grounding_attempt_diagnostics(teacher_id, started_at DESC);
