import type { SubjectProfile } from "../../types.ts";

export const islamicSubjectProfile: SubjectProfile = {
  id: "islamic",
  version: "islamic-v1",
  labelAr: "التربية الإسلامية",
  cognitiveWeights: { knowledge: 25, understanding: 30, application: 25, analysis: 20 },
  questionTypePreferences: [
    { type: "text_interpretation", labelAr: "فهم النص", weight: 1 },
    { type: "explanation", labelAr: "بيان المعنى", weight: 0.9 },
    { type: "practical_scenario", labelAr: "تطبيق عملي", weight: 0.85 },
    { type: "comparison", labelAr: "مقارنة", weight: 0.7 },
    { type: "short_answer", labelAr: "إجابة قصيرة", weight: 0.7 },
    { type: "fill_blank", labelAr: "إكمال", weight: 0.55 },
    { type: "mcq", labelAr: "اختيار من متعدد", weight: 0.3 },
  ],
  discouragedPatterns: [
    "أسئلة حفظ منفصلة عن المعنى والسلوك عند توفر نص مصدري",
    "ادّعاء حكم شرعي خارج المادة المصدرية",
  ],
  visualOpportunities: ["text", "concept", "fact", "comparison"],
  coverageTargets: [
    { kind: "concept", labelAr: "مفاهيم إيمانية وقيَمية", minimumDistinct: 3 },
    { kind: "learning_objective", labelAr: "أهداف تعليمية", minimumDistinct: 2 },
    { kind: "evidence_item", labelAr: "نصوص أو أدلة مصدرية", minimumDistinct: 3 },
    { kind: "cognitive_level", labelAr: "مستويات معرفية", minimumDistinct: 3 },
  ],
  answerSpaceHints: [
    { questionType: "text_interpretation", spaceAr: "سطور لفهم النص", lines: 3 },
    { questionType: "explanation", spaceAr: "سطور لبيان المعنى", lines: 3 },
    { questionType: "practical_scenario", spaceAr: "مساحة لموقف تطبيقي", lines: 3 },
  ],
  guidanceAr: [
    "اجعل المعنى والتطبيق قبل التسمية والحفظ.",
    "استخدم النص المصدري عند وجوده ولا تضف أدلة من خارج المادة.",
  ],
};
