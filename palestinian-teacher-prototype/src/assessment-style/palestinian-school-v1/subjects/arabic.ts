import type { SubjectProfile } from "../../types.ts";

export const arabicSubjectProfile: SubjectProfile = {
  id: "arabic",
  version: "arabic-v1",
  labelAr: "اللغة العربية",
  cognitiveWeights: { knowledge: 20, understanding: 25, application: 25, analysis: 30 },
  questionTypePreferences: [
    { type: "reading_comprehension", labelAr: "فهم المقروء", weight: 1 },
    { type: "vocabulary", labelAr: "مفردات", weight: 0.85 },
    { type: "extraction", labelAr: "استخراج من النص", weight: 0.9 },
    { type: "grammar", labelAr: "قواعد", weight: 0.8 },
    { type: "parsing", labelAr: "إعراب", weight: 0.7 },
    { type: "spelling", labelAr: "إملاء", weight: 0.65 },
    { type: "rhetoric", labelAr: "بلاغة", weight: 0.6 },
    { type: "expression", labelAr: "تعبير كتابي", weight: 0.75 },
    { type: "text_interpretation", labelAr: "تفسير النص", weight: 0.85 },
    { type: "mcq", labelAr: "اختيار من متعدد", weight: 0.3 },
  ],
  discouragedPatterns: [
    "امتحان عربي يعتمد على اختيار من متعدد أكثر من النص والتعبير",
    "أسئلة نحوية معزولة عن نص مصدري عندما يوجد نص مناسب",
  ],
  visualOpportunities: ["text", "concept", "fact", "comparison"],
  coverageTargets: [
    { kind: "concept", labelAr: "مفاهيم لغوية", minimumDistinct: 3 },
    { kind: "learning_objective", labelAr: "أهداف تعليمية", minimumDistinct: 2 },
    { kind: "evidence_item", labelAr: "مقاطع أو مفردات من النص", minimumDistinct: 4 },
    { kind: "cognitive_level", labelAr: "مستويات معرفية", minimumDistinct: 3 },
  ],
  answerSpaceHints: [
    { questionType: "reading_comprehension", spaceAr: "سطور للإجابة عن النص", lines: 3 },
    { questionType: "extraction", spaceAr: "فراغ أو سطر للاستخراج", lines: 1 },
    { questionType: "parsing", spaceAr: "مساحة للإعراب", lines: 2 },
    { questionType: "expression", spaceAr: "مساحة تعبير أطول", lines: 5 },
  ],
  guidanceAr: [
    "ابدأ من النص أو المادة اللغوية المصدرية قبل أسئلة القاعدة.",
    "وازن بين الفهم والاستخراج والقواعد والتعبير.",
    "لا تُحوّل ورقة العمل إلى سلسلة اختيار من متعدد.",
  ],
};
