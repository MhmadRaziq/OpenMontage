import type { GeneratedAssessmentResponse, GeneratedQuestion } from "../assessment-generation/validators/qualityTypes.ts";
import type { Artifact } from "../types.ts";
import type { AssessmentComparison } from "./types.ts";

/**
 * Offline helpers for previewing a persisted monthly artifact. They clone the
 * artifact before applying any presentation overlay, so the saved historical
 * record is never changed. Comparison metadata must be supplied explicitly;
 * no Arabic prose is parsed to infer it.
 */
export const monthlyArtifactPreviewVersion = "monthly-artifact-preview-v1" as const;

export type MonthlyComparisonOverlay = Record<string, AssessmentComparison>;

export function applyMonthlyComparisonOverlay(
  artifact: Artifact,
  overlay: MonthlyComparisonOverlay,
): Artifact {
  const clone = structuredClone(artifact);
  for (const question of clone.questions ?? []) {
    const comparison = overlay[question.id];
    if (comparison) question.comparison = structuredClone(comparison);
  }
  return clone;
}

function generatedQuestionOf(question: Artifact["questions"][number]): GeneratedQuestion {
  return {
    id: question.id,
    kind: question.type,
    prompt: question.prompt,
    marks: question.marks,
    options: question.options ?? null,
    expectedAnswer: question.answer,
    rubric: question.rubric,
    evidenceRefs: [...(question.sourceEvidence ?? []), ...(question.answerEvidence ?? [])],
    cognitiveLevel: question.cognitiveLevel as GeneratedQuestion["cognitiveLevel"],
    difficulty: "balanced",
    questionType: question.questionType ?? question.type,
    visualRef: question.visualRef ?? null,
    comparisonSubjects: null,
    comparisonDimensions: null,
    parts: [],
    items: [],
  };
}

/** Projects a flat persisted monthly artifact back into the generated-response shape used by the v1 validators. */
export function monthlyResponseFromArtifact(artifact: Artifact): GeneratedAssessmentResponse {
  const byId = new Map((artifact.questions ?? []).map((question) => [question.id, question]));
  const sections = (artifact.sections ?? []).map((section) => {
    const questions = (section.questionIds ?? [])
      .flatMap((id) => {
        const question = byId.get(id);
        return question ? [generatedQuestionOf(question)] : [];
      });
    return {
      id: section.id,
      title: section.title,
      purpose: section.purpose ?? null,
      marks: questions.reduce((total, question) => total + question.marks, 0),
      evidenceRefs: section.sourceEvidence ?? [],
      questions,
    };
  });
  return {
    metadata: {
      title: artifact.title,
      documentType: "monthly_exam",
      totalMarks: artifact.target ?? 0,
      durationMinutes: artifact.duration ?? 0,
      sourceLessonIds: artifact.scope?.lessonIds ?? [],
    },
    sections,
  };
}
