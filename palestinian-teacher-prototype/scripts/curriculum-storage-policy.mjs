export const sourceRanks = Object.freeze({
  OFFICIAL_CURRENT: 1,
  OFFICIAL_RECENT: 2,
  OFFICIAL_HISTORICAL: 3,
  CONTENT_MATCHED_TO_OFFICIAL: 4,
  RECOVERED_MIRROR: 5,
  REGIONAL_OFFICIAL_GUIDANCE: 6,
  PARTIAL_RESOURCE: 7,
  UNKNOWN: 8,
});

export function selectWorkingCopy(candidates) {
  return candidates.filter((copy) => copy.eligible && sourceRanks[copy.status] <= 5)
    .sort((a, b) => sourceRanks[a.status] - sourceRanks[b.status] || a.sha256.localeCompare(b.sha256))[0] ?? null;
}

export function describeWorkingCopy(copy, assignment, expectedPageCount) {
  return {
    workingCopyStatus: copy?.status ?? "UNKNOWN",
    availabilityStatus: copy ? "WORKING_COPY_AVAILABLE" : "MISSING_FULL_EDITION",
    officialSourceVerified: copy?.officialSourceVerified ?? false,
    contentMatchedToOfficial: copy?.contentMatchedToOfficial ?? false,
    contentMatchConfidence: copy?.contentMatchConfidence ?? null,
    temporaryWorkingCopy: !!copy && sourceRanks[copy.status] >= 4,
    replacementNeeded: !copy || copy.status !== "OFFICIAL_CURRENT",
    teacherSelectable: !!assignment.is_teacher_selectable,
    accessStatus: assignment.access_status ?? null,
    sourceUrl: copy?.sourceUrl ?? null,
    officialUrl: assignment.official_pdf_url ?? null,
    pageCount: copy?.pageCount ?? null,
    expectedPageCount: expectedPageCount ?? null,
    sha256: copy?.sha256 ?? null,
  };
}

export function workingCopyChange(previous, next, physicalFile) {
  if (!previous || (previous.sha256 === next.sha256 && previous.workingCopyStatus === next.workingCopyStatus)) return null;
  return {
    previous: { sha256: previous.sha256, status: previous.workingCopyStatus, path: previous.physicalFile },
    next: { sha256: next.sha256, status: next.workingCopyStatus, path: physicalFile },
    comparison: previous.sha256 && next.sha256
      ? { previousPages: previous.pageCount, newPages: next.pageCount, byteIdentical: previous.sha256 === next.sha256 }
      : null,
  };
}
