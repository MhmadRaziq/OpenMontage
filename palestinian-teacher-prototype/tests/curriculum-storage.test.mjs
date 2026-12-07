import assert from "node:assert/strict";
import { existsSync, readFileSync, realpathSync } from "node:fs";
import { test } from "node:test";
import { describeWorkingCopy, selectWorkingCopy, workingCopyChange } from "../scripts/curriculum-storage-policy.mjs";

test("regional and partial resources never become full working textbooks", () => {
  const candidates = [
    { status: "REGIONAL_OFFICIAL_GUIDANCE", eligible: true, sha256: "regional" },
    { status: "PARTIAL_RESOURCE", eligible: true, sha256: "partial" },
  ];
  assert.equal(selectWorkingCopy(candidates), null);
  assert.equal(describeWorkingCopy(null, {}, 200).availabilityStatus, "MISSING_FULL_EDITION");
});

test("a verified official edition replaces a recovered working copy and records both references", () => {
  const mirror = { status: "RECOVERED_MIRROR", eligible: true, sha256: "mirror", pageCount: 224 };
  const regional = { status: "REGIONAL_OFFICIAL_GUIDANCE", eligible: true, sha256: "regional", pageCount: 130 };
  const assignment = { is_teacher_selectable: false };
  const previous = { ...describeWorkingCopy(selectWorkingCopy([regional, mirror]), assignment, 224), physicalFile: "mirror.pdf" };
  assert.equal(previous.temporaryWorkingCopy, true);
  assert.equal(previous.teacherSelectable, false);
  const official = { status: "OFFICIAL_CURRENT", eligible: true, sha256: "official", pageCount: 224, officialSourceVerified: true };
  const copies = [regional, mirror, official];
  const next = describeWorkingCopy(selectWorkingCopy(copies), assignment, 224);
  assert.equal(next.officialSourceVerified, true);
  assert.equal(next.temporaryWorkingCopy, false);
  assert.equal(next.teacherSelectable, false);
  assert.equal(copies[1], mirror);
  const change = workingCopyChange(previous, next, "official.pdf");
  assert.equal(change.previous.path, "mirror.pdf");
  assert.equal(change.next.path, "official.pdf");
  assert.deepEqual(change.comparison, { previousPages: 224, newPages: 224, byteIdentical: false });
  assert.equal(workingCopyChange(next, next, "official.pdf"), null);
});

const stage = new URL("../curriculum-data-v2/", import.meta.url);
const location = (path) => new URL(path, stage);
const json = (path) => JSON.parse(readFileSync(location(path), "utf8"));
const noLocalData = !existsSync(location("MANIFEST.json"));
test("local migration preserves IDs and deduplicates annual and semester-specific textbook files", { skip: noLocalData }, () => {
  const assignments = json("catalog/assignments.json");
  const original = JSON.parse(readFileSync(new URL("../curriculum-final/ALL-KNOWN-CURRICULUM-TREE.json", import.meta.url), "utf8"));
  const ids = assignments.map((row) => [row.assignmentId, row.bookEditionId, row.subjectId, row.branchId, row.specializationScopeId]);
  assert.deepEqual(ids, original.assignments.map((row) => [
    row.id, row.book_edition_id, row.subject_id, row.branch_id ?? null, row.specialization_scope_id ?? null,
  ]));
  assert.equal(assignments.some((row) => row.workingCopyPath?.includes("/annual/")), true);
  assert.equal(assignments.some((row) => row.workingCopyPath?.includes("/semester-1/")), true);
  const working = assignments.filter((row) => row.workingCopyPath);
  const shared = working.find((row) => working.some((other) =>
    other.assignmentId !== row.assignmentId && other.sha256 === row.sha256));
  assert.ok(shared);
  const alias = working.find((row) => row.assignmentId !== shared.assignmentId && row.sha256 === shared.sha256);
  assert.equal(realpathSync(location(shared.workingCopyPath)), realpathSync(location(alias.workingCopyPath)));
});

test("local migration keeps high-confidence recovery private and full-edition gaps explicit", { skip: noLocalData }, () => {
  const items = [...json("catalog/assignments.json"), ...json("catalog/recovery-scopes.json")];
  const mobile = items.find((row) => row.evidenceScopeId === "2025-109:64");
  assert.equal(mobile.workingCopyStatus, "RECOVERED_MIRROR");
  assert.equal(mobile.pageCount, 224);
  assert.equal(mobile.teacherSelectable, false);
  assert.equal(mobile.officialSourceVerified, false);
  assert.ok(existsSync(location(mobile.workingCopyPath)));
  const sharia = items.find((row) => row.assignmentId === "official-ac75066b3d5d76c9b0");
  assert.equal(sharia.workingCopyStatus, "CONTENT_MATCHED_TO_OFFICIAL");
  assert.equal(sharia.pageCount, 120);
  assert.equal(sharia.brokenOfficialUrls.length, 2);
  assert.equal(sharia.teacherSelectable, false);
  const body = items.find((row) => row.evidenceScopeId === "2025-109:54");
  assert.equal(body.expectedPageCount, 240);
  assert.equal(body.workingCopyPath, null);
  const oldBody = items.find((row) => row.assignmentId === "official-be8f2fa8e5db3da4fe");
  assert.equal(oldBody.editionMismatch, true);
  assert.equal(oldBody.expectedPageCount, 144);
  assert.equal(oldBody.actualPageCount, 128);
  assert.equal(oldBody.workingCopyPath, null);
  const plant = items.find((row) => row.assignmentId === "official-691a5e57673e805a81");
  assert.equal(plant.expectedPageCount, 200);
  assert.ok(existsSync(location(plant.regionalGuidanceFile)));
  assert.equal(plant.workingCopyPath, null);
  const animal = items.find((row) => row.assignmentId === "official-70b014a3bdebfbd5d9");
  assert.equal(animal.expectedPageCount, 176);
  assert.ok(existsSync(location(animal.regionalGuidanceFile)));
  assert.equal(animal.workingCopyPath, null);
});
