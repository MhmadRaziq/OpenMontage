ALTER TABLE pilot_budget_reservations ADD COLUMN owner_id TEXT;
ALTER TABLE pilot_budget_reservations ADD COLUMN lease_token TEXT;
ALTER TABLE pilot_budget_reservations ADD COLUMN lease_expires_at INTEGER;
ALTER TABLE pilot_budget_reservations ADD COLUMN lease_version INTEGER NOT NULL DEFAULT 0;
CREATE INDEX pilot_budget_lease_expiry ON pilot_budget_reservations(status, lease_expires_at);
