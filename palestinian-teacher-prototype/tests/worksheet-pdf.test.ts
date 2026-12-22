import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Readable } from "node:stream";
import test from "node:test";
import { booksHttp } from "../server/curriculum/books.ts";
import { visualArtifactStore, visualDbPath } from "../server/local/visual-artifacts.ts";
import { initialState } from "../src/lib/storage.ts";

test("Worksheet PDF requires the owning teacher, same origin and a current approval", async t => {
  const dir = mkdtempSync(join(tmpdir(), "worksheet-pdf-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const profileDb = join(dir, "profiles.sqlite3");
  const worksheet = initialState().artifacts.find(artifact => artifact.type === "worksheet")!;
  visualArtifactStore(visualDbPath(profileDb)).record({
    teacherId: "teacher-a", requestId: crypto.randomUUID(), task: "worksheet",
    bookEditionId: worksheet.scope.bookEdition, lessonIds: worksheet.scope.lessonIds,
    pageCount: 1, groundingMode: "VISUAL_ONLY", provider: "mock", model: "mock",
    requestedAt: worksheet.createdAt, durationMs: 0, status: "completed", modelCalls: 0,
  }, worksheet);
  const localOrigin = "http://127.0.0.1:5257";

  async function request(owner?: string, origin = localOrigin, view = 0) {
    const req = Object.assign(Readable.from([Buffer.from(JSON.stringify({ view, fingerprint: "draft", version: 1 }))]), {
      method: "POST", url: `/api/grounding/artifacts/${worksheet.id}/worksheet-pdf`,
      headers: { host: "127.0.0.1:5257", origin, "content-type": "application/json" },
      socket: { remoteAddress: "127.0.0.1" },
    }) as unknown as IncomingMessage;
    let status = 0;
    const res = { writeHead(code: number) { status = code; }, end() {} } as unknown as ServerResponse;
    await booksHttp(req, res, () => assert.fail("unhandled request"), async () =>
      owner ? { id: owner, local: true, teachingPairs: [] } : null, { profileDb });
    return status;
  }
  assert.equal(await request(), 401);
  assert.equal(await request("teacher-b"), 404);
  assert.equal(await request("teacher-a", "https://other.invalid"), 403);
  assert.equal(await request("teacher-a", localOrigin, 3), 400);
  assert.equal(await request("teacher-a"), 409);
});
