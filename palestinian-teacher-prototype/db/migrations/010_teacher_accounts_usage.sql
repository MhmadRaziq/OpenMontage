CREATE TABLE teacher_credentials (
  teacher_id TEXT PRIMARY KEY REFERENCES teacher_profiles(user_id),
  email TEXT NOT NULL UNIQUE, salt TEXT NOT NULL, password_hash TEXT NOT NULL
);
CREATE TABLE teacher_plans (
  teacher_id TEXT PRIMARY KEY REFERENCES teacher_profiles(user_id),
  plan TEXT NOT NULL CHECK(plan IN ('free','paid')),
  status TEXT NOT NULL CHECK(status IN ('active','expired')),
  trial_limit INTEGER NOT NULL CHECK(trial_limit BETWEEN 1 AND 3),
  monthly_limit INTEGER NOT NULL CHECK(monthly_limit >= 0),
  cost_ceiling INTEGER NOT NULL CHECK(cost_ceiling >= 0),
  paid_until TEXT, updated_at TEXT NOT NULL
);
CREATE TABLE teacher_document_usage (
  teacher_id TEXT NOT NULL REFERENCES teacher_profiles(user_id), request_id TEXT NOT NULL,
  fingerprint TEXT NOT NULL, period TEXT NOT NULL, plan TEXT NOT NULL,
  state TEXT NOT NULL CHECK(state IN ('pending','succeeded','failed')),
  artifact TEXT, created_at TEXT NOT NULL,
  PRIMARY KEY(teacher_id,request_id)
);
CREATE TABLE teacher_cost_usage (
  teacher_id TEXT NOT NULL REFERENCES teacher_profiles(user_id), attempt_id TEXT NOT NULL,
  request_id TEXT NOT NULL, period TEXT NOT NULL,
  kind TEXT NOT NULL CHECK(kind IN ('terra','luna')),
  reserved INTEGER NOT NULL CHECK(reserved >= 0), actual INTEGER,
  state TEXT NOT NULL CHECK(state IN ('reserved','settled','uncertain')),
  PRIMARY KEY(teacher_id,attempt_id)
);
CREATE INDEX teacher_cost_period ON teacher_cost_usage(teacher_id,period);
CREATE TABLE teacher_plan_events (
  event_id TEXT PRIMARY KEY, teacher_id TEXT NOT NULL, details TEXT NOT NULL, created_at TEXT NOT NULL
);
CREATE TABLE teacher_login_attempts (key TEXT PRIMARY KEY, attempts INTEGER NOT NULL, window_start INTEGER NOT NULL);
