-- Append-only teacher feedback, bound to an exact Smart History version/content.
CREATE TABLE document_teacher_reviews (
 id TEXT PRIMARY KEY,
 artifact_id TEXT NOT NULL REFERENCES visual_artifacts(id),
 owner TEXT NOT NULL,
 version_number INTEGER NOT NULL,
 fingerprint TEXT NOT NULL,
 created_at TEXT NOT NULL,
 record TEXT NOT NULL
);
CREATE INDEX document_teacher_reviews_owner ON document_teacher_reviews(owner, artifact_id, created_at);
