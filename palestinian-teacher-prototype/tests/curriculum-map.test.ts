import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const root = new URL("../curriculum-map/", import.meta.url);
const read = <T>(path: string): T => JSON.parse(readFileSync(new URL(path, root), "utf8"));
type Scope = {
  id: string | null; status: string; common_assignments: string[];
  specializations: { specialization_id: string; specialization_label_ar: string;
    inherits_branch_common: boolean; semesters: Record<string, Record<string, string[]>> }[];
};
type Resource = {
  id: string; grade: number; branch: string; semester: string; subject: string; title: string;
  specialization_id: string | null; course_code: string; existing_book_id: string | null;
  book_assignment_current_status: string; current_applicability_verified: boolean; file_verified: boolean;
};
type MapData = { hierarchy: { grade: number; branches: Scope[] }[]; resources: Record<string, Resource> };
const map = read<MapData>("OFFICIAL-CURRICULUM-MAP.json");
const at = (grade: number, branch: string) => map.hierarchy.find((g) => g.grade === grade)!.branches.find((b) => b.id === branch)!;
const industrial = at(11, "industrial");
const assignments = Object.values(map.resources);

test("live grade paths are separate from scoped specialties", () => {
  assert.equal(map.hierarchy.length, 12);
  assert.deepEqual(map.hierarchy[9].branches.map((b) => b.id), ["academic","vocational"]);
  assert.equal(map.hierarchy[10].branches.some((b) => b.id === "vocational"), false);
  for (const g of map.hierarchy) for (const b of g.branches) for (const scope of b.specializations) {
    for (const term of Object.values(scope.semesters)) for (const ids of Object.values(term)) for (const id of ids) {
      const entry = map.resources[id];
      assert.deepEqual([entry.grade, entry.branch, entry.specialization_id], [g.grade,b.id,scope.specialization_id]);
    }
  }
});

test("branch-common textbooks apply by reference without duplicated specialist assignments", () => {
  assert.ok(industrial.specializations.every((s) => s.inherits_branch_common));
  const common = industrial.common_assignments.map((id) => map.resources[id]);
  assert.ok(common.some((r) => r.subject.includes("الرياضيات")));
  assert.ok(common.every((r) => r.specialization_id === null));
  const scoped = assignments.filter((r) => r.specialization_id);
  assert.ok(scoped.every((r) => r.course_code === "vocational-specialization-course"));
  assert.equal(scoped.some((r) => industrial.common_assignments.includes(r.id)), false);
});

test("Mobile Applications annual mapping and automotive scopes stay distinct", () => {
  const names = ["تطبيقات الهواتف الذكية","كهرباء السيارات","ميكانيكا السيارات","أوتوميكاترونكس","تجليس هياكل المركبات ودهانها"];
  const specs = names.map((name) => industrial.specializations.find((s) => s.specialization_label_ar === name)!);
  assert.equal(new Set(specs.map((s) => s.specialization_id)).size, names.length);
  for (const spec of specs) {
    const books = assignments.filter((r) => r.specialization_id === spec.specialization_id);
    assert.ok(books.every((r) => r.file_verified && r.existing_book_id && !r.current_applicability_verified));
    if (spec === specs[0]) {
      assert.deepEqual(books.map((r) => r.semester), ["both"]);
      assert.deepEqual(spec.semesters["1"], spec.semesters["2"]);
    } else assert.deepEqual(books.map((r) => r.semester).sort(), ["1","2"]);
  }
});

test("normalized Grade 12 graphic design alias has one scope and confirmed tree excludes uncertain books", () => {
  const grade12 = at(12, "industrial");
  const aliases = grade12.specializations.filter((s) => /التصميم ال[جچ]رافيكي/.test(s.specialization_label_ar));
  assert.equal(aliases.length, 1);
  const current = read<{ books: Record<string, { current_status: string; current_applicability_verified: boolean }> }>("CURRENT-CURRICULUM-TREE.json");
  assert.ok(Object.values(current.books).every((b) => b.current_status === "CURRENT_CONFIRMED" && b.current_applicability_verified));
  const broken = assignments.find((r) => r.book_assignment_current_status === "BROKEN_OFFICIAL");
  assert.equal(broken?.grade,11);
  assert.equal(broken?.branch,"sharia");
  assert.equal(broken?.semester,"2");
});
