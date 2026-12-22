CREATE TABLE provider_attempt_diagnostics (
  teacher_id TEXT NOT NULL REFERENCES teacher_profiles(user_id),
  logical_request_id TEXT NOT NULL,
  grounding_attempt_id TEXT,
  provider_attempt_id TEXT NOT NULL,
  provider TEXT NOT NULL,
  provider_request_id TEXT,
  status TEXT NOT NULL CHECK(status IN ('started','completed','failed','uncertain')),
  reservation_micro_usd INTEGER NOT NULL CHECK(reservation_micro_usd >= 0),
  actual_cost_micro_usd INTEGER CHECK(actual_cost_micro_usd IS NULL OR actual_cost_micro_usd >= 0),
  response_persistence_status TEXT NOT NULL CHECK(response_persistence_status IN ('pending','persisted','failed','not_received')),
  started_at TEXT NOT NULL,
  completed_at TEXT,
  error_code TEXT,
  PRIMARY KEY(teacher_id, provider_attempt_id)
);
CREATE INDEX provider_attempt_diagnostics_recent
  ON provider_attempt_diagnostics(teacher_id, started_at DESC);

CREATE TABLE grounding_attempt_diagnostics (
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
CREATE INDEX grounding_attempt_diagnostics_recent
  ON grounding_attempt_diagnostics(teacher_id, started_at DESC);
