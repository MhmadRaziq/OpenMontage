import type { SubjectId } from "./types.ts";
import { resolveSubjectProfile, SubjectProfileNotFoundError, subjectProfileMapping } from "../lib/subject-profile.ts";
export const subjectProfileAliases: Readonly<Record<string, SubjectId>> = Object.fromEntries(
  Object.entries(subjectProfileMapping).flatMap(([id, mapping]) => "profileId" in mapping ? [[id, mapping.profileId]] : []),
);
export function resolveSubjectProfileId(raw: string | undefined): SubjectId | undefined {
  if (!raw) return undefined;
  try {
    const resolution = resolveSubjectProfile(raw);
    return resolution.profileId;
  } catch (e) {
    if (e instanceof SubjectProfileNotFoundError) return undefined;
    throw e;
  }
}
