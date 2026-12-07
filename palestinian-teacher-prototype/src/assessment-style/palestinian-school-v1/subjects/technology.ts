import type { SubjectProfile } from "../../types.ts";

export const technologySubjectProfile: SubjectProfile = {
  id: "technology",
  version: "technology-v1",
  labelAr: "التكنولوجيا",
  cognitiveWeights: { knowledge: 20, understanding: 25, application: 35, analysis: 20 },
  questionTypePreferences: [
    { type: "definition", labelAr: "مفهوم تقني", weight: 0.7 },
    { type: "procedure", labelAr: "خطوات", weight: 0.95 },
    { type: "sequencing", labelAr: "ترتيب خطوات", weight: 0.9 },
    { type: "practical_scenario", labelAr: "موقف تطبيقي", weight: 1 },
    { type: "diagnosis", labelAr: "تشخيص مشكلة", weight: 0.85 },
    { type: "diagram_interpretation", labelAr: "قراءة مخطط", weight: 0.8 },
    { type: "short_answer", labelAr: "إجابة قصيرة", weight: 0.6 },
    { type: "mcq", labelAr: "اختيار من متعدد", weight: 0.3 },
  ],
  discouragedPatterns: [
    "تعريفات تقنية بلا تطبيق أو موقف عملي",
    "خطوات عملية غير مرتبطة بمهمة أو هدف",
  ],
  visualOpportunities: ["concept", "fact", "diagram", "visual", "procedure", "sequence", "table"],
  coverageTargets: [
    { kind: "concept", labelAr: "مفاهيم تقنية", minimumDistinct: 3 },
    { kind: "learning_objective", labelAr: "أهداف تعليمية", minimumDistinct: 2 },
    { kind: "evidence_item", labelAr: "خطوات أو مخططات أو أدلة", minimumDistinct: 3 },
    { kind: "cognitive_level", labelAr: "مستويات معرفية", minimumDistinct: 3 },
  ],
  answerSpaceHints: [
    { questionType: "procedure", spaceAr: "خطوات مرقّمة", lines: 4 },
    { questionType: "sequencing", spaceAr: "مساحة للترتيب", lines: 3 },
    { questionType: "diagnosis", spaceAr: "مساحة للسبب والحل", lines: 4 },
  ],
  guidanceAr: [
    "اجعل التطبيق والخطوات في صلب ورقة العمل.",
    "استخدم المخططات والسيناريوهات العملية عند توفرها في المصدر.",
  ],
};
