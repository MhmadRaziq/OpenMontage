import type { GradeBandProfile } from "../../types.ts";

export const grades8To10Profile: GradeBandProfile = {
  id: "grades-8-10",
  version: "grades-8-10-v1",
  labelAr: "الصفوف الثامن إلى العاشر",
  grades: [8, 10],
  cognitiveWeights: { knowledge: 25, understanding: 30, application: 25, analysis: 20 },
  preferredQuestionTypes: [
    "explanation",
    "comparison",
    "calculation",
    "table",
    "image",
    "experiment",
    "short_answer",
    "mcq",
  ],
  discouragedQuestionTypes: ["oral_response"],
  instructionGuidance: [
    "وازن بين المعرفة والفهم والتطبيق والتحليل.",
    "استخدم الأشكال والجداول والتجارب والحسابات عندما يوجد دليل تعليمي عليها.",
    "اطلب تعليلاً مختصراً وقراءة للبيانات بدلاً من التذكّر فقط.",
    "نظّم الامتحان في أسئلة رئيسية وأجزاء فرعية عند الاقتضاء.",
  ],
  densityGuidance: {
    maximumMajorQuestions: 5,
    preferredSubparts: "moderate",
  },
  answerSpaceGuidance: "مساحات متوسطة مع خطوات للحساب أو التعليل ومساحة للجداول والرسوم.",
  formalExamDensity: "moderate",
};
