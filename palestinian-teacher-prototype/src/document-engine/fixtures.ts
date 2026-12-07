import type { Question } from "../types.ts";
import { adaptArtifactToAssessmentDocument, type FlatWorksheetArtifact } from "./adapter.ts";
import type {
  AssessmentDocument,
  AssessmentQuestion,
  AssessmentTeacherProfile,
} from "./types.ts";

export const demoAssessmentProfile: AssessmentTeacherProfile = {
  schoolName: "مدرسة النور الأساسية",
  directorateName: "مديرية التربية والتعليم / لواء المركزية",
  academicYear: "٢٠٢٦/٢٠٢٧",
  defaultClassSection: "أ",
  teacherName: "المعلّمة مريم",
};

const reviewedQuestions: Question[] = [
  {
    id: "ebe9f2e6-7338-4333-ac43-76bfd9ef313b", type: "mcq", sourceLessonId: "lesson-01-01",
    prompt: "ما المقصود بالمجهر المركب؟",
    options: ["مجهر يحتوي على عدستين للتكبير: عدسة عينية وعدسة شيئية.", "مجهر يحتوي على عدسة واحدة فقط.", "مجهر يُستخدم لفحص الماء الراكد دون عدسات.", "مجهر يعتمد على حزمة إلكترونات فقط."],
    answer: "مجهر يحتوي على عدستين للتكبير: عدسة عينية وعدسة شيئية.", marks: 1,
    rubric: "درجة واحدة لاختيار التعريف الصحيح للمجهر المركب.", requiresVisualContext: false,
    sources: [{ page: 10, printedPage: 6 }], sourceEvidence: ["lesson-01-01:concept:compound"], answerEvidence: ["lesson-01-01:concept:compound"],
  },
  {
    id: "6632f357-8b9c-4f61-8c80-3771061bb5fb", type: "mcq", sourceLessonId: "lesson-01-01",
    prompt: "أيّ الكائنات الآتية يذكر الدرس أنه من المفصليات الموجودة في المياه الراكدة؟",
    options: ["الدافنيا", "البراميسيوم", "اليوغلينا", "السبيروجيرا"], answer: "الدافنيا", marks: 1,
    rubric: "درجة واحدة لاختيار الدافنيا.", requiresVisualContext: false,
    sources: [{ page: 11, printedPage: 7 }], sourceEvidence: ["lesson-01-01:concept:pond_organisms"], answerEvidence: ["lesson-01-01:concept:pond_organisms"],
  },
  {
    id: "9bdaafe1-e0eb-4548-984d-13858aad0cfa", type: "mcq", sourceLessonId: "lesson-01-01",
    prompt: "ما وسيلة الحركة التي تميّز البراميسيوم وفق الدرس؟",
    options: ["الأهداب", "العدسة العينية", "حزمة الإلكترونات", "الغطاء الزجاجي"], answer: "الأهداب", marks: 1,
    rubric: "درجة واحدة لاختيار الأهداب.", requiresVisualContext: false,
    sources: [{ page: 11, printedPage: 7 }], sourceEvidence: ["lesson-01-01:fact:paramecium_cilia"], answerEvidence: ["lesson-01-01:fact:paramecium_cilia"],
  },
  {
    id: "b263377c-4a1d-42e5-81ba-76ee8bfb978e", type: "mcq", sourceLessonId: "lesson-01-01",
    prompt: "إلى أي مقدار يمكن أن تكبّر المجاهر الإلكترونية الصورة، وفق الدرس؟",
    options: ["أكثر من مليون مرة", "٢٥٠ مرة", "٤٠ مرة", "١٥ مرة"], answer: "أكثر من مليون مرة", marks: 1,
    rubric: "درجة واحدة لاختيار المقدار الصحيح.", requiresVisualContext: false,
    sources: [{ page: 13, printedPage: 9 }], sourceEvidence: ["lesson-01-01:fact:electron_power"], answerEvidence: ["lesson-01-01:fact:electron_power"],
  },
  {
    id: "3bee4109-9299-4c01-a6f7-4477047562c3", type: "true_false", sourceLessonId: "lesson-01-01",
    prompt: "وصل مقدار تكبير المجهر الذي طوّره ليفينهوك إلى ٢٥٠ مرة.", options: [], answer: "صحيح", marks: 1,
    rubric: "درجة واحدة للإجابة الصحيحة.", requiresVisualContext: false,
    sources: [{ page: 8, printedPage: 4 }], sourceEvidence: ["lesson-01-01:fact:leeuwenhoek_magnification"], answerEvidence: ["lesson-01-01:fact:leeuwenhoek_magnification"],
  },
  {
    id: "2e36a998-dfdb-4af7-a96c-fb380851aa9f", type: "true_false", sourceLessonId: "lesson-01-01",
    prompt: "تعتمد المجاهر الإلكترونية على عدسة عينية وعدسة شيئية للتكبير.", options: [], answer: "خطأ", marks: 1,
    rubric: "درجة واحدة للإجابة الصحيحة؛ تعتمد المجاهر الإلكترونية على مرور حزمة إلكترونات عبر العينة.", requiresVisualContext: false,
    sources: [{ page: 13, printedPage: 9 }], sourceEvidence: ["lesson-01-01:concept:electron"], answerEvidence: ["lesson-01-01:concept:electron"],
  },
  {
    id: "1722e8b5-9ff2-4963-8978-34fd762f82a5", type: "true_false", sourceLessonId: "lesson-01-01",
    prompt: "يقترح مشروع المخترع الصغير تصميم نموذج لمجهر مركب والاستعانة بمصادر المعلومات.", options: [], answer: "صحيح", marks: 1,
    rubric: "درجة واحدة للإجابة الصحيحة.", requiresVisualContext: false,
    sources: [{ page: 14, printedPage: 10 }], sourceEvidence: ["lesson-01-01:concept:model"], answerEvidence: ["lesson-01-01:concept:model"],
  },
  {
    id: "db9f2e99-481b-499e-b32f-09507ee2b7f7", type: "short", sourceLessonId: "lesson-01-01",
    prompt: "اذكر إسهام كلٍّ من ليفينهوك وروبرت هوك في المشاهدة المجهرية.", options: [],
    answer: "فحص ليفينهوك ماء بركة بمجهر طوّره ووصف كائنات دقيقة متنوعة. وشاهد هوك خلايا الفلين بمجهر صنعه من عدستين محدبتين ووصفها بأنها تشبه الصناديق المرتبة.", marks: 2,
    rubric: "درجة لكل إسهام: إسهام ليفينهوك في فحص ماء البركة ووصف الكائنات الدقيقة، وإسهام هوك في مشاهدة خلايا الفلين ووصفها.", requiresVisualContext: false,
    sources: [{ page: 8, printedPage: 4 }, { page: 9, printedPage: 5 }],
    sourceEvidence: ["lesson-01-01:concept:leeuwenhoek", "lesson-01-01:concept:hooke_cells"],
    answerEvidence: ["lesson-01-01:concept:leeuwenhoek", "lesson-01-01:concept:hooke_cells"],
  },
  {
    id: "e0a4a0f6-0968-46fb-b8f5-c7ee81177b5d", type: "short", sourceLessonId: "lesson-01-01",
    prompt: "اذكر ما يضاف إلى إحدى شريحتي الماء الراكد، والعدسة التي يبدأ بها فحص الشريحتين.", options: [],
    answer: "يُضاف الميثيل سليلوز إلى إحدى الشريحتين، ويبدأ الفحص بالعدسة الشيئية الصغرى.", marks: 2,
    rubric: "درجة لذكر إضافة الميثيل سليلوز إلى إحدى الشريحتين، ودرجة لذكر البدء بالعدسة الشيئية الصغرى.", requiresVisualContext: false,
    sources: [{ page: 10, printedPage: 6 }, { page: 11, printedPage: 7 }],
    sourceEvidence: ["lesson-01-01:concept:pond_sample"], answerEvidence: ["lesson-01-01:concept:pond_sample"],
  },
  {
    id: "e3ed04e1-4f5a-42ef-8028-8d7311725f2a", type: "short", sourceLessonId: "lesson-01-01",
    prompt: "قارن بين خلايا بشرة الصبار التي فُحصت وخلايا الفلين التي شاهدها هوك من حيث كونها حية ووجود الأنوية.", options: [],
    answer: "خلايا بشرة الصبار حية وتحتوي على أنوية، بخلاف خلايا الفلين التي درسها هوك.", marks: 2,
    rubric: "درجة لذكر أن خلايا بشرة الصبار حية، ودرجة لذكر أنها تحتوي على أنوية وتمييزها عن خلايا الفلين التي درسها هوك.", requiresVisualContext: false,
    sources: [{ page: 9, printedPage: 5 }, { page: 12, printedPage: 8 }],
    sourceEvidence: ["lesson-01-01:concept:plant_cells", "lesson-01-01:concept:hooke_cells"],
    answerEvidence: ["lesson-01-01:concept:plant_cells", "lesson-01-01:concept:hooke_cells"],
  },
];

export const reviewedWorksheetArtifact: FlatWorksheetArtifact = {
  id: "ee3c31b5-f67b-482b-92a5-46b230529deb",
  type: "worksheet",
  title: "ورقة عمل: المجاهر — الصف الثامن",
  instructions: "أجب عن الأسئلة الآتية بالاعتماد على درس المجاهر. في الأسئلة القصيرة، اكتب إجابات واضحة ومحددة.",
  duration: 45,
  target: 13,
  questions: reviewedQuestions,
  scope: {
    gradeId: "grade-08", subjectId: "science", semesterId: "1", unitIds: ["unit-01"],
    lessonIds: ["lesson-01-01"], gradeLabel: "الصف الثامن", subjectLabel: "العلوم والحياة",
    semesterLabel: "الفصل الأول", unitLabels: ["الخلية والحياة"], lessonLabels: ["المجاهر"],
    bookEdition: "ps-edition-af90ad4f440bab1d9789",
    sourceLabel: "الكتاب المدرسي · 8، 9، 10، 11، 12، 13، 14",
  },
};

function buildWorksheetFixture(): AssessmentDocument {
  const document = adaptArtifactToAssessmentDocument(reviewedWorksheetArtifact, { template: "worksheet", profile: demoAssessmentProfile });
  document.header.objectives = ["تمييز أنواع المجاهر.", "ربط ما تُرى بالأدوات المستخدمة في المشاهدة."];
  return document;
}

function buildMonthlyExamFixture(): AssessmentDocument {
  const document = adaptArtifactToAssessmentDocument(reviewedWorksheetArtifact, { template: "monthly_exam", profile: demoAssessmentProfile });
  return document;
}

function question(partial: Partial<AssessmentQuestion> & Pick<AssessmentQuestion, "id" | "kind" | "prompt" | "marks">): AssessmentQuestion {
  return { options: [], sourceReferenceIds: ["ref-lesson"], ...partial };
}

function buildFormalExamFixture(): AssessmentDocument {
  const sections: AssessmentDocument["sections"] = [
    {
      id: "formal-q1", title: "السؤال الأول: اختر رمز الإجابة الصحيحة.", marks: 3,
      questions: [
        question({ id: "formal-mcq", kind: "mcq", label: "أ)", prompt: "أي أداة تستخدم عدستين للتكبير؟", marks: 2,
          options: ["المجهر المركب", "العدسة المكبّرة", "المجهر الإلكتروني", "الشريحة الزجاجية"], answer: "المجهر المركب",
          rubric: "علامتان لاختيار المجهر المركب." }),
        question({ id: "formal-tf", kind: "true_false", label: "ب)", prompt: "تعتمد المجاهر الإلكترونية على حزمة إلكترونات.", marks: 1,
          answer: "صحيح", rubric: "علامة واحدة للإجابة الصحيحة." }),
      ],
    },
    {
      id: "formal-q2", title: "السؤال الثاني: أجب عما يأتي.", marks: 7,
      sections: [
        {
          id: "formal-q2-nested", title: "أكمل العبارات ثم أجب.", marks: 4,
          questions: [question({
            id: "formal-parts", kind: "short_answer", label: "أ)", prompt: "أكمل في ضوء درس المجاهر.", marks: 4,
            parts: [{
              id: "formal-part-a", label: "١", marks: 4,
              items: [
                { id: "formal-item-1", label: "أ", kind: "fill_blank", prompt: "يتكوّن المجهر المركب من عدسة عينية و................", marks: 2, answer: "عدسة شيئية" },
                { id: "formal-item-2", label: "ب", kind: "short_answer", prompt: "اذكر وظيفة العدسة الشيئية.", marks: 2, answer: "تكبير صورة العينة أولًا." },
              ],
            }],
          })],
        },
        {
          id: "formal-q2-explain", title: "علل:", marks: 3,
          questions: [question({ id: "formal-explain", kind: "explanation", label: "أ)",
            prompt: "علل: لا تُستخدم العدسة العينية وحدها في المجهر المركب.", marks: 3,
            answer: "لأن العدسة الشيئية تكبّر العينة أولًا ثم تكبّر العدسة العينية الصورة الناتجة.",
            rubric: "علامة لتكبير العدسة الشيئية، وعلامتان لتكبير العدسة العينية للصورة الناتجة." })],
        },
      ],
    },
    {
      id: "formal-q3", title: "السؤال الثالث: قارن وأكمل.", marks: 10,
      questions: [
        question({ id: "formal-compare", kind: "comparison", label: "أ)", prompt: "قارن بين المجهرين الضوئي والإلكتروني.", marks: 3,
          table: { headers: ["وجه المقارنة", "المجهر الضوئي", "المجهر الإلكتروني"],
            rows: [["وسيلة التكبير", "عدسات زجاجية", "حزمة إلكترونات"], ["مقدار التكبير", "محدود", "أكثر من مليون مرة"]] },
          answer: "المجهر الضوئي يستخدم عدسات، والمجهر الإلكتروني يستخدم حزمة إلكترونات.",
          rubric: "علامة لوسيلة التكبير، وعلامتان لمقدار التكبير." }),
        question({ id: "formal-matching", kind: "matching", label: "ب)", prompt: "صل كل كائن بالوسيلة التي تميّزه.", marks: 3,
          pairs: [{ right: "البراميسيوم", left: "الأهداب" }, { right: "الدافنيا", left: "من المفصليات" }, { right: "خلايا الفلين", left: "شاهدها هوك" }],
          answer: "البراميسيوم: الأهداب؛ الدافنيا: من المفصليات؛ خلايا الفلين: شاهدها هوك.",
          rubric: "علامة لكل وصل صحيح." }),
        question({ id: "formal-calc", kind: "calculation", label: "ج)", prompt: "إذا كان تكبير العدسة الشيئية ٤٠ مرة والعدسة العينية ١٠ مرات، فاحسب التكبير الكلي.", marks: 2,
          answer: "التكبير الكلي = ٤٠ × ١٠ = ٤٠٠ مرة.", rubric: "علامة لضرب ٤٠ في ١٠، وعلامة للناتج." }),
        question({ id: "formal-image", kind: "image", label: "د)", prompt: "سمّ العينة الظاهرة في الرسم.", marks: 1,
          image: { caption: "شريحة ماء راكد تحت المجهر" }, answer: "عينة ماء راكد.", rubric: "علامة للتسمية الصحيحة." }),
        question({ id: "formal-table", kind: "table", label: "ه)", prompt: "أكمل الجدول بما درسته من الدرس.", marks: 1,
          table: { headers: ["المخترع", "الملاحظة"], rows: [["ليفينهوك", "كائنات دقيقة في ماء البركة"]] },
          answer: "ليفينهوك: كائنات دقيقة في ماء البركة.", rubric: "علامة للإكمال الصحيح." }),
      ],
    },
  ];
  return {
    id: "assessment-formal-fixture",
    template: "formal_exam",
    metadata: { title: "امتحان رسمي: المجاهر", totalMarks: 20, sourceLessonIds: ["lesson-01-01"] },
    header: {
      kind: "exam", examTypeLabel: "امتحان رسمي", subject: "العلوم والحياة", grade: "الصف الثامن",
      section: "أ", unit: "الخلية والحياة", lesson: "المجاهر", semester: "الفصل الأول",
      academicYear: "٢٠٢٦/٢٠٢٧", day: "الأحد", date: "٢٩/١١/٢٠٢٦", duration: "٩٠ دقيقة",
    },
    instructions: ["أجب عن الأسئلة الآتية بخط واضح.", "اكتب إجابتك في المساحة المخصصة لكل سؤال."],
    sections,
    sourceReferences: [{ id: "ref-lesson", label: "الكتاب المدرسي", pageLabel: "ص ٤–١٠", evidenceIds: ["lesson-01-01:concept:compound"] }],
  };
}

export const assessmentFixtures: Record<"worksheet" | "monthly_exam" | "formal_exam", AssessmentDocument> = {
  worksheet: buildWorksheetFixture(),
  monthly_exam: buildMonthlyExamFixture(),
  formal_exam: buildFormalExamFixture(),
};
