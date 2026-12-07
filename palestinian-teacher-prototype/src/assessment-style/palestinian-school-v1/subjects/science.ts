import type { SubjectProfile } from "../../types.ts";

export const scienceSubjectProfile: SubjectProfile = {
  id: "science",
  version: "science-v1",
  labelAr: "العلوم والحياة",
  cognitiveWeights: { knowledge: 30, understanding: 30, application: 25, analysis: 15 },
  questionTypePreferences: [
    { type: "definition", labelAr: "تعريف مفهوم", weight: 0.7 },
    { type: "explanation", labelAr: "تعليل علمي", weight: 1 },
    { type: "comparison", labelAr: "مقارنة", weight: 0.95 },
    { type: "classification", labelAr: "تصنيف", weight: 0.85 },
    { type: "experiment", labelAr: "تجربة أو ملاحظة", weight: 0.9 },
    { type: "procedure", labelAr: "خطوات عمل", weight: 0.8 },
    { type: "diagram_interpretation", labelAr: "قراءة رسم", weight: 0.9 },
    { type: "table", labelAr: "جدول بيانات", weight: 0.85 },
    { type: "calculation", labelAr: "حساب علمي", weight: 0.8 },
    { type: "short_answer", labelAr: "إجابة قصيرة", weight: 0.75 },
    { type: "fill_blank", labelAr: "إكمال", weight: 0.45 },
    { type: "mcq", labelAr: "اختيار من متعدد", weight: 0.3 },
    { type: "true_false", labelAr: "صحيح وخطأ", weight: 0.2 },
  ],
  discouragedPatterns: [
    "الاعتماد الدائم على اختيار من متعدد + صحيح وخطأ + إجابة قصيرة",
    "تكرار أسئلة لا تتجاوز استرجاع تواريخ أو أرقام أو أسماء دون توظيفها في فهم أو تطبيق",
    "إضافة صورة بدون هدف تعليمي أو سؤال مرتبط بها",
  ],
  visualOpportunities: ["concept", "fact", "experiment", "procedure", "diagram", "visual", "table", "calculation", "comparison"],
  coverageTargets: [
    { kind: "concept", labelAr: "مفاهيم علمية أساسية", minimumDistinct: 3 },
    { kind: "learning_objective", labelAr: "أهداف تعليمية", minimumDistinct: 2 },
    { kind: "evidence_item", labelAr: "أدلة من المادة المصدرية", minimumDistinct: 4 },
    { kind: "cognitive_level", labelAr: "مستويات معرفية", minimumDistinct: 3 },
  ],
  answerSpaceHints: [
    { questionType: "experiment", spaceAr: "مساحة لملاحظات التجربة وخطواتها", lines: 3 },
    { questionType: "procedure", spaceAr: "خطوات مرقّمة", lines: 3 },
    { questionType: "diagram_interpretation", spaceAr: "مساحة لتسمية الرسم وقراءته", lines: 2 },
    { questionType: "calculation", spaceAr: "مساحة للخطوات ثم الناتج", lines: 3 },
    { questionType: "comparison", spaceAr: "جدول أو سطور للمقارنة", lines: 3 },
  ],
  guidanceAr: [
    "امزج بين التعريف والملاحظة والتطبيق والتعليل بدلاً من نمط سؤال واحد.",
    "عند وجود تجربة أو رسم أو جدول أو حساب في المادة المصدرية، اجعله محوراً في المخطط.",
    "اجعل الملاحظة أو القياس أو التصنيف مرتبطاً بالدليل التعليمي لا بسؤال إنشائي عام.",
    "فضّل التعليل والمقارنة والتطبيق المدعومة بالأدلة على تكرار سؤال واحد حول نفس المفهوم.",
  ],
};
