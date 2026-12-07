import { assessmentStyleVersion, type BaseProfile } from "../types.ts";

export const palestinianSchoolBaseProfile: BaseProfile = {
  id: assessmentStyleVersion,
  version: assessmentStyleVersion,
  language: "ar",
  direction: "rtl",
  conventions: [
    "اللغة العربية واتجاه الكتابة من اليمين إلى اليسار.",
    "أسئلة مرقّمة بوضوح مع علامات ظاهرة لكل سؤال أو نشاط.",
    "تعليمات مهنية قصيرة ومناسبة للصف.",
    "حقول معلومات الطالب واسم المدرسة والشعبة والتاريخ.",
    "مساحة إجابة تتناسب مع نوع السؤال ومستواه.",
    "نسخة المعلم تتضمن الإجابة المتوقعة وسلم التصحيح ومصادر ودية.",
    "مصدر المستند هو المدرسة، ولا يُوصف بأنه صادر رسمياً عن جهة حكومية.",
  ],
  qualityPrinciples: [
    "curriculum-grounded",
    "clear",
    "age appropriate",
    "print ready",
    "balanced",
    "not robotic",
    "not generic AI output",
  ],
  identity: {
    issuer: "school",
    forbiddenIssuerClaims: [
      "دولة فلسطين",
      "وزارة التربية والتعليم",
      "المركز الوطني للقياس والتقويم",
    ],
  },
  studentInfoFields: ["اسم الطالب", "الصف والشعبة", "التاريخ"],
  teacherFields: ["اسم المعلم", "مديرية التربية والتعليم", "المدرسة", "العام الدراسي"],
  instructionStyle: [
    "ابدأ بتعليمات قصيرة توضّح المطلوب دون إطالة.",
    "اذكر عدد الأسئلة أو الأنشطة والعلامة الكلية بوضوح.",
    "استخدم مصطلحات مدرسية فلسطينية مألوفة.",
  ],
  answerSpaceDefaults: [
    { questionType: "mcq", spaceAr: "دائرة أو مربع اختيار بجانب كل خيار", lines: 0 },
    { questionType: "true_false", spaceAr: "خانتا صحيح وخطأ", lines: 0 },
    { questionType: "fill_blank", spaceAr: "فراغ قصير داخل العبارة", lines: 1 },
    { questionType: "matching", spaceAr: "جدول من عمودين", lines: 0 },
    { questionType: "short_answer", spaceAr: "سطران للإجابة", lines: 2 },
    { questionType: "explanation", spaceAr: "ثلاثة أسطر للتعليل", lines: 3 },
    { questionType: "calculation", spaceAr: "مساحة للخطوات ثم الناتج", lines: 3 },
    { questionType: "proof", spaceAr: "مساحة للبرهان أو التبرير", lines: 4 },
    { questionType: "image", spaceAr: "مساحة للتسمية أو القراءة البصرية", lines: 2 },
    { questionType: "table", spaceAr: "جدول إكمال", lines: 0 },
  ],
  pageCoveragePolicy: {
    mode: "diagnostic_only",
    blocking: false,
    noteAr: "تُبلَّغ تغطية الصفحات الفعلية كتشخيص فقط؛ المعيار هو تغطية المفاهيم والأهداف والتوازن المعرفي وتنوع الأدلة.",
  },
};
