import type { DocumentTypeProfile } from "../../types.ts";

export const monthlyExamDocumentProfile: DocumentTypeProfile = {
  id: "monthly_exam",
  version: "monthly-exam-v1",
  labelAr: "امتحان شهري",
  purposeAr: "تقييم مدرسي رسمي",
  headerStyle: "formal",
  majorQuestionNumbering: "numbered",
  sectionPlan: [
    {
      id: "monthly-knowledge",
      titleAr: "السؤال الأول: المعرفة والفهم",
      purposeAr: "قياس المفاهيم الأساسية والفهم المباشر.",
      weight: 0.3,
      cognitiveLevels: ["knowledge", "understanding"],
      questionTypeBias: ["definition", "fill_blank", "matching", "mcq"],
      subpartsAllowed: false,
      answerSpace: "إجابات قصيرة ومنظّمة.",
    },
    {
      id: "monthly-application",
      titleAr: "السؤال الثاني: التطبيق",
      purposeAr: "توظيف المعرفة في مواقف وحسابات وبيانات.",
      weight: 0.4,
      cognitiveLevels: ["application", "understanding"],
      questionTypeBias: ["calculation", "table", "image", "experiment"],
      subpartsAllowed: true,
      answerSpace: "مساحة عمل مع خطوات أو جدول.",
    },
    {
      id: "monthly-reasoning",
      titleAr: "السؤال الثالث: التحليل والتفسير",
      purposeAr: "المقارنة والتعليل وقراءة ما وراء البيانات.",
      weight: 0.3,
      cognitiveLevels: ["analysis", "understanding"],
      questionTypeBias: ["comparison", "explanation", "short_answer"],
      subpartsAllowed: true,
      answerSpace: "سطور للتعليل أو المقارنة.",
    },
  ],
  minutesPerMark: 3,
  fixedMinutes: 0,
  guidanceAr: [
    "استخدم ترويسة مدرسية رسمية واضحة.",
    "صِنّف الأسئلة في أسئلة رئيسية مرقّمة بعلامات ظاهرة.",
    "وازن المحتوى بين المعرفة والتطبيق والتحليل.",
  ],
};
