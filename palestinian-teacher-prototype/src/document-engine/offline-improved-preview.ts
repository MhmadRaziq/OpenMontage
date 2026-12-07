import { lesson01BlueprintFixtures } from "../assessment-style/fixtures.ts";
import { realGrade8WorksheetResponse } from "../assessment-generation/fixtures/real-grade8-worksheet-response.ts";
import type { GeneratedQuestion, GeneratedRubric } from "../assessment-generation/validators/qualityTypes.ts";
import { answerSpaceForQuestion } from "./answer-space.ts";
import { demoAssessmentProfile, reviewedWorksheetArtifact } from "./fixtures.ts";
import { arabicDigits, marksPhrase } from "./marks.ts";
import type { AssessmentDocument, AssessmentQuestion, QuestionKind } from "./types.ts";
import { deriveWorksheetActivityPlan, groupQuestionsIntoActivities } from "./worksheet-activities.ts";

const kindByQuestionType: Record<string, QuestionKind> = {
  mcq: "mcq",
  true_false: "true_false",
  fill_blank: "fill_blank",
  matching: "matching",
  comparison: "comparison",
  explanation: "explanation",
  calculation: "calculation",
  image: "image",
  table: "table",
  definition: "short_answer",
  short_answer: "short_answer",
  procedure: "short_answer",
  experiment: "short_answer",
  representation: "image",
  diagram_interpretation: "image",
  labeling: "image",
};

export function renderGeneratedRubric(rubric: GeneratedRubric | undefined): string | undefined {
  if (!rubric) return undefined;
  if (typeof rubric === "string") return rubric;
  return rubric.map((point) => `${point.point} (${marksPhrase(point.marks)})`).join("؛ ");
}

function toAssessmentQuestion(generated: GeneratedQuestion, index: number): AssessmentQuestion {
  const questionType = generated.questionType ?? generated.kind ?? "short_answer";
  const kind = kindByQuestionType[questionType] ?? "short_answer";
  const question: AssessmentQuestion = {
    id: generated.id,
    kind,
    label: `${arabicDigits(index + 1)})`,
    prompt: generated.prompt,
    options: generated.options ?? undefined,
    answer: generated.expectedAnswer,
    rubric: renderGeneratedRubric(generated.rubric),
    marks: generated.marks,
    sourceReferenceIds: [`friendly-source-${generated.id}`],
    questionType,
    cognitiveLevel: generated.cognitiveLevel,
  };
  question.answerSpaceHint = answerSpaceForQuestion(question).labelAr || questionType;
  return question;
}

/**
 * Dev-only, read-only projection of the retained provider response into the
 * current worksheet renderer. It changes grouping and answer space only; all
 * prompts, marks, answers and rubrics come from the frozen response.
 */
export function buildOfflineImprovedWorksheetDocument(): AssessmentDocument {
  const questions = realGrade8WorksheetResponse.sections
    .flatMap((section) => section.questions ?? [])
    .map(toAssessmentQuestion);
  const plan = deriveWorksheetActivityPlan(lesson01BlueprintFixtures.worksheet, "science", 8);
  const scope = reviewedWorksheetArtifact.scope;
  const document: AssessmentDocument = {
    id: "offline-improved-grade8-worksheet",
    template: "worksheet",
    metadata: {
      title: realGrade8WorksheetResponse.metadata?.title || "ورقة عمل",
      totalMarks: realGrade8WorksheetResponse.metadata?.totalMarks ?? 0,
    },
    header: {
      kind: "worksheet",
      subject: scope.subjectLabel,
      grade: scope.gradeLabel,
      semester: scope.semesterLabel,
      unit: scope.unitLabels[0],
      lesson: scope.lessonLabels[0],
      academicYear: demoAssessmentProfile.academicYear,
      duration: `${realGrade8WorksheetResponse.metadata?.durationMinutes ?? 45} دقيقة`,
    },
    instructions: [reviewedWorksheetArtifact.instructions],
    sections: groupQuestionsIntoActivities(questions, plan),
    answerKey: questions.map((question) => ({
      questionId: question.id,
      answer: question.answer ?? "",
      marks: question.marks,
    })),
    rubric: questions.map((question) => ({
      questionId: question.id,
      text: question.rubric ?? "",
      marks: question.marks,
    })),
    sourceReferences: questions.map((question) => ({
      id: `friendly-source-${question.id}`,
      label: "الكتاب المدرسي",
    })),
  };
  return document;
}

export const offlineImprovedWorksheetDocument = buildOfflineImprovedWorksheetDocument();
