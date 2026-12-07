CREATE TABLE teacher_preferences (
 id TEXT PRIMARY KEY,
 owner TEXT NOT NULL,
 scope TEXT NOT NULL,
 feature TEXT NOT NULL,
 record TEXT NOT NULL,
 updated_at TEXT NOT NULL
);
CREATE INDEX teacher_preferences_owner ON teacher_preferences(owner,feature);
