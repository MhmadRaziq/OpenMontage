-- Documents explicitly excluded from teacher-preference learning and review
-- calibration evidence (for example an approved draft whose assessment style
-- has been superseded). Exclusion is durable and independent of the review
-- record, so the review stays auditable without training future generations.
CREATE TABLE IF NOT EXISTS document_calibration_exclusions (
  artifact_id TEXT PRIMARY KEY NOT NULL,
  owner TEXT NOT NULL,
  reason TEXT NOT NULL,
  created_at TEXT NOT NULL
);
