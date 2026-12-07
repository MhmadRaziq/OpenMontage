import type { ModelAdapter } from "../../server/service.ts";
import {
  sectionTypes,
  timedSections,
} from "../../src/lib/generation-contract.ts";
import type { GenerationInput } from "../../src/lib/generation-contract.ts";
export function modelFixture(input: GenerationInput) {
  let index = 0;
  return input.task === "lesson_plan"
    ? {
        title: "تحضير تجريبي",
        instructions: "خطة قابلة للتعديل",
        sections: sectionTypes.map((type, i) => ({
          type,
          title: [
            "الأهداف التعليمية",
            "الوسائل والمواد",
            "التمهيد",
            "النشاط الرئيسي",
            "دور المعلم",
            "دور الطلبة",
            "التطبيق",
            "التقويم التكويني",
            "الواجب",
          ][i],
          text: "يناقش الطلبة خطوات الحل.",
          minutes: !timedSections.includes(type)
            ? null
            : type === "main_activity"
              ? input.config.duration - 15
              : 5,
        })),
      }
    : {
        title: "ورقة تجريبية",
        instructions: "اكتب خطوات الحل",
        questions: input.config.rows
          .filter((row) => row.enabled)
          .flatMap((row) =>
            Array.from({ length: row.count }, () => ({
              id: "untrusted-model-id",
              type: row.type,
              lessonId:
                input.config.lessonIds[index++ % input.config.lessonIds.length],
              prompt: "أوجد الناتج",
              expression: row.type === "true_false" ? `(${index + 1}) + 4 = ${index + 5}` : `(${index + 1}) + 4`,
              options: row.type === "mcq" ? [String(index + 5), String(index + 6), "1", "0"] : [],
              answer: row.type === "true_false" ? "صحيح" : String(index + 5),
              marks: row.marks,
              rubric: "تحقق من الإشارة واشرح خطوات الحل.",
            })),
          ),
      };
}
export const fixtureAdapter: ModelAdapter = {
  name: "test-fixture",
  model: "fixture-v1",
  async generate(input) {
    return modelFixture(input);
  },
};
