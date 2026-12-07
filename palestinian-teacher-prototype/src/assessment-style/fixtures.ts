import { createAssessmentBlueprint } from "./blueprint.ts";
import type { AssessmentBlueprint, GroundingOpportunity } from "./types.ts";

export type StyleBlueprintFixtureKey = "worksheet" | "monthly_exam" | "formal_exam";

export const lesson01AssessmentMetadata = {
  sourceLessonId: "lesson-01-01",
  titleAr: "المجاهر",
  grade: 8,
  subject: "science" as const,
  subjectLabelAr: "العلوم والحياة",
  groundingSignals: [
    "concept",
    "fact",
    "definition",
    "experiment",
    "procedure",
    "diagram",
    "visual",
    "table",
    "calculation",
    "comparison",
  ] as GroundingOpportunity[],
};

function lessonBlueprint(
  documentType: "worksheet" | "monthly_exam" | "final_exam",
  totalMarks: number,
  difficulty: "easy" | "balanced" | "challenging",
): AssessmentBlueprint {
  return createAssessmentBlueprint({
    grade: lesson01AssessmentMetadata.grade,
    subject: lesson01AssessmentMetadata.subject,
    documentType,
    totalMarks,
    difficulty,
    groundingSignals: lesson01AssessmentMetadata.groundingSignals,
    sourceLessonIds: [lesson01AssessmentMetadata.sourceLessonId],
  });
}

export const lesson01BlueprintFixtures: Record<StyleBlueprintFixtureKey, AssessmentBlueprint> = {
  worksheet: lessonBlueprint("worksheet", 13, "balanced"),
  monthly_exam: lessonBlueprint("monthly_exam", 20, "balanced"),
  formal_exam: lessonBlueprint("final_exam", 20, "balanced"),
};
