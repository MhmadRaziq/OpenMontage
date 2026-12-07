-- Preserve reservations created by earlier local development versions.
CREATE TABLE IF NOT EXISTS pilot_budget_reservations (
  request_id TEXT PRIMARY KEY, reserved_microusd INTEGER NOT NULL,
  actual_microusd INTEGER, status TEXT NOT NULL, created_at TEXT NOT NULL,
  completed_at TEXT
);
ALTER TABLE pilot_budget_reservations ADD COLUMN id TEXT;
ALTER TABLE pilot_budget_reservations ADD COLUMN pilot_id TEXT NOT NULL DEFAULT 'openai-grade8-pilot-v1';
ALTER TABLE pilot_budget_reservations ADD COLUMN generation_request_id TEXT;
ALTER TABLE pilot_budget_reservations ADD COLUMN provider TEXT NOT NULL DEFAULT 'openai';
ALTER TABLE pilot_budget_reservations ADD COLUMN model TEXT;
ALTER TABLE pilot_budget_reservations ADD COLUMN operation TEXT;
ALTER TABLE pilot_budget_reservations ADD COLUMN updated_at TEXT;
ALTER TABLE pilot_budget_reservations ADD COLUMN expires_at TEXT;
UPDATE pilot_budget_reservations SET id=request_id, generation_request_id=request_id, updated_at=COALESCE(completed_at,created_at);
CREATE UNIQUE INDEX pilot_budget_identity ON pilot_budget_reservations(pilot_id, generation_request_id);
CREATE INDEX pilot_budget_pilot ON pilot_budget_reservations(pilot_id);
CREATE INDEX pilot_budget_status ON pilot_budget_reservations(status);
CREATE INDEX pilot_budget_expiry ON pilot_budget_reservations(expires_at);
