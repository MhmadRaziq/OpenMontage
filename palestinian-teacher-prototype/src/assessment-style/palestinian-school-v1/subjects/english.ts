import type { SubjectProfile } from "../../types.ts";

export const englishSubjectProfile: SubjectProfile = {
  id: "english",
  version: "english-v1",
  labelAr: "اللغة الإنجليزية",
  cognitiveWeights: { knowledge: 25, understanding: 25, application: 30, analysis: 20 },
  questionTypePreferences: [
    { type: "reading_comprehension", labelAr: "reading comprehension", weight: 1 },
    { type: "vocabulary", labelAr: "vocabulary", weight: 0.85 },
    { type: "grammar", labelAr: "grammar", weight: 0.8 },
    { type: "reference", labelAr: "reference to text", weight: 0.75 },
    { type: "fill_blank", labelAr: "completion", weight: 0.7 },
    { type: "writing", labelAr: "writing", weight: 0.75 },
    { type: "matching", labelAr: "matching", weight: 0.55 },
    { type: "mcq", labelAr: "multiple choice", weight: 0.35 },
  ],
  discouragedPatterns: [
    "مفردات واختيار من متعدد دون نص أو سياق",
    "أسئلة كتابة بلا نموذج أو معيار تقييم واضح",
  ],
  visualOpportunities: ["text", "visual", "concept", "fact"],
  coverageTargets: [
    { kind: "concept", labelAr: "language concepts", minimumDistinct: 3 },
    { kind: "learning_objective", labelAr: "learning objectives", minimumDistinct: 2 },
    { kind: "evidence_item", labelAr: "text or vocabulary evidence", minimumDistinct: 3 },
    { kind: "cognitive_level", labelAr: "cognitive levels", minimumDistinct: 3 },
  ],
  answerSpaceHints: [
    { questionType: "reading_comprehension", spaceAr: "short written answer lines", lines: 3 },
    { questionType: "writing", spaceAr: "guided writing space", lines: 5 },
    { questionType: "reference", spaceAr: "line for quoted evidence", lines: 1 },
  ],
  guidanceAr: [
    "اربط الأسئلة بنص أو سياق لغوي واضح.",
    "اجعل مهمة الكتابة مرتبطة بالمفردات والقواعد التي درسها الطالب.",
  ],
};
