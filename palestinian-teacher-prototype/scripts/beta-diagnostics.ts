import { DatabaseSync } from "node:sqlite";
import { existsSync } from "node:fs";
import { defaultProfileDb } from "../server/local/profile-db.ts";

if (!existsSync(defaultProfileDb)) {
  console.log("No teacher generation diagnostics recorded yet.");
  process.exit(0);
}

const db = new DatabaseSync(defaultProfileDb, { readOnly: true });
try {
  const rows = db.prepare(`SELECT request_id,task,document_type,started_at,finished_at,outcome,
    terra_calls,luna_calls,terra_cost_micro_usd,luna_cost_micro_usd,failure_reason,
    validation_reason,user_message,artifact_id
    FROM teacher_generation_diagnostics ORDER BY finished_at DESC`).all() as Record<string, unknown>[];
  console.log(JSON.stringify(rows.map((row) => ({
    requestId: row.request_id,
    task: row.task,
    ...(row.document_type ? { documentType: row.document_type } : {}),
    startedAt: row.started_at,
    finishedAt: row.finished_at,
    outcome: row.outcome,
    terraCalls: row.terra_calls,
    lunaCalls: row.luna_calls,
    terraCostUsd: Number(row.terra_cost_micro_usd) / 1_000_000,
    lunaCostUsd: Number(row.luna_cost_micro_usd) / 1_000_000,
    ...(row.failure_reason ? { failureReason: row.failure_reason } : {}),
    ...(row.validation_reason ? { validationReason: row.validation_reason } : {}),
    ...(row.user_message ? { userVisibleMessage: row.user_message } : {}),
    ...(row.artifact_id ? { artifactId: row.artifact_id } : {}),
  })), null, 2));
} finally {
  db.close();
}
