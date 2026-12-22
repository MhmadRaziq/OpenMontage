/**
 * Grade-band profiles — production grade-band definitions that control
 * pedagogical behavior differences across grade bands.
 *
 * Subject archetype + grade band + document type determines generation
 * behavior. No hardcoded behavior for individual grades unless curriculum
 * policy requires it.
 */
import type { GradeBandId } from "../assessment-style/types";
export type { GradeBandId };

export const gradeBandProfileVersion = "grade-band-profile-v1" as const;

/** Cognitive weight distribution per grade band. */
export type CognitiveWeights = Readonly<Record<"knowledge" | "understanding" | "application" | "analysis", number>>;

/** Grade band profile definition. */
export interface GradeBandProfile {
  readonly id: GradeBandId;
  readonly version: string;
  readonly labelAr: string;
  readonly grades: [number, number];
  readonly cognitiveWeights: CognitiveWeights;
  readonly preferredQuestionTypes: ReadonlyArray<string>;
  readonly discouragedQuestionTypes: ReadonlyArray<string>;
  readonly instructionGuidance: ReadonlyArray<string>;
  readonly densityGuidance: {
    readonly maximumMajorQuestions: number;
    readonly preferredSubparts: "minimal" | "moderate" | "extended";
  };
  readonly answerSpaceGuidance: string;
  readonly formalExamDensity: "light" | "moderate" | "high";
}

/** Maps every grade ID to its grade band. */
export const GRADE_TO_BAND: ReadonlyMap<string, GradeBandId> = new Map([
  // Grades 1-4
  ["grade-1", "grades-1-4"],
  ["grade-2", "grades-1-4"],
  ["grade-3", "grades-1-4"],
  ["grade-4", "grades-1-4"],
  // Grades 5-7
  ["grade-5", "grades-5-7"],
  ["grade-6", "grades-5-7"],
  ["grade-7", "grades-5-7"],
  // Grades 8-10
  ["grade-8", "grades-8-10"],
  ["grade-9", "grades-8-10"],
  ["grade-10", "grades-8-10"],
  // Grades 11-12
  ["grade-11", "grades-11-12"],
  ["grade-12", "grades-11-12"],
] as const);

/**
 * Resolves a grade ID to its grade band ID.
 * 
 * @throws Error if the grade ID has no band mapping.
 */
export function resolveGradeBand(gradeId: string): GradeBandId {
  const bandId = GRADE_TO_BAND.get(gradeId);
  if (!bandId) {
    throw new Error(`No grade band mapping for grade: ${gradeId}`);
  }
  return bandId;
}

/**
 * Checks whether a grade ID has a band mapping.
 */
export function hasGradeBand(gradeId: string): boolean {
  return GRADE_TO_BAND.has(gradeId);
}

/**
 * All grade-band profile definitions.
 */
export const GRADE_BAND_PROFILES: ReadonlyMap<GradeBandId, GradeBandProfile> = new Map([
  [
    "grades-1-4",
    {
      id: "grades-1-4",
      version: "grades-1-4-v1",
      labelAr: "الصفوف 1-4",
      grades: [1, 4],
      cognitiveWeights: { knowledge: 40, understanding: 30, application: 20, analysis: 10 },
      preferredQuestionTypes: ["explanation", "fact", "procedure", "calculation"],
      discouragedQuestionTypes: ["proof", "classification", "multi_step_calculation"],
      instructionGuidance: [
        "استخدم لغة بسيطة وواضحة تناسب سن الطلبة الصغار",
        "اربط المفاهيم بالحياة اليومية الملموسة",
        "تجنب المصطلحات المعقدة دون تفسير",
        "اجعل الأسئلة قصيرة ومركزة على فكرة واحدة",
      ],
      densityGuidance: {
        maximumMajorQuestions: 6,
        preferredSubparts: "minimal",
      },
      answerSpaceGuidance: "مساحات إجابة واسعة مع خطوط موجهة للكتابة",
      formalExamDensity: "light",
    },
  ],
  [
    "grades-5-7",
    {
      id: "grades-5-7",
      version: "grades-5-7-v1",
      labelAr: "الصفوف 5-7",
      grades: [5, 7],
      cognitiveWeights: { knowledge: 30, understanding: 35, application: 25, analysis: 10 },
      preferredQuestionTypes: ["explanation", "fact", "procedure", "calculation", "comparison"],
      discouragedQuestionTypes: ["proof", "multi_step_calculation"],
      instructionGuidance: [
        "قدم解释اً متوسطة التعقيد مع أمثلة توضيحية",
        "اربط المفاهيم ببعضها وبالتطبيقات العملية",
        "اطلب من الطلبة إظهار خطوات الحل",
      ],
      densityGuidance: {
        maximumMajorQuestions: 8,
        preferredSubparts: "moderate",
      },
      answerSpaceGuidance: "مساحات إجابة متوسطة مع مساحات للعملية الحسابية",
      formalExamDensity: "moderate",
    },
  ],
  [
    "grades-8-10",
    {
      id: "grades-8-10",
      version: "grades-8-10-v1",
      labelAr: "الصفوف 8-10",
      grades: [8, 10],
      cognitiveWeights: { knowledge: 25, understanding: 30, application: 25, analysis: 20 },
      preferredQuestionTypes: ["explanation", "calculation", "problem", "comparison", "procedure"],
      discouragedQuestionTypes: [],
      instructionGuidance: [
        "اطلب التفسير والتطبيق وليس الحفظ فقط",
        "اعتمد على البراهين والبرمجة في المواد المناسبة",
        "قم بتوزيع الدرجات على التحليل والتطبيق وليس الحفظ فقط",
      ],
      densityGuidance: {
        maximumMajorQuestions: 10,
        preferredSubparts: "moderate",
      },
      answerSpaceGuidance: "مساحات إجابة معتدلة مع مساحة للعملية والحل",
      formalExamDensity: "moderate",
    },
  ],
  [
    "grades-11-12",
    {
      id: "grades-11-12",
      version: "grades-11-12-v1",
      labelAr: "الصفوف 11-12",
      grades: [11, 12],
      cognitiveWeights: { knowledge: 15, understanding: 25, application: 35, analysis: 25 },
      preferredQuestionTypes: ["problem", "procedure", "explanation", "practical_scenario", "proof"],
      discouragedQuestionTypes: [],
      instructionGuidance: [
        "اعتمد على التحليل والتطبيق العملي",
        "اطلب كتابة خوارزميات ورسم مخططات في المواد التطبيقية",
        "وزّع العلامات على التحليل وكتابة الحل ورسم المخطط",
      ],
      densityGuidance: {
        maximumMajorQuestions: 12,
        preferredSubparts: "extended",
      },
      answerSpaceGuidance: "مساحات إجابة كبيرة مع مساحات للرسم والكود",
      formalExamDensity: "high",
    },
  ],
] as const);

/**
 * Gets the grade-band profile definition for a grade band ID.
 * 
 * @throws Error if the grade band ID is not found.
 */
export function getGradeBandProfile(gradeBandId: GradeBandId): GradeBandProfile {
  const profile = GRADE_BAND_PROFILES.get(gradeBandId);
  if (!profile) {
    throw new Error(`No grade band profile definition for: ${gradeBandId}`);
  }
  return profile;
}

/**
 * Gets all grade-band profile definitions.
 */
export function getAllGradeBandProfiles(): ReadonlyArray<GradeBandProfile> {
  return Array.from(GRADE_BAND_PROFILES.values());
}
