import { lesson01BlueprintFixtures } from "../assessment-style/fixtures.ts";
import type { Artifact } from "../types.ts";
import { adaptArtifactToAssessmentDocument } from "./adapter.ts";
import { demoAssessmentProfile } from "./fixtures.ts";
import { persistedV21ArtifactId, persistedV21WorksheetArtifact } from "./persisted-v21-artifact.ts";
import type { AssessmentDocument } from "./types.ts";

/**
 * Provider-neutral presentation metadata for the already accepted comparison
 * content. It adds no new question text, mark or source fact; it only gives the
 * renderer explicit two-sided columns instead of prose heuristics.
 */
const comparisonOverlays: Record<string, NonNullable<Artifact["questions"][number]["comparison"]>> = {
  q8: {
    aspectLabel: "وجه المقارنة",
    sides: ["خلايا بشرة الصبار", "خلايا الفلين"],
    rows: [
      { aspect: "كون الخلية حية", values: ["حية", "ميتة"] },
      { aspect: "وجود الأنوية", values: ["تحتوي على أنوية", "لا تحتوي على أنوية"] },
    ],
  },
};

function withPresentationMetadata(artifact: Artifact): Artifact {
  const copy = structuredClone(artifact);
  for (const question of copy.questions) {
    const overlay = comparisonOverlays[question.id];
    if (overlay) question.comparison = overlay;
  }
  return copy;
}

/** Offline preview of the latest persisted V2.1 artifact. No provider call. */
export const persistedV21WorksheetDocument: AssessmentDocument = adaptArtifactToAssessmentDocument(
  withPresentationMetadata(persistedV21WorksheetArtifact),
  {
    template: "worksheet",
    profile: demoAssessmentProfile,
    blueprint: lesson01BlueprintFixtures.worksheet,
  },
);

export { persistedV21ArtifactId };
