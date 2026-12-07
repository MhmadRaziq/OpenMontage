import type { SubjectProfile } from "../../types.ts";

/**
 * Practical Training is a problem-solving subject: every scenario must move the
 * student through analysing the problem (inputs, outputs, processing), writing
 * the algorithm, and representing it as a flowchart.
 */
export const practicalTrainingSubjectProfile: SubjectProfile = {
  id: "practical_training",
  version: "practical-training-v1",
  labelAr: "التدريب العملي",
  cognitiveWeights: { knowledge: 10, understanding: 20, application: 35, analysis: 35 },
  questionTypePreferences: [
    { type: "practical_scenario", labelAr: "مهمة عملية متكاملة", weight: 1 },
    { type: "procedure", labelAr: "كتابة خطوات الحل", weight: 0.95 },
    { type: "representation", labelAr: "تمثيل الحل بمخطط", weight: 0.95 },
    { type: "sequencing", labelAr: "ترتيب خطوات الخوارزمية", weight: 0.8 },
    { type: "diagram_interpretation", labelAr: "قراءة مخطط سير العمليات", weight: 0.75 },
    { type: "explanation", labelAr: "تعليل قرار في الخوارزمية", weight: 0.5 },
  ],
  discouragedPatterns: [
    "أسئلة اختيار من متعدد أو صح وخطأ في امتحان التدريب العملي",
    "حفظ تعريفات أو مصطلحات دون تحليل مسألة أو كتابة خوارزمية أو رسم مخطط",
    "سؤال عملي بلا مدخلات ومخرجات ومعالجة محددة",
  ],
  visualOpportunities: ["procedure", "sequence", "diagram", "visual", "calculation", "concept"],
  coverageTargets: [
    { kind: "concept", labelAr: "مفاهيم التدريب العملي", minimumDistinct: 3 },
    { kind: "learning_objective", labelAr: "أهداف حل المسائل", minimumDistinct: 2 },
    { kind: "evidence_item", labelAr: "خطوات وخوارزميات ومخططات", minimumDistinct: 4 },
    { kind: "cognitive_level", labelAr: "مستويات معرفية", minimumDistinct: 3 },
  ],
  answerSpaceHints: [
    { questionType: "practical_scenario", spaceAr: "جدول أو مساحة لتحليل المدخلات والمخرجات والمعالجة", lines: 4 },
    { questionType: "procedure", spaceAr: "خطوات الخوارزمية مرقمة", lines: 6 },
    { questionType: "representation", spaceAr: "مساحة رسم مخطط سير العمليات (draw.io)", lines: 8 },
    { questionType: "sequencing", spaceAr: "ترقيم الخطوات أو ترتيبها", lines: 3 },
  ],
  guidanceAr: [
    "اجعل كل سؤال رئيسي سيناريو عملياً واحداً متكاملاً لا مجموعة أسئلة نظرية.",
    "اطلب من الطالب تحليل المدخلات والمخرجات والمعالجة قبل كتابة الخوارزمية.",
    "اطلب رسم مخطط سير العمليات بعد الخوارزمية، مع بداية ونهاية وقرارات وأسهم واضحة.",
    "وزّع علامات كل سيناريو على التحليل وكتابة الخوارزمية ورسم المخطط.",
    "لا تستخدم اختيار من متعدد أو صح وخطأ في التدريب العملي.",
  ],
};
