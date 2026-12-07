import type { SubjectId } from "./types.ts";

/**
 * Curriculum subject ids that are not themselves registered assessment-style
 * profile ids. Every alias must point at a registered profile; unknown ids are
 * rejected by the callers that validate against `palestinianSchoolV1.subjects`.
 */
export const subjectProfileAliases: Readonly<Record<string, SubjectId>> = {
  "subject-specialization-mobile-applications": "vocational",
  "subject-practical-training": "practical_training",
};

/** Resolves a curriculum subject id to its assessment-style profile id. */
export function resolveSubjectProfileId(raw: string | undefined): SubjectId | undefined {
  if (!raw) return undefined;
  return subjectProfileAliases[raw] ?? (raw as SubjectId);
}
