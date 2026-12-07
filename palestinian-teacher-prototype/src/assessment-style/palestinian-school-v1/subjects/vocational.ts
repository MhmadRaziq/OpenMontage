import type { SubjectProfile } from "../../types.ts";

export const vocationalSubjectProfile: SubjectProfile = {
  id: "vocational",
  version: "vocational-v1",
  labelAr: "التعليم المهني",
  cognitiveWeights: { knowledge: 20, understanding: 20, application: 40, analysis: 20 },
  questionTypePreferences: [
    { type: "procedure", labelAr: "إجراء مهني", weight: 1 },
    { type: "safety_scenario", labelAr: "موقف سلامة", weight: 0.95 },
    { type: "practical_scenario", labelAr: "موقف عملي", weight: 0.95 },
    { type: "diagnosis", labelAr: "تشخيص عطل", weight: 0.9 },
    { type: "sequencing", labelAr: "ترتيب خطوات العمل", weight: 0.85 },
    { type: "classification", labelAr: "تصنيف الأدوات", weight: 0.7 },
    { type: "short_answer", labelAr: "إجابة قصيرة", weight: 0.6 },
    { type: "mcq", labelAr: "اختيار من متعدد", weight: 0.3 },
  ],
  discouragedPatterns: [
    "أسئلة أدوات نظرية بلا سلامة أو تطبيق عملي",
    "تشخيص عطل خارج نطاق المادة المصدرية",
  ],
  visualOpportunities: ["diagram", "visual", "procedure", "sequence", "fact", "comparison"],
  coverageTargets: [
    { kind: "concept", labelAr: "مفاهيم مهنية", minimumDistinct: 3 },
    { kind: "learning_objective", labelAr: "أهداف أدائية", minimumDistinct: 2 },
    { kind: "evidence_item", labelAr: "أدوات أو خطوات أو قواعد سلامة", minimumDistinct: 4 },
    { kind: "cognitive_level", labelAr: "مستويات معرفية", minimumDistinct: 3 },
  ],
  answerSpaceHints: [
    { questionType: "procedure", spaceAr: "خطوات العمل", lines: 4 },
    { questionType: "safety_scenario", spaceAr: "مساحة للخطر والإجراء الصحيح", lines: 3 },
    { questionType: "diagnosis", spaceAr: "مساحة للملاحظة والسبب والمعالجة", lines: 4 },
  ],
  guidanceAr: [
    "اجعل السلامة وإجراء العمل حاضرين في المخطط.",
    "استخدم مواقف التشخيص والقرار المهني المرتبطة بالمصدر.",
  ],
};
