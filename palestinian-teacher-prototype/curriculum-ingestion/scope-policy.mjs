const portal = "https://elearn.edu.ps";
const ministry = "https://moe.edu.ps";

export const scopePolicy = [
  { grade:10, branch:null, classification:"shared_subject_scope", isCurrent:false, source:portal + "/c10-cur10/" },
  { grade:11, branch:null, classification:"third_party_classification", isCurrent:false, source:portal + "/oer/" },
  { grade:11, branch:"vocational", classification:"duplicate_scope", isCurrent:false, source:portal + "/11m/" },
  { grade:12, branch:"commercial", classification:"third_party_classification", isCurrent:false, source:portal + "/cir12/" },
  { grade:12, branch:"track-beb88e32d2aa41f674ea", classification:"legacy_branch", isCurrent:false, source:ministry + "/c/12970" },
  { grade:12, branch:"track-93a4a11be20106e57243", classification:"historical_only", isCurrent:false, source:ministry + "/gaza/subjects" },
  { grade:12, branch:"track-d9b2a5b9405408287c65", classification:"historical_only", isCurrent:false, source:ministry + "/gaza/subjects" },
  { grade:12, branch:"track-b3c601cf6ec74f0d236e", classification:"unresolved", isCurrent:false, source:ministry + "/gaza/subjects" },
];

export function canPublishScope(book, branch, semester, allowed) {
  if (!allowed || book.status !== "parsed" && book.status !== "reviewed" && book.status !== "validated") return false;
  if (scopePolicy.some((row) => row.grade === book.grade && row.branch === branch && !row.isCurrent)) return false;
  const scoped = (book.scopeAssignments ?? []).filter((row) => row.branch === branch);
  return !scoped.length || scoped.some((row) =>
    row.isCurrent && (row.semester === "both" || row.semester === String(semester)));
}
