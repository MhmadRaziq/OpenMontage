import assert from "node:assert/strict";
import { test } from "node:test";
import { generateFromTextbook, type TextbookGenerationRequest } from "../src/data/textbook-pilot.ts";

test("caller can reuse the same submission ID for transport retries", async () => {
  const seen: string[] = [];
  const send: typeof fetch = async (_input, init) => {
    seen.push(new Headers(init?.headers).get("X-Generation-Request-Id")!);
    throw Error("synthetic network interruption");
  };
  const request = { task: "worksheet" } as TextbookGenerationRequest;
  for (let i = 0; i < 2; i++) await assert.rejects(() => generateFromTextbook(request, "", send, "submission-id"), /network_error/);
  assert.deepEqual(seen, ["submission-id", "submission-id"]);
});
