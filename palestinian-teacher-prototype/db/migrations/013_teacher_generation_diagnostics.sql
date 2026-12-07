CREATE TABLE teacher_generation_diagnostics (
  teacher_id TEXT NOT NULL REFERENCES teacher_profiles(user_id),
  request_id TEXT NOT NULL,
  task TEXT NOT NULL,
  document_type TEXT,
  started_at TEXT NOT NULL,
  finished_at TEXT NOT NULL,
  outcome TEXT NOT NULL CHECK(outcome IN ('succeeded','failed')),
  terra_calls INTEGER NOT NULL DEFAULT 0 CHECK(terra_calls >= 0),
  luna_calls INTEGER NOT NULL DEFAULT 0 CHECK(luna_calls >= 0),
  terra_cost_micro_usd INTEGER NOT NULL DEFAULT 0 CHECK(terra_cost_micro_usd >= 0),
  luna_cost_micro_usd INTEGER NOT NULL DEFAULT 0 CHECK(luna_cost_micro_usd >= 0),
  failure_reason TEXT,
  validation_reason TEXT,
  user_message TEXT,
  artifact_id TEXT,
  PRIMARY KEY(teacher_id, request_id)
);
CREATE INDEX teacher_generation_diagnostics_recent
  ON teacher_generation_diagnostics(teacher_id, finished_at DESC);
