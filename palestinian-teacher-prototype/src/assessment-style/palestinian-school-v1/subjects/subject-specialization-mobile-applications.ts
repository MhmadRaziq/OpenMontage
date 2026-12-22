import type { SubjectProfile } from "../../types.ts";

export const subjectSpecializationMobileApplicationsSubjectProfile: SubjectProfile = {
  id: "subject-specialization-mobile-applications",
  version: "mobile-applications-v1",
  labelAr: "تطبيقات الهواتف الذكية",
  cognitiveWeights: { knowledge: 20, understanding: 25, application: 35, analysis: 20 },
  questionTypePreferences: [
    { type: "short_answer", labelAr: "خطوات تطوير", weight: 1 },
    { type: "calculation", labelAr: "حساب تقني", weight: 0.9 },
    { type: "short_answer", labelAr: "مسألة تطبيقية", weight: 0.9 },
  ],
  discouragedPatterns: ["نظرية دون تطبيق"],
  visualOpportunities: ["text", "visual", "diagram"],
  coverageTargets: [
    { kind: "concept", labelAr: "مفاهيم تطوير تطبيقات", minimumDistinct: 3 },
    { kind: "learning_objective", labelAr: "مهارات تطوير", minimumDistinct: 2 },
  ],
  answerSpaceHints: [
    { questionType: "procedure", spaceAr: "خطوات", lines: 5 },
    { questionType: "calculation", spaceAr: "مساحة للحل", lines: 4 },
  ],
  guidanceAr: ["اربط بالبيئة التطويرية الحقيقية"],
};
