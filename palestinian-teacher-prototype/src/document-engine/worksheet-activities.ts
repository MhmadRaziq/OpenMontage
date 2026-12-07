import { palestinianSchoolV1 } from "../assessment-style/index.ts";
import type { AssessmentBlueprint, SubjectId } from "../assessment-style/types.ts";
import { arabicDigits } from "./marks.ts";
import type { AssessmentQuestion, AssessmentSection, QuestionKind } from "./types.ts";

export const worksheetActivityVersion = "worksheet-activity-grouping-v2.1" as const;

export type WorksheetActivityPlan = {
  id: string;
  titleAr: string;
  purposeAr?: string;
  cognitiveLevels?: string[];
  questionTypeBias?: string[];
  derivedFrom: {
    documentType: string;
    subject?: SubjectId;
    grade?: number;
    gradeBand?: string;
  };
};

/** Generic fallback categories. They describe response purpose, never lesson content. */
const kindFallback: Record<QuestionKind, number> = {
  mcq: 0,
  true_false: 0,
  fill_blank: 0,
  matching: 1,
  comparison: 2,
  explanation: 2,
  calculation: 1,
  image: 1,
  table: 1,
  short_answer: 2,
};

export function deriveWorksheetActivityPlan(
  blueprint?: AssessmentBlueprint,
  subject?: SubjectId,
  grade?: number,
): WorksheetActivityPlan[] {
  if (blueprint?.documentType === "worksheet" && blueprint.sections.length) {
    return blueprint.sections.map((section) => ({
      id: section.id,
      titleAr: section.titleAr,
      purposeAr: section.purposeAr,
      cognitiveLevels: section.cognitiveTargets.filter((target) => target.marks > 0).map((target) => target.level),
      questionTypeBias: section.questionTypeTargets.map((target) => target.type),
      derivedFrom: { documentType: blueprint.documentType, subject: blueprint.subjectProfile, grade, gradeBand: blueprint.gradeBand },
    }));
  }
  const profile = palestinianSchoolV1.documentTypes.worksheet;
  const gradeBand = grade !== undefined
    ? Object.values(palestinianSchoolV1.gradeBands).find((band) => grade >= band.grades[0] && grade <= band.grades[1])
    : undefined;
  return profile.sectionPlan.map((section) => ({
    id: section.id,
    titleAr: section.titleAr,
    purposeAr: section.purposeAr,
    cognitiveLevels: section.cognitiveLevels,
    questionTypeBias: section.questionTypeBias,
    derivedFrom: { documentType: profile.id, subject, grade, gradeBand: gradeBand?.id },
  }));
}

function promptPurposeIndex(prompt: string): number | undefined {
  if (/قارن|مقارنة|الفرق بين|فسّر|فسر|لماذا|علّل|علل/iu.test(prompt)) return 2;
  if (/خطوت|الخطوات|طريقة|كيفية|رسم|مخطط|جدول|احسب|أوجد/iu.test(prompt)) return 1;
  return undefined;
}

export function activityIndexForQuestion(question: AssessmentQuestion, plan: WorksheetActivityPlan[]): number {
  const declaredType = question.questionType ?? question.kind;
  const promptIndex = promptPurposeIndex(question.prompt);
  let bestIndex = 0;
  let bestScore = -1;
  plan.forEach((activity, index) => {
    let score = 0;
    if (activity.questionTypeBias?.some((type) => type === declaredType)) score += 4;
    if (activity.cognitiveLevels?.includes(question.cognitiveLevel ?? "")) score += 3;
    if (kindFallback[question.kind] === index) score += 2;
    if (promptIndex === index) score += 2;
    if (score > bestScore) {
      bestScore = score;
      bestIndex = index;
    }
  });
  return bestIndex;
}

/**
 * Groups an existing flat worksheet into pedagogical activities without changing
 * any prompt, option, mark, answer or rubric text.
 */
export function groupQuestionsIntoActivities(
  questions: AssessmentQuestion[],
  plan: WorksheetActivityPlan[],
): AssessmentSection[] {
  if (!plan.length) return [];
  const buckets = plan.map(() => [] as AssessmentQuestion[]);
  for (const question of questions) {
    const index = activityIndexForQuestion(question, plan);
    buckets[index]!.push({
      ...question,
      label: `${arabicDigits(buckets[index]!.length + 1)})`,
    });
  }
  return buckets.flatMap((grouped, index) => {
    if (!grouped.length) return [];
    const activity = plan[index]!;
    return [{
      id: activity.id,
      title: activity.titleAr,
      teacherPurpose: activity.purposeAr,
      questions: grouped,
    }];
  });
}
