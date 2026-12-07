CREATE TABLE logical_generation_requests (
  teacher_id TEXT NOT NULL, generation_request_id TEXT NOT NULL, request_fingerprint TEXT NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('IN_PROGRESS','COMPLETED','FAILED')), artifact_id TEXT,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL, completed_at TEXT,
  PRIMARY KEY (teacher_id, generation_request_id)
);
