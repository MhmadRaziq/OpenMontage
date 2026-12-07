import type { AIProvider, VisualModelInput } from "../../server/visual-provider.ts";
import { sectionTypes, timedSections } from "../../src/lib/generation-contract.ts";

export function mockVisualDocument(input: VisualModelInput) {
  const base = { insufficientSource: false, title: "مورد اختبار آلي", instructions: "أجب عن الأسئلة." };
  if (input.request.task === "lesson_plan") {
    const duration = input.request.config.duration;
    return { ...base, sections: sectionTypes.map((type) => ({
      type, title: "قسم تجريبي", text: "نص تجريبي لا يستخدم للتدريس.",
      minutes: timedSections.includes(type) ? Math.floor(duration / timedSections.length) +
        (timedSections.indexOf(type) === 0 ? duration % timedSections.length : 0) : null,
      sourcePages: [input.pages[0].physicalPage], requiresVisualContext: false,
    })) };
  }
  let n = 0;
  return { ...base, questions: input.request.config.rows.filter((row) => row.enabled).flatMap((row) =>
    Array.from({ length: row.count }, () => {
      const lesson = input.lessons[n++ % input.lessons.length];
      const options = row.type === "mcq" ? ["أ", "ب", "ج", "د"] : [];
      return { type: row.type, lessonId: lesson.id, prompt: "سؤال مصطنع " + n, expression: "CO₂ → H₂O",
        options, answer: options[0] ?? (row.type === "true_false" ? "صحيح" : "إجابة تجريبية"),
        marks: row.marks, rubric: "معيار تجريبي", sourcePages: [lesson.pages[0]], requiresVisualContext: true };
    }),
  ) };
}

export function mockAIProvider(generate: AIProvider["generate"] = async (input) => mockVisualDocument(input)): AIProvider {
  return { model: "synthetic-fixture", name: "mock", generate };
}
