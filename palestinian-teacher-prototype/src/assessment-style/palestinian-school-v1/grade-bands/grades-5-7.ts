import type { GradeBandProfile } from "../../types.ts";

export const grades5To7Profile: GradeBandProfile = {
  id: "grades-5-7",
  version: "grades-5-7-v1",
  labelAr: "الصفوف الخامس إلى السابع",
  grades: [5, 7],
  cognitiveWeights: { knowledge: 30, understanding: 30, application: 25, analysis: 15 },
  preferredQuestionTypes: [
    "short_answer",
    "matching",
    "comparison",
    "fill_blank",
    "explanation",
    "table",
    "image",
    "calculation",
  ],
  discouragedQuestionTypes: ["proof", "extended_response"],
  instructionGuidance: [
    "ارفع مستوى الفهم والتطبيق مع إبقاء التعليمات موجزة.",
    "استخدم أسئلة قصيرة مكتوبة ومقارنات بسيطة.",
    "أدخل جداول ورسماً عندما يدعم المحتوى ذلك.",
    "استخدم امتحاناً منظّماً خفيفاً عند الحاجة.",
  ],
  densityGuidance: {
    maximumMajorQuestions: 4,
    preferredSubparts: "moderate",
  },
  answerSpaceGuidance: "مساحات متوسطة للإجابة مع سطر أو سطرين للتعليل عند الحاجة.",
  formalExamDensity: "moderate",
};
