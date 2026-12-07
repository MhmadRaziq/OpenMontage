ALTER TABLE teacher_document_usage ADD COLUMN quota_cycle TEXT NOT NULL DEFAULT '';
UPDATE teacher_document_usage SET quota_cycle='legacy-'||period;
