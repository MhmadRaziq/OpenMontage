/**
 * Subject archetypes — canonical mapping from curriculum subject IDs to
 * production subject archetypes.
 *
 * Every canonical subject ID from the curriculum catalog resolves to exactly
 * one archetype or fails explicitly. No generic fallback.
 *
 * Archetypes group subjects that share pedagogical behavior, question-type
 * preferences, cognitive weights, and visual opportunities across document
 * types and grade bands.
 */
import type { SubjectId } from "../assessment-style/types";

export const subjectArchetypeVersion = "subject-archetype-v1" as const;

/** Canonical subject archetypes. */
export type SubjectArchetypeId =
  | "EARLY_PRIMARY"
  | "LANGUAGE_ARABIC"
  | "LANGUAGE_ENGLISH"
  | "MATHEMATICS"
  | "SCIENCE"
  | "HUMANITIES_SOCIAL"
  | "ISLAMIC_STUDIES"
  | "COMPUTER_TECHNOLOGY"
  | "VOCATIONAL_THEORY"
  | "VOCATIONAL_PRACTICAL"
  | "PROGRAMMING_PRACTICAL";

export const subjectArchetypeIds: readonly SubjectArchetypeId[] = [
  "EARLY_PRIMARY",
  "LANGUAGE_ARABIC",
  "LANGUAGE_ENGLISH",
  "MATHEMATICS",
  "SCIENCE",
  "HUMANITIES_SOCIAL",
  "ISLAMIC_STUDIES",
  "COMPUTER_TECHNOLOGY",
  "VOCATIONAL_THEORY",
  "VOCATIONAL_PRACTICAL",
  "PROGRAMMING_PRACTICAL",
] as const;

/** Cognitive weight distribution per archetype. */
export type CognitiveWeights = Readonly<Record<"knowledge" | "understanding" | "application" | "analysis", number>>;

/** Question-type preference per archetype. */
export type QuestionTypePreference = {
  readonly type: string;
  readonly labelAr: string;
  readonly weight: number;
};

/** Subject archetype definition. */
export interface SubjectArchetype {
  readonly id: SubjectArchetypeId;
  readonly version: string;
  readonly labelAr: string;
  readonly descriptionAr: string;
  readonly cognitiveWeights: CognitiveWeights;
  readonly questionTypePreferences: ReadonlyArray<QuestionTypePreference>;
  readonly discouragedPatterns: ReadonlyArray<string>;
  readonly visualOpportunities: ReadonlyArray<string>;
  readonly coverageTargets: ReadonlyArray<{
    readonly kind: "concept" | "learning_objective" | "evidence_item" | "cognitive_level";
    readonly labelAr: string;
    readonly minimumDistinct: number;
  }>;
  readonly answerSpaceHints: ReadonlyArray<{
    readonly questionType: string;
    readonly spaceAr: string;
    readonly lines: number;
  }>;
  readonly guidanceAr: ReadonlyArray<string>;
  /** Document types this archetype supports. */
  readonly supportedDocumentTypes: ReadonlyArray<"worksheet" | "exam" | "lesson_plan">;
  /** Assessment subtypes this archetype supports (for exams). */
  readonly supportedAssessmentTypes: ReadonlyArray<"daily_exam" | "monthly_exam" | "daily_exam_2" | "final_exam" | "midterm_exam">;
  /** Whether MCQ/true_false are allowed (Practical Training blocks them). */
  readonly allowsObjectiveQuestions: boolean;
  /** Whether programming/code tasks are expected. */
  readonly isProgrammingPractical: boolean;
  /** Whether this is a vocational practical subject. */
  readonly isVocationalPractical: boolean;
}

/** Maps every canonical SubjectId to exactly one SubjectArchetypeId. */
export const SUBJECT_TO_ARCHETYPE: ReadonlyMap<SubjectId, SubjectArchetypeId> = new Map([
  // Core academic subjects → their archetypes
  ["science", "SCIENCE"],
  ["mathematics", "MATHEMATICS"],
  ["arabic", "LANGUAGE_ARABIC"],
  ["english", "LANGUAGE_ENGLISH"],
  ["islamic", "ISLAMIC_STUDIES"],
  ["social_studies", "HUMANITIES_SOCIAL"],
  ["technology", "COMPUTER_TECHNOLOGY"],
  ["vocational", "VOCATIONAL_THEORY"],
  ["practical_training", "VOCATIONAL_PRACTICAL"],
  // Science sub-disciplines → SCIENCE
  ["biology", "SCIENCE"],
  ["physics", "SCIENCE"],
  ["chemistry", "SCIENCE"],
  ["general_science", "SCIENCE"],
  // Vocational theory subjects → VOCATIONAL_THEORY
  ["subject-ac224dd8b71338b33ddb", "VOCATIONAL_THEORY"],
  ["subject-d3230df5f7c49acbd323", "VOCATIONAL_THEORY"],
  ["subject-5a205e6d436becd462c8", "VOCATIONAL_THEORY"],
  ["subject-8622120952c7ab73e370", "VOCATIONAL_THEORY"],
  ["subject-715534be58a273da4492", "VOCATIONAL_THEORY"],
  // Islamic studies specializations → ISLAMIC_STUDIES
  ["subject-116f8b608fefaa19e65b", "ISLAMIC_STUDIES"],
  ["subject-2a06f2b4bbadd97ab915", "ISLAMIC_STUDIES"],
  ["subject-89e9bbdb02451753e9f4", "ISLAMIC_STUDIES"],
  ["subject-e47d1ee7e1a08300ce63", "ISLAMIC_STUDIES"],
  ["subject-6bf5da66b8ac5e54ac17", "ISLAMIC_STUDIES"],
  // Humanities/social studies specializations → HUMANITIES_SOCIAL
  ["subject-f0634f190bb7bd1850f3", "HUMANITIES_SOCIAL"],
  ["subject-1b1f75b72d02779f4f9c", "HUMANITIES_SOCIAL"],
  ["subject-5dd5f9e3508fafea6dfc", "HUMANITIES_SOCIAL"],
  // Arabic language specializations → LANGUAGE_ARABIC
  ["subject-d36fb72ce916b7ab6b27", "LANGUAGE_ARABIC"],
  ["subject-c1d3278f4d1df2ee8165", "LANGUAGE_ARABIC"],
  // Remaining catalog subjects resolved by title evidence → archetypes
  ["subject-aad37fef17ca931970cd", "EARLY_PRIMARY"],
  ["subject-d6da6ead696903188955", "EARLY_PRIMARY"],
  ["subject-2210aff562127cf1143b", "COMPUTER_TECHNOLOGY"],
  ["subject-2eef2203b6eac974f526", "ISLAMIC_STUDIES"],
  ["subject-768378d07994a863f544", "SCIENCE"],
  // Specialized subjects → their archetypes
  ["subject-specialization-mobile-applications", "PROGRAMMING_PRACTICAL"],
  ["subject-practical-training", "VOCATIONAL_PRACTICAL"],
  ["christian", "HUMANITIES_SOCIAL"],
] as const);

/**
 * Resolves a curriculum subject ID to its canonical subject archetype.
 * 
 * @throws Error if the subject ID has no canonical archetype mapping.
 */
export function resolveSubjectArchetype(subjectId: SubjectId): SubjectArchetypeId {
  const archetypeId = SUBJECT_TO_ARCHETYPE.get(subjectId);
  if (!archetypeId) {
    throw new Error(`No subject archetype mapping for subject: ${subjectId}`);
  }
  return archetypeId;
}

/**
 * Checks whether a subject ID has a canonical archetype mapping.
 */
export function hasSubjectArchetype(subjectId: SubjectId): boolean {
  return SUBJECT_TO_ARCHETYPE.has(subjectId);
}

/**
 * All subject archetype definitions.
 */
export const SUBJECT_ARCHETYPES: ReadonlyMap<SubjectArchetypeId, SubjectArchetype> = new Map([
  [
    "EARLY_PRIMARY",
    {
      id: "EARLY_PRIMARY",
      version: "early-primary-v1",
      labelAr: "المرحلة الابتدائية",
      descriptionAr: "الصفوف 1-4 - مواد أساس مبسطة",
      cognitiveWeights: { knowledge: 35, understanding: 35, application: 20, analysis: 10 },
      questionTypePreferences: [
        { type: "explanation", labelAr: "تفسير بسيط", weight: 1 },
        { type: "fact", labelAr: "معلومة", weight: 0.9 },
        { type: "procedure", labelAr: "خطوات بسيطة", weight: 0.8 },
      ],
      discouragedPatterns: ["أسئلة معقدة غير مناسبة للعمر", "حفظ دون فهم"],
      visualOpportunities: ["image", "diagram", "text"],
      coverageTargets: [
        { kind: "concept", labelAr: "مفاهيم أساسية", minimumDistinct: 2 },
        { kind: "learning_objective", labelAr: "أهداف التعلم", minimumDistinct: 1 },
        { kind: "evidence_item", labelAr: "عناصر الأدلة", minimumDistinct: 2 },
        { kind: "cognitive_level", labelAr: "مستويات معرفية", minimumDistinct: 2 },
      ],
      answerSpaceHints: [
        { questionType: "explanation", spaceAr: "سطور للإجابة", lines: 2 },
        { questionType: "procedure", spaceAr: "خطوات مبسطة", lines: 3 },
      ],
      guidanceAr: [
        "استخدم لغة بسيطة تناسب سن الطلبة",
        "اربط المفاهيم بالحياة اليومية",
        "تجنب المصطلحات المعقدة غير المفسرة",
      ],
      supportedDocumentTypes: ["worksheet", "lesson_plan"],
      supportedAssessmentTypes: [],
      allowsObjectiveQuestions: true,
      isProgrammingPractical: false,
      isVocationalPractical: false,
    },
  ],
  [
    "LANGUAGE_ARABIC",
    {
      id: "LANGUAGE_ARABIC",
      version: "language-arabic-v1",
      labelAr: "اللغة العربية",
      descriptionAr: "مادة اللغة العربية - جميع الصفوف",
      cognitiveWeights: { knowledge: 30, understanding: 30, application: 25, analysis: 15 },
      questionTypePreferences: [
        { type: "explanation", labelAr: "تفسير لغوي", weight: 1 },
        { type: "procedure", labelAr: "قاعدة نحوية", weight: 0.9 },
        { type: "fact", labelAr: "مصطلح لغوي", weight: 0.8 },
      ],
      discouragedPatterns: ["حفظ قواعد دون تطبيق", "أسئلة اختيار من متعدد للحفظ فقط"],
      visualOpportunities: ["text", "diagram"],
      coverageTargets: [
        { kind: "concept", labelAr: "قواعد نحوية", minimumDistinct: 3 },
        { kind: "learning_objective", labelAr: "مهارات لغوية", minimumDistinct: 2 },
      ],
      answerSpaceHints: [
        { questionType: "explanation", spaceAr: "سطور للإجابة", lines: 3 },
      ],
      guidanceAr: ["استشهد بالنص القرآني أو الشعري عند الإمكان"],
      supportedDocumentTypes: ["worksheet", "exam", "lesson_plan"],
      supportedAssessmentTypes: ["daily_exam", "monthly_exam", "daily_exam_2", "final_exam"],
      allowsObjectiveQuestions: true,
      isProgrammingPractical: false,
      isVocationalPractical: false,
    },
  ],
  [
    "LANGUAGE_ENGLISH",
    {
      id: "LANGUAGE_ENGLISH",
      version: "language-english-v1",
      labelAr: "اللغة الإنجليزية",
      descriptionAr: "مادة اللغة الإنجليزية - جميع الصفوف",
      cognitiveWeights: { knowledge: 30, understanding: 30, application: 25, analysis: 15 },
      questionTypePreferences: [
        { type: "explanation", labelAr: "تفسير", weight: 1 },
        { type: "procedure", labelAr: "قاعدة", weight: 0.9 },
        { type: "fact", labelAr: "مصطلح", weight: 0.8 },
      ],
      discouragedPatterns: ["حفظ قواعد دون تطبيق"],
      visualOpportunities: ["text", "diagram"],
      coverageTargets: [
        { kind: "concept", labelAr: "قواعد", minimumDistinct: 3 },
        { kind: "learning_objective", labelAr: "مهارات", minimumDistinct: 2 },
      ],
      answerSpaceHints: [
        { questionType: "explanation", spaceAr: "سطور للإجابة", lines: 3 },
      ],
      guidanceAr: [],
      supportedDocumentTypes: ["worksheet", "exam", "lesson_plan"],
      supportedAssessmentTypes: ["daily_exam", "monthly_exam", "daily_exam_2", "final_exam"],
      allowsObjectiveQuestions: true,
      isProgrammingPractical: false,
      isVocationalPractical: false,
    },
  ],
  [
    "MATHEMATICS",
    {
      id: "MATHEMATICS",
      version: "mathematics-v1",
      labelAr: "الرياضيات",
      descriptionAr: "مادة الرياضيات - جميع الصفوف",
      cognitiveWeights: { knowledge: 20, understanding: 30, application: 30, analysis: 20 },
      questionTypePreferences: [
        { type: "calculation", labelAr: "مسألة حسابية", weight: 1 },
        { type: "procedure", labelAr: "خطوات الحل", weight: 0.9 },
        { type: "problem", labelAr: "مسألة تطبيقية", weight: 0.9 },
        { type: "explanation", labelAr: "تفسير رياضي", weight: 0.8 },
        { type: "proof", labelAr: "برهان", weight: 0.7 },
      ],
      discouragedPatterns: ["حفظ صيغ دون فهم", "إجابات عددية دون خطوات"],
      visualOpportunities: ["diagram", "graph", "geometric_figure", "table"],
      coverageTargets: [
        { kind: "concept", labelAr: "مفاهيم رياضية", minimumDistinct: 3 },
        { kind: "learning_objective", labelAr: "مهارات حل المسائل", minimumDistinct: 2 },
        { kind: "evidence_item", labelAr: "خطوات الحل", minimumDistinct: 4 },
        { kind: "cognitive_level", labelAr: "مستويات تفكير", minimumDistinct: 3 },
      ],
      answerSpaceHints: [
        { questionType: "calculation", spaceAr: "مساحة للحل", lines: 5 },
        { questionType: "proof", spaceAr: "مساحة للبرهان", lines: 6 },
      ],
      guidanceAr: ["أظهر خطوات الحل بوضوح", "برر كل خطوة رياضياً"],
      supportedDocumentTypes: ["worksheet", "exam", "lesson_plan"],
      supportedAssessmentTypes: ["daily_exam", "monthly_exam", "daily_exam_2", "final_exam"],
      allowsObjectiveQuestions: true,
      isProgrammingPractical: false,
      isVocationalPractical: false,
    },
  ],
  [
    "SCIENCE",
    {
      id: "SCIENCE",
      version: "science-v1",
      labelAr: "العلوم",
      descriptionAr: "مادة العلوم - جميع الصفوف",
      cognitiveWeights: { knowledge: 25, understanding: 25, application: 25, analysis: 25 },
      questionTypePreferences: [
        { type: "concept", labelAr: "مفهوم علمي", weight: 1 },
        { type: "fact", labelAr: "حقيقة علمية", weight: 0.9 },
        { type: "explanation", labelAr: "تفسير علمي", weight: 0.9 },
        { type: "comparison", labelAr: "مقارنة علمية", weight: 0.8 },
        { type: "procedure", labelAr: "إجراء تجريبي", weight: 0.8 },
        { type: "calculation", labelAr: "حساب علمي", weight: 0.7 },
        { type: "classification", labelAr: "تصنيف علمي", weight: 0.7 },
      ],
      discouragedPatterns: ["حفظ تعريفات دون تطبيق", "أسئلة اختيار من متعدد تختبر الحفظ فقط"],
      visualOpportunities: ["diagram", "experiment", "model", "concept", "procedure", "calculation"],
      coverageTargets: [
        { kind: "concept", labelAr: "مفاهيم علمية أساسية", minimumDistinct: 3 },
        { kind: "learning_objective", labelAr: "أهداف التعلم", minimumDistinct: 2 },
        { kind: "evidence_item", labelAr: "عناصر الأدلة", minimumDistinct: 4 },
        { kind: "cognitive_level", labelAr: "مستويات معرفية", minimumDistinct: 3 },
      ],
      answerSpaceHints: [
        { questionType: "explanation", spaceAr: "سطور للإجابة", lines: 3 },
        { questionType: "calculation", spaceAr: "مساحة للحل", lines: 4 },
        { questionType: "comparison", spaceAr: "جدول مقارنة", lines: 5 },
      ],
      guidanceAr: [
        "استخدم مصطلحات علمية دقيقة",
        "اربط الإجابة بالدليل من الكتاب المدرسي",
        "تجنب الحفظ الصرف — اطلب التفسير والتطبيق",
      ],
      supportedDocumentTypes: ["worksheet", "exam", "lesson_plan"],
      supportedAssessmentTypes: ["daily_exam", "monthly_exam", "daily_exam_2", "final_exam"],
      allowsObjectiveQuestions: true,
      isProgrammingPractical: false,
      isVocationalPractical: false,
    },
  ],
  [
    "HUMANITIES_SOCIAL",
    {
      id: "HUMANITIES_SOCIAL",
      version: "humanities-social-v1",
      labelAr: "الدراسات الاجتماعية",
      descriptionAr: "الدراسات الاجتماعية والمواد الإنسانية",
      cognitiveWeights: { knowledge: 30, understanding: 30, application: 25, analysis: 15 },
      questionTypePreferences: [
        { type: "explanation", labelAr: "تفسير تاريخي/جغرافي", weight: 1 },
        { type: "comparison", labelAr: "مقارنة", weight: 0.9 },
        { type: "fact", labelAr: "حدث/مكان", weight: 0.8 },
      ],
      discouragedPatterns: ["حفظ تواريخ دون سياق"],
      visualOpportunities: ["map", "timeline", "image"],
      coverageTargets: [
        { kind: "concept", labelAr: "مفاهيم", minimumDistinct: 3 },
        { kind: "learning_objective", labelAr: "مهارات", minimumDistinct: 2 },
      ],
      answerSpaceHints: [
        { questionType: "explanation", spaceAr: "سطور للإجابة", lines: 3 },
      ],
      guidanceAr: ["اربط الأحداث بالسياق التاريخي"],
      supportedDocumentTypes: ["worksheet", "exam", "lesson_plan"],
      supportedAssessmentTypes: ["daily_exam", "monthly_exam", "daily_exam_2", "final_exam"],
      allowsObjectiveQuestions: true,
      isProgrammingPractical: false,
      isVocationalPractical: false,
    },
  ],
  [
    "ISLAMIC_STUDIES",
    {
      id: "ISLAMIC_STUDIES",
      version: "islamic-studies-v1",
      labelAr: "التربية الإسلامية",
      descriptionAr: "مادة التربية الإسلامية - جميع الصفوف",
      cognitiveWeights: { knowledge: 35, understanding: 30, application: 20, analysis: 15 },
      questionTypePreferences: [
        { type: "explanation", labelAr: "تفسير شرعي", weight: 1 },
        { type: "fact", labelAr: "حكم شرعي", weight: 0.9 },
        { type: "procedure", labelAr: "عبادة", weight: 0.8 },
      ],
      discouragedPatterns: ["حفظ أحكام دون فهم", "اختيار من متعدد للحفظ فقط"],
      visualOpportunities: ["text", "diagram"],
      coverageTargets: [
        { kind: "concept", labelAr: "أحكام شرعية", minimumDistinct: 3 },
        { kind: "learning_objective", labelAr: "مهارات شرعية", minimumDistinct: 2 },
      ],
      answerSpaceHints: [
        { questionType: "explanation", spaceAr: "سطور للإجابة", lines: 3 },
      ],
      guidanceAr: ["استشهد بالقرآن والسنة"],
      supportedDocumentTypes: ["worksheet", "exam", "lesson_plan"],
      supportedAssessmentTypes: ["daily_exam", "monthly_exam", "daily_exam_2", "final_exam"],
      allowsObjectiveQuestions: true,
      isProgrammingPractical: false,
      isVocationalPractical: false,
    },
  ],
  [
    "COMPUTER_TECHNOLOGY",
    {
      id: "COMPUTER_TECHNOLOGY",
      version: "computer-technology-v1",
      labelAr: "التكنولوجيا",
      descriptionAr: "مادة التكنولوجيا - جميع الصفوف",
      cognitiveWeights: { knowledge: 25, understanding: 25, application: 30, analysis: 20 },
      questionTypePreferences: [
        { type: "procedure", labelAr: "خطوات تقنية", weight: 1 },
        { type: "explanation", labelAr: "تفسير تقني", weight: 0.9 },
        { type: "calculation", labelAr: "حساب تقني", weight: 0.8 },
      ],
      discouragedPatterns: ["حفظ مصطلحات دون تطبيق"],
      visualOpportunities: ["diagram", "screenshot", "circuit"],
      coverageTargets: [
        { kind: "concept", labelAr: "مفاهيم تقنية", minimumDistinct: 3 },
        { kind: "learning_objective", labelAr: "مهارات تقنية", minimumDistinct: 2 },
      ],
      answerSpaceHints: [
        { questionType: "calculation", spaceAr: "مساحة للحل", lines: 4 },
        { questionType: "procedure", spaceAr: "خطوات", lines: 5 },
      ],
      guidanceAr: [],
      supportedDocumentTypes: ["worksheet", "exam", "lesson_plan"],
      supportedAssessmentTypes: ["daily_exam", "monthly_exam", "daily_exam_2", "final_exam"],
      allowsObjectiveQuestions: true,
      isProgrammingPractical: false,
      isVocationalPractical: false,
    },
  ],
  [
    "VOCATIONAL_THEORY",
    {
      id: "VOCATIONAL_THEORY",
      version: "vocational-theory-v1",
      labelAr: "التعليم المهني (نظري)",
      descriptionAr: "المواد المهنية النظرية",
      cognitiveWeights: { knowledge: 20, understanding: 25, application: 35, analysis: 20 },
      questionTypePreferences: [
        { type: "procedure", labelAr: "إجراء مهني", weight: 1 },
        { type: "calculation", labelAr: "حساب مهني", weight: 0.9 },
        { type: "problem", labelAr: "مسألة مهنية", weight: 0.9 },
      ],
      discouragedPatterns: ["نظرية دون ممارسة"],
      visualOpportunities: ["workshop", "tool", "safety_sign"],
      coverageTargets: [
        { kind: "concept", labelAr: "مفاهيم مهنية", minimumDistinct: 3 },
        { kind: "learning_objective", labelAr: "مهارات عملية", minimumDistinct: 2 },
      ],
      answerSpaceHints: [
        { questionType: "procedure", spaceAr: "خطوات", lines: 5 },
        { questionType: "calculation", spaceAr: "مساحة للحل", lines: 4 },
      ],
      guidanceAr: ["اربط بالبيئة المهنية الحقيقية"],
      supportedDocumentTypes: ["worksheet", "exam", "lesson_plan"],
      supportedAssessmentTypes: ["daily_exam", "monthly_exam", "daily_exam_2", "final_exam"],
      allowsObjectiveQuestions: true,
      isProgrammingPractical: false,
      isVocationalPractical: false,
    },
  ],
  [
    "VOCATIONAL_PRACTICAL",
    {
      id: "VOCATIONAL_PRACTICAL",
      version: "vocational-practical-v1",
      labelAr: "التدريب العملي",
      descriptionAr: "مادة التدريب العملي - المهام العملية",
      cognitiveWeights: { knowledge: 10, understanding: 20, application: 35, analysis: 35 },
      questionTypePreferences: [
        { type: "practical_scenario", labelAr: "مهمة عملية متكاملة", weight: 1 },
        { type: "procedure", labelAr: "خوارزمية", weight: 0.95 },
        { type: "representation", labelAr: "مخطط سير عمليات", weight: 0.95 },
      ],
      discouragedPatterns: [
        "أسئلة اختيار من متعدد أو صح وخطأ في امتحان التدريب العملي",
        "حفظ تعريفات أو مصطلحات دون تحليل مسألة أو كتابة خوارزمية أو رسم مخطط",
        "سؤال عملي بلا مدخلات ومخرجات ومعالجة محددة",
      ],
      visualOpportunities: ["procedure", "sequence", "diagram", "visual", "calculation", "concept"],
      coverageTargets: [
        { kind: "concept", labelAr: "مفاهيم التدريب العملي", minimumDistinct: 3 },
        { kind: "learning_objective", labelAr: "أهداف حل المسائل", minimumDistinct: 2 },
        { kind: "evidence_item", labelAr: "خطوات وخوارزميات ومخططات", minimumDistinct: 4 },
        { kind: "cognitive_level", labelAr: "مستويات معرفية", minimumDistinct: 3 },
      ],
      answerSpaceHints: [
        { questionType: "practical_scenario", spaceAr: "جدول أو مساحة لتحليل المدخلات والمخرجات والمعالجة", lines: 4 },
        { questionType: "procedure", spaceAr: "خطوات الخوارزمية مرقمة", lines: 6 },
        { questionType: "representation", spaceAr: "مساحة رسم مخطط سير العمليات (draw.io)", lines: 8 },
      ],
      guidanceAr: [
        "اجعل كل سؤال رئيسي سيناريو عملياً واحداً متكاملاً لا مجموعة أسئلة نظرية.",
        "اطلب من الطالب تحليل المدخلات والمخرجات والمعالجة قبل كتابة الخوارزمية.",
        "اطلب رسم مخطط سير العمليات بعد الخوارزمية، مع بداية ونهاية وقرارات وأسهم.",
        "وزّع علامات كل سؤال على التحليل وكتابة الخوارزمية ورسم المخطط.",
        "لا تستخدم اختيار من متعدد ولا صح وخطأ في التدريب العملي.",
        "اجعل كل مثال ومصطلح وإجابة مدعوماً بحزم الدرس فقط، وكل سؤال مرتبط بدرسه وحده.",
        "قدم معيار تصحيح واضحاً لكل علامة.",
      ],
      supportedDocumentTypes: ["worksheet", "exam"],
      supportedAssessmentTypes: ["daily_exam", "monthly_exam", "daily_exam_2", "final_exam"],
      allowsObjectiveQuestions: false,
      isProgrammingPractical: false,
      isVocationalPractical: true,
    },
  ],
  [
    "PROGRAMMING_PRACTICAL",
    {
      id: "PROGRAMMING_PRACTICAL",
      version: "programming-practical-v1",
      labelAr: "تطبيقات الهواتف الذكية",
      descriptionAr: "تطبيقات الهواتف الذكية - البرمجة العملية",
      cognitiveWeights: { knowledge: 20, understanding: 25, application: 35, analysis: 20 },
      questionTypePreferences: [
        { type: "procedure", labelAr: "خطوات تطوير", weight: 1 },
        { type: "calculation", labelAr: "حساب تقني", weight: 0.9 },
        { type: "problem", labelAr: "مسألة تطبيقية", weight: 0.9 },
      ],
      discouragedPatterns: ["نظرية دون تطبيق"],
      visualOpportunities: ["code", "screenshot", "diagram", "ui_mockup"],
      coverageTargets: [
        { kind: "concept", labelAr: "مفاهيم تطوير تطبيقات", minimumDistinct: 3 },
        { kind: "learning_objective", labelAr: "مهارات تطوير", minimumDistinct: 2 },
      ],
      answerSpaceHints: [
        { questionType: "procedure", spaceAr: "خطوات", lines: 5 },
        { questionType: "calculation", spaceAr: "مساحة للحل", lines: 4 },
      ],
      guidanceAr: ["اربط بالبيئة التطويرية الحقيقية"],
      supportedDocumentTypes: ["worksheet", "exam"],
      supportedAssessmentTypes: ["daily_exam", "monthly_exam", "daily_exam_2", "final_exam"],
      allowsObjectiveQuestions: true,
      isProgrammingPractical: true,
      isVocationalPractical: false,
    },
  ],
] as const);

/**
 * Gets the archetype definition for a subject archetype ID.
 * 
 * @throws Error if the archetype ID is not found.
 */
export function getSubjectArchetype(archetypeId: SubjectArchetypeId): SubjectArchetype {
  const archetype = SUBJECT_ARCHETYPES.get(archetypeId);
  if (!archetype) {
    throw new Error(`No subject archetype definition for: ${archetypeId}`);
  }
  return archetype;
}

/**
 * Gets all subject archetype definitions.
 */
export function getAllSubjectArchetypes(): ReadonlyArray<SubjectArchetype> {
  return Array.from(SUBJECT_ARCHETYPES.values());
}

/**
 * Gets all subject IDs mapped to a given archetype.
 */
export function getSubjectsForArchetype(archetypeId: SubjectArchetypeId): ReadonlyArray<SubjectId> {
  return Array.from(SUBJECT_TO_ARCHETYPE.entries())
    .filter(([, id]) => id === archetypeId)
    .map(([subjectId]) => subjectId);
}
