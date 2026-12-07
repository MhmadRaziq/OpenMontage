import type { SubjectProfile } from "../../types.ts";

export const socialStudiesSubjectProfile: SubjectProfile = {
  id: "social_studies",
  version: "social-studies-v1",
  labelAr: "الدراسات الاجتماعية",
  cognitiveWeights: { knowledge: 25, understanding: 25, application: 25, analysis: 25 },
  questionTypePreferences: [
    { type: "definition", labelAr: "تعريف", weight: 0.8 },
    { type: "classification", labelAr: "تصنيف", weight: 0.75 },
    { type: "comparison", labelAr: "مقارنة", weight: 0.9 },
    { type: "cause_effect", labelAr: "سبب ونتيجة", weight: 0.95 },
    { type: "ordering", labelAr: "ترتيب زمني", weight: 0.8 },
    { type: "map_interpretation", labelAr: "قراءة خريطة", weight: 0.9 },
    { type: "text_interpretation", labelAr: "تفسير نص أو بيانات", weight: 0.85 },
    { type: "short_answer", labelAr: "إجابة قصيرة", weight: 0.7 },
    { type: "mcq", labelAr: "اختيار من متعدد", weight: 0.35 },
  ],
  discouragedPatterns: [
    "أسئلة تواريخ وأسماء بدون تفكير في الأسباب والنتائج",
    "خريطة أو نص غير مرتبطين بسؤال محدد",
  ],
  visualOpportunities: ["map", "visual", "table", "text", "concept", "comparison"],
  coverageTargets: [
    { kind: "concept", labelAr: "مفاهيم جغرافية وتاريخية", minimumDistinct: 3 },
    { kind: "learning_objective", labelAr: "أهداف تعليمية", minimumDistinct: 2 },
    { kind: "evidence_item", labelAr: "خرائط أو نصوص أو بيانات", minimumDistinct: 3 },
    { kind: "cognitive_level", labelAr: "مستويات معرفية", minimumDistinct: 3 },
  ],
  answerSpaceHints: [
    { questionType: "map_interpretation", spaceAr: "مساحة لقراءة الخريطة", lines: 2 },
    { questionType: "cause_effect", spaceAr: "مساحة للسبب والنتيجة", lines: 3 },
    { questionType: "ordering", spaceAr: "سطور مرقّمة للترتيب", lines: 3 },
  ],
  guidanceAr: [
    "اربط الحقائق بالأسباب والنتائج والتفسير.",
    "استخدم الخرائط والجداول والنصوص عندما تكون متاحة في المصدر.",
  ],
};
