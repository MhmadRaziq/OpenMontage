import type { GradeBandProfile } from "../../types.ts";

export const grades11To12Profile: GradeBandProfile = {
  id: "grades-11-12",
  version: "grades-11-12-v1",
  labelAr: "الصفوف الحادي عشر والثاني عشر",
  grades: [11, 12],
  cognitiveWeights: { knowledge: 15, understanding: 25, application: 30, analysis: 30 },
  preferredQuestionTypes: [
    "multi_step_calculation",
    "proof",
    "practical_scenario",
    "diagnosis",
    "explanation",
    "table",
    "image",
    "extended_response",
  ],
  discouragedQuestionTypes: ["labeling"],
  instructionGuidance: [
    "اسمح بأسئلة متعددة الأجزاء وإجابات كتابية أطول.",
    "ركّز على التفكير المركّب والتطبيق العالي وتحليل الحالات.",
    "راعِ التخصصات والمسارات المختلفة دون افتراض نموذج واحد لكل الصفوف.",
    "استخدم البنية الرسمية للامتحان عندما يطلب نوع المستند ذلك.",
  ],
  densityGuidance: {
    maximumMajorQuestions: 6,
    preferredSubparts: "extended",
  },
  answerSpaceGuidance: "مساحات أطول للإجابة مع أجزاء فرعية واضحة ومساحة للبراهين أو الحلول المتعددة الخطوات.",
  formalExamDensity: "high",
};
