import type { SubjectProfile } from "../../types.ts";

/**
 * Practical Training assesses hands-on programming with source-grounded Kotlin tasks.
 */
export const practicalTrainingSubjectProfile: SubjectProfile = {
  id: "practical_training",
  version: "practical-training-v1",
  labelAr: "التدريب العملي",
  cognitiveWeights: { knowledge: 0, understanding: 15, application: 55, analysis: 30 },
  questionTypePreferences: [
    { type: "practical_scenario", labelAr: "مهمة عملية متكاملة", weight: 1 },
    { type: "practical_scenario", labelAr: "مهمة برمجية بلغة Kotlin", weight: 1 },
  ],
  discouragedPatterns: [
    "أسئلة اختيار من متعدد أو صح وخطأ أو تعريفات واستدعاء معلومات دون تنفيذ شفرة",
    "سؤال عملي بلا فعل برمجي قابل للتنفيذ والاختبار في IntelliJ IDEA باستخدام Kotlin",
    "مهمة لا تستند إلى تمرين مصدر موثق من الدروس المختارة",
  ],
  visualOpportunities: ["procedure", "sequence", "diagram", "visual", "calculation", "concept"],
  coverageTargets: [
    { kind: "concept", labelAr: "مفاهيم التدريب العملي", minimumDistinct: 3 },
    { kind: "learning_objective", labelAr: "أهداف حل المسائل", minimumDistinct: 2 },
    { kind: "evidence_item", labelAr: "خطوات وخوارزميات ومخططات", minimumDistinct: 4 },
    { kind: "cognitive_level", labelAr: "مستويات معرفية", minimumDistinct: 3 },
  ],
  answerSpaceHints: [
    { questionType: "practical_scenario", spaceAr: "مساحة كافية لكتابة برنامج Kotlin كاملاً واختباره", lines: 14 },
  ],
  guidanceAr: [
    "اجعل كل سؤال رئيسي مهمة برمجية قابلة للتنفيذ والاختبار في IntelliJ IDEA باستخدام Kotlin.",
    "اطلب برنامجاً كاملاً أو إكمال شفرة أو تعديلها أو تصحيحها أو اختبارها، مع مدخلات وسلوك ومخرجات ومطلوب واضح.",
    "اربط كل مهمة بتمرين مختلف من المصدر مع الدرس والصفحة والدليل.",
    "أرفق مفتاح إجابة كاملاً وحالات اختبار وناتجاً متوقعاً وسلماً للعلامات الجزئية.",
    "لا تستخدم اختياراً من متعدد أو صح وخطأ أو تعريفات أو استدعاء معلومات فقط.",
  ],
};
