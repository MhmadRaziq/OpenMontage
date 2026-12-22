import type { SubjectProfile } from "../../types.ts";

export const christianSubjectProfile: SubjectProfile = {
  id: "christian",
  version: "christian-v1",
  labelAr: "التربية المسيحية",
  cognitiveWeights: { knowledge: 35, understanding: 30, application: 20, analysis: 15 },
  questionTypePreferences: [
    { type: "explanation", labelAr: "تفسير ديني", weight: 1 },
    { type: "short_answer", labelAr: "معلومة دينية", weight: 0.9 },
  ],
  discouragedPatterns: ["حفظ نصوص دون فهم"],
  visualOpportunities: ["text", "visual"],
  coverageTargets: [
    { kind: "concept", labelAr: "مفاهيم دينية", minimumDistinct: 3 },
  ],
  answerSpaceHints: [
    { questionType: "explanation", spaceAr: "سطور للإجابة", lines: 3 },
  ],
  guidanceAr: ["استشهد بالكتاب المقدس"],
};
