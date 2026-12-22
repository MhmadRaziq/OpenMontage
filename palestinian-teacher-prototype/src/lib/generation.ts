import { snapshotSources } from "../data/curriculum.ts";
import type { GroundedSnapshot } from "../data/textbook-pilot.ts";
import type { Artifact, Config, Question, Scope, Task, TextbookCitation } from "../types.ts";

export const taskLabels: Record<Task, string> = {
  worksheet: "ورقة عمل",
  exam: "اختبار",
  lesson_plan: "تحضير درس",
};
export const typeLabels = {
  mcq: "اختيار من متعدد",
  true_false: "صح أو خطأ",
  short: "أسئلة قصيرة",
  problem: "مسائل وتطبيقات",
};
export function defaultConfig(type: Task, lessonId: string): Config {
  return {
    rows: [
      { type: "mcq", enabled: true, count: type === "exam" ? 5 : 4, marks: 1 },
      {
        type: "true_false",
        enabled: true,
        count: type === "exam" ? 5 : 3,
        marks: 1,
      },
      {
        type: "short",
        enabled: true,
        count: type === "exam" ? 2 : 3,
        marks: 2,
      },
      { type: "problem", enabled: type === "exam", count: 2, marks: 3 },
    ],
    target: 20,
    duration: 45,
    difficulty: "متوازن",
    instructions: "",
    approach: "تلقائي",
    lessonIds: [lessonId],
  };
}
export const mixTotal = (config: Config) =>
  config.rows.reduce(
    (sum, row) => sum + (row.enabled ? row.count * row.marks : 0),
    0,
  );
export const questionTotal = (questions: Question[]) =>
  questions.reduce((sum, q) => sum + q.marks, 0);
export function reorder(questions: Question[], id: string, offset: number) {
  const index = questions.findIndex((q) => q.id === id);
  const next = index + offset;
  if (index < 0 || next < 0 || next >= questions.length) return questions;
  const result = [...questions];
  [result[index], result[next]] = [result[next], result[index]];
  return result;
}
export const deleteQuestion = (questions: Question[], id: string) =>
  questions.filter((q) => q.id !== id);
export function studentPayload(artifact: Artifact) {
  return {
    title: artifact.title,
    scope: artifact.scope,
    schoolName: artifact.schoolName,
    instructions: artifact.instructions,
    duration: artifact.duration,
    questions: artifact.questions.map(
      ({ id, type, prompt, expression, options, marks }) => ({
        id,
        type,
        prompt,
        expression,
        options,
        marks,
      }),
    ),
  };
}
export function lessonExample(lesson: string, index: number, science: boolean) {
  if (science) {
    const energy = /الطاقة/.test(lesson);
    return energy
      ? {
          prompt: "اذكر تحول الطاقة في مصباح كهربائي.",
          answer: "تتحول الطاقة الكهربائية إلى طاقة ضوئية وحرارية.",
          options: [
            "ضوئية وحرارية",
            "كيميائية فقط",
            "صوتية فقط",
            "لا يحدث تحول",
          ],
        }
      : {
          prompt: "ما وظيفة الغشاء الخلوي؟",
          answer: "ينظم مرور المواد إلى الخلية ومنها.",
          options: [
            "تنظيم مرور المواد",
            "تخزين الضوء",
            "إنتاج التربة",
            "تكوين الهواء",
          ],
        };
  }
  let expression = "-3 + 7",
    answer = "4";
  if (/طرح/.test(lesson)) {
    expression = `${5 + index} - (-2)`;
    answer = String(7 + index);
  } else if (/ضرب/.test(lesson)) {
    expression = `(-${2 + index}) × 3`;
    answer = String(-(2 + index) * 3);
  } else if (/كسر|كسور/.test(lesson)) {
    expression = "3/4 + 1/4";
    answer = "1";
  } else if (/مقارنة|ترتيب|مطلقة/.test(lesson)) {
    expression = `-${3 + index}, ${2 + index}`;
    answer = String(2 + index);
    return {
      prompt: "اختر العدد الأكبر ثم فسر اختيارك.",
      expression,
      answer,
      options: [answer, String(-3 - index), "متساويان", "لا يمكن المقارنة"],
    };
  } else if (/معادلات|متغير/.test(lesson)) {
    expression = `x + 2 = ${7 + index}`;
    answer = `x = ${5 + index}`;
  } else if (/ترتيب العمليات/.test(lesson)) {
    expression = `(2 + ${3 + index}) × 4`;
    answer = String((5 + index) * 4);
  } else {
    expression = `-${3 + index} + ${7 + index * 2}`;
    answer = String(4 + index);
  }
  return {
    prompt: "أوجد الناتج مع توضيح خطوات الحل.",
    expression,
    answer,
    options: [answer, String(8 + index), "0", String(-5 - index)],
  };
}
type Sample = TextbookCitation & { word: string; lessonId: string };

export function generateArtifact(
  type: Task,
  scope: Scope,
  config: Config,
  schoolName: string,
  grounding?: { snapshot: GroundedSnapshot; samples: Sample[] },
): Artifact {
  let index = 0;
  const isLessonPlan = type === "lesson_plan";
  const questions = isLessonPlan ? [] : config.rows
    .filter((row) => row.enabled)
    .flatMap((row) =>
      Array.from({ length: row.count }, () => {
        const current = index++;
        if (grounding) {
          const { word, lessonId, page, printedPage } = grounding.samples[current % grounding.samples.length];
          const pageLabel = printedPage ?? page;
          const prompt = row.type === "true_false" ? `ورد مصطلح «${word}» في الصفحة ${pageLabel}.` :
            row.type === "mcq" ? `أي من الآتي مصطلح مأخوذ من الصفحة ${pageLabel}؟` :
              `اشرح «${word}» مستعينا بمحتوى الصفحة ${pageLabel}.`;
          return { id: crypto.randomUUID(), type: row.type, sourceLessonId: lessonId, prompt,
            options: row.type === "mcq" ? ["مصطلح ب", word, "مصطلح ج", "مصطلح د"] : [],
            answer: row.type === "true_false" ? "صحيح" : row.type === "mcq" ? word : `تفسير مدعوم بصفحة ${pageLabel}.`,
            marks: row.marks, rubric: "حدد المصطلح أو فسره بالاستناد إلى الصفحة المحددة.",
            sources: [{ page, printedPage }] };
        }
        const lesson = scope.lessonLabels[current % scope.lessonLabels.length];
        const content = lessonExample(
          lesson,
          current,
          scope.subjectId === "science",
        );
        const isTrue = current % 2 === 0;
        return {
          id: crypto.randomUUID(),
          type: row.type,
          ...content,
          prompt:
            row.type === "true_false"
              ? scope.subjectId === "science"
                ? /الطاقة/.test(lesson)
                  ? isTrue
                    ? "المصباح يحول الطاقة الكهربائية إلى ضوء وحرارة."
                    : "المصباح يعمل دون أي مصدر للطاقة."
                  : isTrue
                    ? "الغشاء الخلوي ينظم مرور المواد."
                    : "كل الخلايا تحتوي على جدار خلوي."
                : "حدد صحة العبارة الآتية:"
              : `${content.prompt} (${lesson})`,
          expression:
            row.type === "true_false"
              ? scope.subjectId === "science"
                ? undefined
                : `${current + 2} + 1 = ${isTrue ? current + 3 : current + 6}`
              : "expression" in content
                ? content.expression
                : undefined,
          options: row.type === "mcq" ? content.options : [],
          answer:
            row.type === "true_false"
              ? isTrue
                ? "صحيح"
                : "خطأ"
              : content.answer,
          marks: row.marks,
          rubric: "حل صحيح مع تفسير الخطوات أو ذكر الفكرة العلمية المطلوبة.",
        };
      }),
    );
  const introduction = Math.max(2, Math.round(config.duration / 9));
  const practice = Math.max(4, Math.round((config.duration * 2) / 9));
  const assessment = introduction;
  const minutes = [
    introduction,
    config.duration - introduction - practice - assessment,
    practice,
    assessment,
  ];
  const sections = [
    [
      "الأهداف التعليمية",
      `أن يشرح الطلبة مفهوم ${scope.lessonLabels[0]} ويطبقوه في مثال جديد.`,
    ],
    ["الوسائل والمواد", "السبورة، بطاقات تعليمية، دفاتر الطلبة وأوراق تدريب."],
    [
      "التمهيد",
      `اعرض موقفاً قصيراً مرتبطاً بموضوع ${scope.lessonLabels[0]}، واستمع إلى أفكار الطلبة.`,
      minutes[0],
    ],
    [
      "النشاط الرئيسي",
      `طريقة التدريس: ${config.approach}. يعرض المعلم مثالاً، ثم يعمل الطلبة في مجموعات لشرح الحل ومقارنة الاستراتيجيات.`,
      minutes[1],
    ],
    [
      "دور المعلم",
      "يطرح أسئلة متدرجة، يتابع عمل المجموعات، ويقدم تغذية راجعة على التفسير.",
    ],
    [
      "دور الطلبة",
      "يتعاون الطلبة على الحل، يشرحون أفكارهم، ويقارنون الإجابات.",
    ],
    [
      "التطبيق",
      "يحل كل طالب مثالاً مستقلاً ويقارن إجابته مع زميله.",
      minutes[2],
    ],
    [
      "التقويم التكويني",
      "بطاقة خروج: اشرح فكرة تعلمتها اليوم، وقدم مثالاً عليها.",
      minutes[3],
    ],
    [
      "الواجب",
      `اكتب مثالين من إنشائك حول ${scope.lessonLabels[0]} مع الحل والتفسير.`,
    ],
  ].map(([title, text, minutes], index) => {
    const sample = grounding && grounding.samples[index % grounding.samples.length];
    return {
    id: crypto.randomUUID(),
    title: String(title),
    text: sample ? `${text} ارجع إلى مصطلح «${sample.word}» في الصفحة ${sample.printedPage ?? sample.page}.` : String(text),
    sources: sample ? [{ page: sample.page, printedPage: sample.printedPage }] : undefined,
    minutes: typeof minutes === "number" ? minutes : undefined,
  }; });

  const now = new Date().toISOString();
  const sourceSnapshot = grounding ? undefined : snapshotSources(scope.lessonIds);
  return {
    id: crypto.randomUUID(),
    type,
    creationConfig: config,
    sourceSnapshot,
    curriculumSnapshot: grounding?.snapshot,
    generationMeta: {
      mode: "mock",
      generatedAt: now,
      sourceLessonIds: [...scope.lessonIds],
      sourceEditionIds: sourceSnapshot?.bookEditionIds ?? [scope.bookEdition],
    },
    scope,
    title: `${taskLabels[type]} — ${scope.lessonLabels[0]}`,
    createdAt: now,
    updatedAt: now,
    saved: false,
    schoolName,
    instructions:
      config.instructions || "اقرأ الأسئلة جيداً، واكتب خطوات الحل بوضوح.",
    questions: type === "lesson_plan" ? [] : questions,
    sections: type === "lesson_plan" ? sections : [],
    duration: config.duration,
    target: config.target,
    difficulty: config.difficulty,
    approach: config.approach,
  };
}
