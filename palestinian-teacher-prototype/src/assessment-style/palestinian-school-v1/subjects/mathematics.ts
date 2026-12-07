import type { SubjectProfile } from "../../types.ts";

export const mathematicsSubjectProfile: SubjectProfile = {
  id: "mathematics",
  version: "mathematics-v1",
  labelAr: "الرياضيات",
  cognitiveWeights: { knowledge: 20, understanding: 25, application: 35, analysis: 20 },
  questionTypePreferences: [
    { type: "calculation", labelAr: "حساب مباشر", weight: 1 },
    { type: "multi_step_calculation", labelAr: "حساب متعدد الخطوات", weight: 0.95 },
    { type: "word_problem", labelAr: "مسألة تطبيقية", weight: 0.95 },
    { type: "representation", labelAr: "تمثيل رياضي", weight: 0.8 },
    { type: "proof", labelAr: "برهان أو تبرير", weight: 0.7 },
    { type: "table", labelAr: "جدول", weight: 0.7 },
    { type: "image", labelAr: "رسم أو شكل", weight: 0.65 },
    { type: "explanation", labelAr: "تبرير الحل", weight: 0.75 },
    { type: "mcq", labelAr: "اختيار من متعدد", weight: 0.25 },
  ],
  discouragedPatterns: [
    "اكتفاء بالحساب دون تبرير عندما يكون التبرير مناسباً للصف",
    "مسائل بلا سياق أو تمثيل عند توفرهما في المصدر",
  ],
  visualOpportunities: ["concept", "fact", "diagram", "visual", "table", "calculation", "comparison"],
  coverageTargets: [
    { kind: "concept", labelAr: "مفاهيم ومهارات", minimumDistinct: 3 },
    { kind: "learning_objective", labelAr: "أهداف تعليمية", minimumDistinct: 2 },
    { kind: "evidence_item", labelAr: "أمثلة أو معطيات مصدرية", minimumDistinct: 3 },
    { kind: "cognitive_level", labelAr: "مستويات معرفية", minimumDistinct: 3 },
  ],
  answerSpaceHints: [
    { questionType: "calculation", spaceAr: "مساحة للخطوات والحل", lines: 3 },
    { questionType: "multi_step_calculation", spaceAr: "مساحة أطول للخطوات", lines: 4 },
    { questionType: "word_problem", spaceAr: "مساحة للتمثيل ثم الحل", lines: 4 },
    { questionType: "proof", spaceAr: "مساحة للبرهان", lines: 4 },
  ],
  guidanceAr: [
    "اجعل الحلّ مدرّجاً حسب العمر: حساب مباشر ثم مسألة ثم تبرير.",
    "استخدم الأشكال والجداول والرسوم عندما يساعد ذلك على التمثيل.",
    "لا تكثر الاختيار من متعدد في ورقة العمل إلا لهدف تقييم سريع.",
  ],
};
