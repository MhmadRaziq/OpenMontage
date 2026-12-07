import type { GradeBandProfile } from "../../types.ts";

export const grades1To4Profile: GradeBandProfile = {
  id: "grades-1-4",
  version: "grades-1-4-v1",
  labelAr: "الصفوف الأول إلى الرابع",
  grades: [1, 4],
  cognitiveWeights: { knowledge: 45, understanding: 30, application: 20, analysis: 5 },
  preferredQuestionTypes: [
    "oral_response",
    "performance_task",
    "matching",
    "classification",
    "fill_blank",
    "labeling",
    "image",
    "short_answer",
  ],
  discouragedQuestionTypes: ["proof", "multi_step_calculation", "text_interpretation", "extended_response"],
  instructionGuidance: [
    "استخدم تعليمات قصيرة بجمل واحدة أو جملتين.",
    "فضّل المطابقة والتصنيف والإكمال والأنشطة البصرية.",
    "اترك مساحة قصيرة للكتابة أو مجالاً للإجابة الشفوية والأدائية.",
    "تجنّب كثافة الامتحان الرسمي في أوراق العمل اليومية.",
  ],
  densityGuidance: {
    maximumMajorQuestions: 3,
    preferredSubparts: "minimal",
  },
  answerSpaceGuidance: "مساحات قصيرة وواضحة، مع صور أو رموز عندما يساعد ذلك على الفهم.",
  formalExamDensity: "light",
};
