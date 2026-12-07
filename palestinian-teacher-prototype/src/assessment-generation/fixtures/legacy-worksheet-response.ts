import { lesson01BlueprintFixtures } from "../../assessment-style/index.ts";
import { reviewedWorksheetArtifact } from "../../document-engine/fixtures.ts";
import type { Question } from "../../types.ts";
import { validatePedagogicalQuality } from "../validators/validatePedagogicalQuality.ts";
import type { GeneratedAssessmentResponse, PedagogicalQualityOptions, PedagogicalQualityReport } from "../validators/qualityTypes.ts";
import { lesson01GroundingPack } from "./lesson-01-01-grounding-pack.ts";

const cognitiveByQuestionId: Record<string, "knowledge" | "understanding" | "application" | "analysis"> = {
  "ebe9f2e6-7338-4333-ac43-76bfd9ef313b": "knowledge",
  "6632f357-8b9c-4f61-8c80-3771061bb5fb": "knowledge",
  "9bdaafe1-e0eb-4548-984d-13858aad0cfa": "knowledge",
  "b263377c-4a1d-42e5-81ba-76ee8bfb978e": "knowledge",
  "3bee4109-9299-4c01-a6f7-4477047562c3": "understanding",
  "2e36a998-dfdb-4af7-a96c-fb380851aa9f": "understanding",
  "1722e8b5-9ff2-4963-8978-34fd762f82a5": "understanding",
  "db9f2e99-481b-499e-b32f-09507ee2b7f7": "analysis",
  "e0a4a0f6-0968-46fb-b8f5-c7ee81177b5d": "application",
  "e3ed04e1-4f5a-42ef-8028-8d7311725f2a": "application",
};

function questionTypeOf(question: Question): string {
  if (question.prompt.startsWith("قارن")) return "comparison";
  if (question.prompt.startsWith("اذكر ما يضاف")) return "procedure";
  return question.type === "short" ? "short_answer" : question.type;
}

/** Read-only projection of the legacy artifact into the validator input shape. */
export const legacyWorksheetResponse: GeneratedAssessmentResponse = {
  metadata: {
    title: reviewedWorksheetArtifact.title,
    documentType: "worksheet",
    totalMarks: reviewedWorksheetArtifact.target,
    durationMinutes: reviewedWorksheetArtifact.duration,
    sourceLessonIds: reviewedWorksheetArtifact.scope.lessonIds,
  },
  sections: [{
    id: "legacy-worksheet",
    title: reviewedWorksheetArtifact.title,
    marks: reviewedWorksheetArtifact.questions.reduce((sum, question) => sum + question.marks, 0),
    questions: reviewedWorksheetArtifact.questions.map((question) => ({
      id: question.id,
      kind: question.type === "short" ? "short_answer" : question.type,
      questionType: questionTypeOf(question),
      prompt: question.prompt,
      marks: question.marks,
      options: question.options,
      expectedAnswer: question.answer,
      rubric: question.rubric,
      evidenceRefs: [...new Set([...(question.sourceEvidence ?? []), ...(question.answerEvidence ?? [])])],
      cognitiveLevel: cognitiveByQuestionId[question.id] ?? "understanding",
      difficulty: "balanced",
    })),
  }],
};

export const legacyWorksheetQualityOptions: PedagogicalQualityOptions = {
  response: legacyWorksheetResponse,
  blueprint: lesson01BlueprintFixtures.worksheet,
  groundingPack: lesson01GroundingPack,
  grade: 8,
  subject: "science",
  strictRubric: false,
  strictStructure: false,
  strictDistractors: false,
};

export const legacyWorksheetQualityReport: PedagogicalQualityReport = validatePedagogicalQuality(legacyWorksheetQualityOptions);
