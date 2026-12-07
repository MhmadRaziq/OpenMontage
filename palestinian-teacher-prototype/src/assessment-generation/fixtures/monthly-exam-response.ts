import type {
  GeneratedAssessmentResponse,
  GeneratedItem,
  GeneratedPart,
  GeneratedQuestion,
  GeneratedRubric,
  GeneratedSection,
} from "../validators/qualityTypes.ts";

/**
 * Offline, cached-grounding-only response for the Grade 8 Science monthly
 * exam pilot. It is a hand-authored fixture for the v1 dry run: no provider
 * response, no new textbook facts and no persistence are involved.
 */
const rubricPoints = (marks: number, prefix: string): GeneratedRubric =>
  Array.from({ length: marks }, (_, index) => ({
    point: `نقطة التصحيح ${prefix}.${index + 1} مستندة إلى المادة المصدرية`,
    marks: 1,
  }));

function item(input: Omit<GeneratedItem, "rubric"> & { rubricPrefix: string }): GeneratedItem {
  const { rubricPrefix, ...rest } = input;
  return {
    comparisonSubjects: null,
    comparisonDimensions: null,
    ...rest,
    kind: rest.kind ?? input.questionType,
    rubric: rubricPoints(input.marks, rubricPrefix),
  };
}

function part(input: {
  id: string;
  marks: number;
  items: GeneratedItem[];
  evidenceRefs: string[];
  questionType?: string;
  cognitiveLevel?: GeneratedItem["cognitiveLevel"];
}): GeneratedPart {
  return {
    id: input.id,
    prompt: null,
    marks: input.marks,
    expectedAnswer: null,
    rubric: null,
    visualRef: null,
    evidenceRefs: input.evidenceRefs,
    items: input.items,
  };
}

function question(input: {
  id: string;
  marks: number;
  parts: GeneratedPart[];
  prompt: string;
  questionType: string;
  visualRef?: string | null;
}): GeneratedQuestion {
  return {
    id: input.id,
    kind: input.questionType,
    prompt: input.prompt,
    problemStatement: null,
    marks: input.marks,
    options: null,
    expectedAnswer: "تُعرض الإجابة المتوقعة لكل جزء في نسخة المعلم.",
    rubric: rubricPoints(input.marks, input.id),
    evidenceRefs: input.parts[0]?.evidenceRefs ?? ["lesson-01-01:lesson"],
    cognitiveLevel: input.parts[0]?.cognitiveLevel ?? "understanding",
    difficulty: "balanced",
    questionType: input.questionType,
    visualRef: input.visualRef ?? null,
    comparisonSubjects: null,
    comparisonDimensions: null,
    parts: input.parts,
    items: [],
  };
}

function section(input: {
  id: string;
  title: string;
  purpose: string;
  marks: number;
  questions: GeneratedQuestion[];
}): GeneratedSection {
  return {
    id: input.id,
    title: input.title,
    purpose: input.purpose,
    marks: input.marks,
    evidenceRefs: ["lesson-01-01:lesson"],
    questions: input.questions,
  };
}

const knowledgeQuestion = question({
  id: "monthly-q1",
  marks: 6,
  prompt: "أجب عن أجزاء السؤال الأول في ضوء درس المجاهر.",
  questionType: "short_answer",
  parts: [
    part({
      id: "monthly-q1-p1",
      marks: 2,
      questionType: "mcq",
      cognitiveLevel: "knowledge",
      evidenceRefs: ["lesson-01-01:concept:compound", "lesson-01-01:definition:1"],
      items: [item({
        id: "monthly-q1-i1",
        prompt: "أي وصف ينطبق على المجهر المركب؟",
        marks: 2,
        options: ["مجهر يحتوي على عدستين للتكبير", "مجهر يستخدم حزمة إلكترونات", "مجهر يُستخدم لفحص العينات بالعين المجردة"],
        expectedAnswer: "مجهر يحتوي على عدستين للتكبير",
        cognitiveLevel: "knowledge",
        difficulty: "easy",
        questionType: "mcq",
        visualRef: null,
        evidenceRefs: ["lesson-01-01:concept:compound", "lesson-01-01:definition:1"],
        rubricPrefix: "q1-i1",
      })],
    }),
    part({
      id: "monthly-q1-p2",
      marks: 1,
      questionType: "short_answer",
      cognitiveLevel: "knowledge",
      evidenceRefs: ["lesson-01-01:concept:hooke_cells", "lesson-01-01:fact:hooke_1665"],
      items: [item({
        id: "monthly-q1-i2",
        prompt: "بماذا وصف هوك خلايا الفلين التي شاهدها؟",
        marks: 1,
        options: null,
        expectedAnswer: "وصفها بأنها تشبه الصناديق المرتبة.",
        cognitiveLevel: "knowledge",
        difficulty: "easy",
        questionType: "short_answer",
        visualRef: null,
        evidenceRefs: ["lesson-01-01:concept:hooke_cells", "lesson-01-01:fact:hooke_1665"],
        rubricPrefix: "q1-i2",
      })],
    }),
    part({
      id: "monthly-q1-p3",
      marks: 3,
      questionType: "true_false",
      cognitiveLevel: "understanding",
      evidenceRefs: ["lesson-01-01:fact:electron_power", "lesson-01-01:concept:electron"],
      items: [item({
        id: "monthly-q1-i3",
        prompt: "تُركّز المجاهر الإلكترونية على دراسة تفاصيل الخلية وعضياتها.",
        marks: 3,
        options: null,
        expectedAnswer: "صحيح",
        cognitiveLevel: "understanding",
        difficulty: "balanced",
        questionType: "true_false",
        visualRef: null,
        evidenceRefs: ["lesson-01-01:fact:electron_power", "lesson-01-01:concept:electron"],
        rubricPrefix: "q1-i3",
      })],
    }),
  ],
});

const applicationQuestion = question({
  id: "monthly-q2",
  marks: 8,
  prompt: "استخدم المعطيات المصدرية لتنفيذ مهام التطبيق الآتية.",
  questionType: "image",
  visualRef: "lesson-01-01:figure:2",
  parts: [
    part({
      id: "monthly-q2-p1",
      marks: 4,
      questionType: "calculation",
      cognitiveLevel: "application",
      evidenceRefs: ["lesson-01-01:notation:3", "lesson-01-01:concept:compound", "lesson-01-01:objective:2"],
      items: [item({
        id: "monthly-q2-i1",
        prompt: "إذا كانت العدسة الشيئية ٤٠× والعدسة العينية ١٥×، فاحسب مقدار التكبير الكلي.",
        marks: 4,
        options: null,
        expectedAnswer: "٤٠ × ١٥ = ٦٠٠ مرة.",
        cognitiveLevel: "application",
        difficulty: "balanced",
        questionType: "calculation",
        visualRef: null,
        evidenceRefs: ["lesson-01-01:notation:3", "lesson-01-01:concept:compound", "lesson-01-01:objective:2"],
        rubricPrefix: "q2-i1",
      })],
    }),
    part({
      id: "monthly-q2-p2",
      marks: 3,
      questionType: "diagram_interpretation",
      cognitiveLevel: "understanding",
      evidenceRefs: ["lesson-01-01:figure:2", "lesson-01-01:relationship:3", "lesson-01-01:concept:pond_sample"],
      items: [item({
        id: "monthly-q2-i2",
        prompt: "استخدم الرسم المصدرى لبيان طريقة وضع الغطاء الزجاجي وما ينبغي تجنّبه.",
        marks: 3,
        options: null,
        expectedAnswer: "يُنزل الغطاء الزجاجي ببطء فوق قطرة الماء مع تجنّب فقاعات الهواء.",
        cognitiveLevel: "understanding",
        difficulty: "balanced",
        questionType: "diagram_interpretation",
        visualRef: null,
        evidenceRefs: ["lesson-01-01:figure:2", "lesson-01-01:relationship:3", "lesson-01-01:concept:pond_sample"],
        rubricPrefix: "q2-i2",
      })],
    }),
    part({
      id: "monthly-q2-p3",
      marks: 1,
      questionType: "procedure",
      cognitiveLevel: "application",
      evidenceRefs: ["lesson-01-01:relationship:3", "lesson-01-01:objective:3"],
      items: [item({
        id: "monthly-q2-i3",
        prompt: "بم يُجفّف الماء بلطف بعد وضع الغطاء الزجاجي؟",
        marks: 1,
        options: null,
        expectedAnswer: "بورق النشاف.",
        cognitiveLevel: "application",
        difficulty: "easy",
        questionType: "procedure",
        visualRef: null,
        evidenceRefs: ["lesson-01-01:relationship:3", "lesson-01-01:objective:3"],
        rubricPrefix: "q2-i3",
      })],
    }),
  ],
});

const reasoningQuestion = question({
  id: "monthly-q3",
  marks: 6,
  prompt: "علّل واربط بين المعلومات المصدرية في ضوء ما درسته.",
  questionType: "explanation",
  parts: [
    part({
      id: "monthly-q3-p1",
      marks: 3,
      questionType: "explanation",
      cognitiveLevel: "analysis",
      evidenceRefs: ["lesson-01-01:fact:hooke_1665", "lesson-01-01:concept:hooke_cells", "lesson-01-01:objective:1"],
      items: [item({
        id: "monthly-q3-i1",
        prompt: "علّل: سمّى هوك ما رآه خلايا.",
        marks: 3,
        options: null,
        expectedAnswer: "لأن ما رآه كان يشبه خلايا النحل، فأطلق عليه اسم خلايا.",
        cognitiveLevel: "analysis",
        difficulty: "balanced",
        questionType: "explanation",
        visualRef: null,
        evidenceRefs: ["lesson-01-01:fact:hooke_1665", "lesson-01-01:concept:hooke_cells", "lesson-01-01:objective:1"],
        rubricPrefix: "q3-i1",
      })],
    }),
    part({
      id: "monthly-q3-p2",
      marks: 3,
      questionType: "comparison",
      cognitiveLevel: "analysis",
      evidenceRefs: ["lesson-01-01:relationship:2", "lesson-01-01:concept:plant_cells", "lesson-01-01:concept:hooke_cells", "lesson-01-01:objective:5"],
      items: [item({
        id: "monthly-q3-i2",
        prompt: "قارن بين خلايا بشرة الصبار وخلايا الفلين التي شاهدها هوك من حيث الحياة والنوى.",
        marks: 3,
        options: null,
        expectedAnswer: "خلايا بشرة الصبار حية وتحتوي أنوية، بينما خلايا الفلين التي شاهدها هوك ميتة.",
        cognitiveLevel: "analysis",
        difficulty: "challenging",
        questionType: "comparison",
        visualRef: null,
        comparisonSubjects: ["خلايا بشرة الصبار", "خلايا الفلين التي شاهدها هوك"],
        comparisonDimensions: ["الحياة", "وجود النوى"],
        evidenceRefs: ["lesson-01-01:relationship:2", "lesson-01-01:concept:plant_cells", "lesson-01-01:concept:hooke_cells", "lesson-01-01:objective:5"],
        rubricPrefix: "q3-i2",
      })],
    }),
  ],
});

export const grade8ScienceMonthlyExamResponse: GeneratedAssessmentResponse = {
  metadata: {
    title: "اختبار شهري: المجاهر",
    documentType: "monthly_exam",
    totalMarks: 20,
    durationMinutes: 35,
    sourceLessonIds: ["lesson-01-01"],
  },
  sections: [
    section({
      id: "monthly-knowledge",
      title: "السؤال الأول: المعرفة والفهم",
      purpose: "قياس المفاهيم الأساسية والفهم المباشر من المادة المصدرية.",
      marks: 6,
      questions: [knowledgeQuestion],
    }),
    section({
      id: "monthly-application",
      title: "السؤال الثاني: التطبيق",
      purpose: "توظيف المعلومات في حساب ومهمة مستندة إلى الرسم المصدرى.",
      marks: 8,
      questions: [applicationQuestion],
    }),
    section({
      id: "monthly-reasoning",
      title: "السؤال الثالث: التحليل والتفكير",
      purpose: "ربط المعلومات وتفسيرها بمقارنة مستندة إلى المصدر.",
      marks: 6,
      questions: [reasoningQuestion],
    }),
  ],
};
