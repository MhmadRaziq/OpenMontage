import type { SubjectProfile } from "../../types.ts";

export const subjectPracticalTrainingSubjectProfile: SubjectProfile = {
  id: "subject-practical-training",
  version: "subject-practical-training-v1",
  labelAr: "التدريب العملي (مادة خاصة)",
  cognitiveWeights: { knowledge: 0, understanding: 15, application: 55, analysis: 30 },
  questionTypePreferences: [
    { type: "practical_scenario", labelAr: "مهمة عملية متكاملة", weight: 1 },
    { type: "procedure", labelAr: "خوارزمية", weight: 0.95 },
    { type: "representation", labelAr: "مخطط سير عمليات", weight: 0.95 },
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
  ],
  guidanceAr: [
    "اجعل كل سؤال رئيسي سيناريو عملياً واحداً متكاملاً لا مجموعة أسئلة نظرية.",
    "اطلب من الطالب تحليل المدخلات والمخرجات والمعالجة قبل كتابة الخوارزمية.",
    "اطلب رسم مخطط سير العمليات بعد الخوارزمية، مع بداية ونهاية وقرارات وأسهم.",
    "وزّع علامات كل سؤال على التحليل وكتابة الخوارزمية ورسم المخطط.",
    "لا تستخدم اختيار من متعدد ولا صح وخطأ في التدريب العملي.",
    "اجعل كل مثال ومصطلح وإجابة مدعوماً بحزم الدرس فقط، وكل سؤال مرتبط بدرسه وحده.",
    "قدم معيار تصحيح واضحاً لكل علامة.",
  ],
};
