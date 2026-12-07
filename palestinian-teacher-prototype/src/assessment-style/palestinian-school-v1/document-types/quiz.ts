import type { DocumentTypeProfile } from "../../types.ts";

export const quizDocumentProfile: DocumentTypeProfile = {
  id: "quiz",
  version: "quiz-v1",
  labelAr: "اختبار قصير",
  purposeAr: "تقييم تكويني سريع",
  headerStyle: "formal",
  majorQuestionNumbering: "numbered",
  sectionPlan: [
    {
      id: "quiz-recall",
      titleAr: "السؤال الأول: تذكّر وفهم سريع",
      purposeAr: "فحص مختصر للأفكار الأساسية.",
      weight: 0.6,
      cognitiveLevels: ["knowledge", "understanding"],
      questionTypeBias: ["fill_blank", "matching", "true_false", "short_answer"],
      subpartsAllowed: false,
      answerSpace: "إجابات قصيرة جداً.",
    },
    {
      id: "quiz-application",
      titleAr: "السؤال الثاني: تطبيق مختصر",
      purposeAr: "توظيف الفكرة في موقف بسيط.",
      weight: 0.4,
      cognitiveLevels: ["application"],
      questionTypeBias: ["calculation", "short_answer", "image"],
      subpartsAllowed: false,
      answerSpace: "سطر أو سطران.",
    },
  ],
  minutesPerMark: 1.5,
  fixedMinutes: 0,
  studentInfoFields: ["اسم الطالب", "التاريخ"],
  guidanceAr: [
    "اجعل العلامات والوقت محدودين.",
    "ركّز على عدد صغير من الأهداف.",
    "تجنّب الأسئلة الطويلة متعددة الأجزاء.",
  ],
};
