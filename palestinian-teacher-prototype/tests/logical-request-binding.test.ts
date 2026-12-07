import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { openAIPilotStore } from "../server/local/openai-ledger.ts";

test("logical request claims are scoped, immutable and persistent", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "logical-binding-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const path = join(dir, "db.sqlite3");
  const store = openAIPilotStore(path);
  assert.equal(store.claimLogical("a", "x", "f").status, "OWNED");
  assert.equal(store.claimLogical("a", "x", "f").status, "IN_PROGRESS");
  assert.equal(store.claimLogical("a", "x", "changed").status, "CONFLICT");
  assert.equal(store.claimLogical("a", "y", "f").status, "OWNED");
  assert.equal(store.claimLogical("b", "x", "f").status, "OWNED");
  store.finishLogical("a", "x", "artifact");
  store.finishLogical("a", "y");
  store.close();
  const reopened = openAIPilotStore(path);
  assert.equal(reopened.claimLogical("a", "x", "f").status, "COMPLETED");
  assert.equal(reopened.claimLogical("a", "y", "f").status, "FAILED");
  reopened.close();
});
