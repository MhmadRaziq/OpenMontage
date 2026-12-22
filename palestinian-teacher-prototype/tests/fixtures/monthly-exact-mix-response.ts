/**
 * A provider response that matches the compiled exact-mix contract for the
 * Grade 8 Science monthly pilot: the teacher's default selection (mcq 5×1,
 * true_false 5×1, short 2×2, problem 2×3, 20 marks, 35 minutes) becomes one
 * section per selected family, with the teacher's marks as the only authority.
 *
 * Every evidence reference exists in the frozen `lesson-01-01` GroundingPack,
 * so this fixture exercises the response gates and the Quality Engine exactly
 * like a live provider answer would.
 */
const refs = [
  "lesson-01-01:concept:compound", "lesson-01-01:definition:1", "lesson-01-01:relationship:1",
  "lesson-01-01:notation:3", "lesson-01-01:concept:hooke_cells", "lesson-01-01:fact:hooke_1665",
  "lesson-01-01:concept:pond_sample", "lesson-01-01:concept:pond_organisms", "lesson-01-01:fact:paramecium_cilia",
  "lesson-01-01:concept:plant_cells", "lesson-01-01:relationship:2", "lesson-01-01:concept:dissecting",
  "lesson-01-01:concept:electron", "lesson-01-01:fact:electron_power", "lesson-01-01:concept:leeuwenhoek",
  "lesson-01-01:fact:leeuwenhoek_magnification", "lesson-01-01:concept:model",
];
const levels = ["knowledge", "understanding", "application", "analysis"] as const;
const difficulties = ["easy", "balanced", "challenging"] as const;
const mcqOptions = ["العدسة الشيئية", "العدسة العينية", "العدسة البسيطة", "العدسة المستوية"];

type FixtureQuestion = {
  id: string;
  kind: string;
  questionType: string;
  prompt: string;
  problemStatement: null;
  marks: number;
  options: string[] | null;
  expectedAnswer: string;
  rubric: { point: string; marks: number }[];
  evidenceRefs: string[];
  cognitiveLevel: string;
  difficulty: string;
  visualRef: null;
  comparisonSubjects: null;
  comparisonDimensions: null;
  parts: [];
  items: [];
};

export function monthlyExactMixResponse() {
  let cursor = 0;
  const question = (over: Partial<FixtureQuestion> & { prompt: string; marks: number }): FixtureQuestion => {
    const evidenceRefs = over.evidenceRefs ?? [refs[cursor % refs.length]!];
    const cognitiveLevel = over.cognitiveLevel ?? levels[cursor % levels.length]!;
    const difficulty = over.difficulty ?? difficulties[cursor % difficulties.length]!;
    cursor += 1;
    return {
      id: `monthly-mix-q${cursor}`,
      kind: "short_answer",
      questionType: "short_answer",
      problemStatement: null,
      options: null,
      expectedAnswer: "الإجابة المستندة إلى المادة المصدرية.",
      rubric: [{ point: "نقطة تصحيح مستندة إلى المادة المصدرية.", marks: over.marks }],
      visualRef: null,
      comparisonSubjects: null,
      comparisonDimensions: null,
      parts: [],
      items: [],
      ...over,
      evidenceRefs,
      cognitiveLevel,
      difficulty,
    };
  };
  const section = (index: number, title: string, marks: number, questions: FixtureQuestion[]) => ({
    id: `exam-section-${index + 1}`,
    title,
    purpose: "أسئلة مستندة إلى المادة المصدرية.",
    marks,
    evidenceRefs: ["lesson-01-01:lesson"],
    questions,
  });
  const trueFalse = (prompt: string, expectedAnswer: string) => question({
    kind: "true_false", questionType: "true_false", prompt, marks: 1, expectedAnswer,
    rubric: [{ point: "الحكم الصحيح على العبارة المصدرية.", marks: 1 }],
  });
  const mcq = (prompt: string, expectedAnswer: string, point: string) => question({
    kind: "mcq", questionType: "mcq", prompt, marks: 1, options: mcqOptions, expectedAnswer,
    rubric: [{ point, marks: 1 }],
  });
  return {
    metadata: {
      title: "اختبار شهري: المجاهر",
      documentType: "monthly_exam",
      totalMarks: 20,
      durationMinutes: 35,
      sourceLessonIds: ["lesson-01-01"],
    },
    sections: [
      section(0, "اختر الإجابة الصحيحة", 5, [
        mcq("ما وظيفة العدسة الشيئية في المجهر المركب؟", "العدسة الشيئية", "ذكر وظيفة العدسة الشيئية."),
        mcq("أين توضع العدسة العينية في أنبوب المجهر المركب؟", "العدسة الشيئية", "ذكر موقع العدسة في الأنبوب."),
        mcq("كيف يميز الدرس بين العدسة العينية والعدسة الشيئية؟", "العدسة العينية", "بيان الفرق بين العدستين."),
        mcq("أي العدستين يبدأ بها الفحص عند استخدام المجهر المركب؟", "العدسة الشيئية", "ذكر ترتيب بدء الفحص."),
        mcq("من أي عدستين يتكوّن المجهر المركب حسب تعريف الدرس؟", "العدسة العينية", "اسم العدستين المكوّنتين."),
      ]),
      section(1, "ضع علامة (✓) أو (✗)", 5, [
        trueFalse("يعتمد المجهر الإلكتروني على مرور حزمة إلكترونات عبر العينة.", "صحيح"),
        trueFalse("شاهد روبرت هوك خلايا الفلين عام ١٦٦٥م.", "صحيح"),
        trueFalse("يُستخدم المجهر التشريحي لفحص المسطرة الشفافة.", "صحيح"),
        trueFalse("تُكبر المجاهر الإلكترونية الصورة أكثر من مليون مرة.", "صحيح"),
        trueFalse("وصل مقدار تكبير مجهر ليفينهوك إلى ألف مرة.", "خطأ"),
      ]),
      section(2, "أجب عن الأسئلة الآتية", 4, [
        question({
          prompt: "علل: لماذا يُحسب مقدار التكبير الكلي بضرب مقدارَي تكبير العدستين؟",
          marks: 2,
          expectedAnswer: "لأن التكبير الكلي حصيلة ضرب مقدارَي تكبير العدسة العينية والعدسة الشيئية.",
          rubric: [{ point: "ذكر عملية الضرب.", marks: 1 }, { point: "اسم العدستين.", marks: 1 }],
        }),
        question({
          prompt: "اذكر ثلاثة كائنات دقيقة تذكرها المادة المصدرية في الماء الراكد.",
          marks: 2,
          expectedAnswer: "البراميسيوم واليوغلينا والكلاميدوموناس.",
          rubric: [{ point: "ذكر كائنين من المصدر.", marks: 1 }, { point: "ذكر الكائن الثالث.", marks: 1 }],
        }),
      ]),
      section(3, "حل المسائل والتطبيقات", 6, [
        question({
          kind: "calculation", questionType: "calculation",
          prompt: "احسب مقدار التكبير الكلي عندما كانت العدسة العينية ١٥× والعدسة الشيئية ٤٠×.",
          marks: 3, expectedAnswer: "٦٠٠ مرة.",
          rubric: [{ point: "كتابة عملية الضرب.", marks: 1 }, { point: "الناتج الصحيح.", marks: 2 }],
        }),
        question({
          kind: "calculation", questionType: "calculation",
          prompt: "بيّن الخطوة الحسابية واستنتج التكبير الكلي لعدسة عينية ١٠× وعدسة شيئية ٤٠×.",
          marks: 3, expectedAnswer: "يُضرب مقدارَا التكبير: ١٠ × ٤٠ = ٤٠٠ مرة.",
          rubric: [{ point: "بيان الخطوة الحسابية.", marks: 1 }, { point: "الناتج الصحيح.", marks: 2 }],
        }),
      ]),
    ],
  };
}