-- Additive migration: retain the existing immutable originals and editable drafts.
CREATE TABLE IF NOT EXISTS visual_artifacts (
  id TEXT PRIMARY KEY, owner TEXT NOT NULL, generated_at TEXT NOT NULL, original TEXT NOT NULL, draft TEXT
);
CREATE TABLE IF NOT EXISTS visual_generation_log (
  id TEXT PRIMARY KEY, owner TEXT NOT NULL, requested_at TEXT NOT NULL, entry TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS visual_artifact_owner ON visual_artifacts(owner, generated_at);
CREATE TABLE document_versions (
  artifact_id TEXT NOT NULL REFERENCES visual_artifacts(id),
  owner TEXT NOT NULL,
  version_number INTEGER NOT NULL CHECK(version_number > 0),
  version_id TEXT NOT NULL UNIQUE,
  kind TEXT NOT NULL CHECK(kind IN ('GENERATED','EDITED','FINAL','RESTORED','DUPLICATED','LEGACY')),
  created_at TEXT NOT NULL,
  snapshot TEXT NOT NULL,
  from_original TEXT NOT NULL,
  from_previous TEXT NOT NULL,
  restored_from INTEGER,
  PRIMARY KEY(artifact_id, version_number)
);
CREATE INDEX document_versions_owner ON document_versions(owner, artifact_id, version_number);
CREATE TABLE document_history_metadata (
  artifact_id TEXT PRIMARY KEY REFERENCES visual_artifacts(id),
  original_available INTEGER NOT NULL DEFAULT 1,
  duplicate_of TEXT
);
