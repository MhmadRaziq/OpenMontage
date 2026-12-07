-- The review and exact version snapshot are the durable calibration evidence.
-- A view avoids a second write/export that could lose feedback or drift from history.
CREATE VIEW document_review_calibration_evidence AS
 SELECT r.id AS review_id,r.owner,r.artifact_id,r.version_number,r.fingerprint,r.created_at,
        r.record AS review_record,v.snapshot AS document_snapshot
 FROM document_teacher_reviews r
 JOIN document_versions v ON v.owner=r.owner AND v.artifact_id=r.artifact_id AND v.version_number=r.version_number;
