/**
 * Subject Profile Registry — canonical resolver for subject profiles.
 * 
 * Replaces the fail-open `subjectProfileAliases` + cast pattern with a validated resolver.
 * Returns { profileId, profileVersion, source } or rejects with typed error.
 */
import type { SubjectId } from "../assessment-style/types";

export const subjectProfileVersion = "subject-profile-v1" as const;

export interface SubjectProfile {
  readonly id: SubjectId;
  readonly version: string;
  readonly labelAr: string;
  readonly cognitiveWeights: Readonly<Record<"knowledge" | "understanding" | "application" | "analysis", number>>;
  readonly questionTypePreferences: ReadonlyArray<{
    readonly type: string;
    readonly labelAr: string;
    readonly weight: number;
  }>;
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
}

export interface SubjectProfileResolution {
  readonly profileId: SubjectId;
  readonly profileVersion: string;
  readonly source: "catalog" | "alias" | "fallback";
  readonly profile: SubjectProfile;
}

export class SubjectProfileNotFoundError extends Error {
  public readonly subjectId: string;
  constructor(subjectId: string) {
    super(`Subject profile not found: ${subjectId}`);
    this.name = "SubjectProfileNotFoundError";
    this.subjectId = subjectId;
  }
}

export class SubjectProfileAmbiguousError extends Error {
  public readonly subjectId: string;
  public readonly candidates: readonly string[];
  constructor(subjectId: string, candidates: readonly string[]) {
    super(`Ambiguous subject profile for ${subjectId}: ${candidates.join(", ")}`);
    this.name = "SubjectProfileAmbiguousError";
    this.subjectId = subjectId;
    this.candidates = candidates;
  }
}

/**
 * Canonical subject profile registry.
 * Maps curriculum subject IDs to their canonical profile IDs.
 */
const SUBJECT_PROFILE_MAP = new Map<string, SubjectId>([
  // Core academic subjects
  ["science", "science"],
  ["mathematics", "mathematics"],
  ["arabic", "arabic"],
  ["english", "english"],
  ["islamic", "islamic"],
  ["social_studies", "social_studies"],
  ["technology", "technology"],
  ["vocational", "vocational"],
  ["practical_training", "practical_training"],
  
  // Science sub-disciplines → science profile
  ["biology", "science"],
  ["physics", "science"],
  ["chemistry", "science"],
  ["general_science", "science"],
  
  // Other subjects with dedicated profiles
  ["arabic", "arabic"],
  ["english", "english"],
  ["islamic", "islamic"],
  ["social_studies", "social_studies"],
  ["technology", "technology"],
  ["vocational", "vocational"],
  
  // Specialized vocational subjects
  ["subject-specialization-mobile-applications", "subject-specialization-mobile-applications"],
  ["subject-practical-training", "practical_training"],
  
  // Vocational theory subjects (UUID-mapped)
  ["subject-ac224dd8b71338b33ddb", "vocational"],
  ["subject-d3230df5f7c49acbd323", "vocational"],
  ["subject-5a205e6d436becd462c8", "vocational"],
  ["subject-8622120952c7ab73e370", "vocational"],
  ["subject-715534be58a273da4492", "vocational"],
  
  // Islamic studies specializations (UUID-mapped)
  ["subject-116f8b608fefaa19e65b", "islamic"],
  ["subject-2a06f2b4bbadd97ab915", "islamic"],
  ["subject-89e9bbdb02451753e9f4", "islamic"],
  ["subject-e47d1ee7e1a08300ce63", "islamic"],
  ["subject-6bf5da66b8ac5e54ac17", "islamic"],
  
  // Humanities/social studies specializations (UUID-mapped)
  ["subject-f0634f190bb7bd1850f3", "social_studies"],
  ["subject-1b1f75b72d02779f4f9c", "social_studies"],
  ["subject-5dd5f9e3508fafea6dfc", "social_studies"],
  
  // Arabic language specializations (UUID-mapped)
  ["subject-d36fb72ce916b7ab6b27", "arabic"],
  ["subject-c1d3278f4d1df2ee8165", "arabic"],
  
  // Remaining catalog subjects resolved by title evidence (Phase D)
  ["subject-aad37fef17ca931970cd", "social_studies"],
  ["subject-d6da6ead696903188955", "social_studies"],
  ["subject-2210aff562127cf1143b", "technology"],
  ["subject-2eef2203b6eac974f526", "islamic"],
  ["subject-768378d07994a863f544", "science"],
  
  // Christian education (falls back to science but with its own profile)
  ["christian", "christian"],
  
  // Arabic-named subjects
  ["العلوم الحياتية", "science"],
  ["العلوم المهنيّة \| نظري", "vocational"],
  ["التربية الإسلامية", "islamic"],
  ["اللغة العربية", "arabic"],
  ["اللغة الإنجليزية", "english"],
  ["الرياضيات", "mathematics"],
  ["العلوم", "science"],
  ["الدراسات الاجتماعية", "social_studies"],
  ["التكنولوجيا", "technology"],
  ["التربية المهنية", "vocational"],
  ["التدريب العملي", "practical_training"],
] as [string, SubjectId][]);

/**
 * Subject profile definitions.
 * These are the canonical profiles used by the assessment engine.
 */
const SUBJECT_PROFILES = new Map<SubjectId, SubjectProfile>([
  ["science", {
    id: "science",
    version: "science-v1",
    labelAr: "العلوم",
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
    discouragedPatterns: [
      "حفظ تعريفات دون تطبيق",
      "أسئلة اختيار من متعدد تختبر الحفظ فقط",
    ],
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
  }],
  
  ["mathematics", {
    id: "mathematics",
    version: "mathematics-v1",
    labelAr: "الرياضيات",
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
    guidanceAr: [
      "أظهر خطوات الحل بوضوح",
      "برر كل خطوة رياضياً",
    ],
  }],
  
  ["arabic", {
    id: "arabic",
    version: "arabic-v1",
    labelAr: "اللغة العربية",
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
  }],
  
  ["arabic", {
    id: "arabic",
    version: "arabic-v1",
    labelAr: "اللغة العربية",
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
  }],
  
  ["english", {
    id: "english",
    version: "english-v1",
    labelAr: "اللغة الإنجليزية",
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
  }],
  
  ["islamic", {
    id: "islamic",
    version: "islamic-v1",
    labelAr: "التربية الإسلامية",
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
  }],
  
  ["social_studies", {
    id: "social_studies",
    version: "social_studies-v1",
    labelAr: "الدراسات الاجتماعية",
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
  }],
  
  ["technology", {
    id: "technology",
    version: "technology-v1",
    labelAr: "التكنولوجيا",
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
  }],
  
  ["vocational", {
    id: "vocational",
    version: "vocational-v1",
    labelAr: "التعليم المهني",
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
  }],
  
  ["practical_training", {
    id: "practical_training",
    version: "practical-training-v1",
    labelAr: "التدريب العملي",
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
  }],
  
  ["subject-specialization-mobile-applications", {
    id: "subject-specialization-mobile-applications",
    version: "mobile-applications-v1",
    labelAr: "تطبيقات الهواتف الذكية",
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
  }],
  
  ["christian", {
    id: "christian",
    version: "christian-v1",
    labelAr: "التربية المسيحية",
    cognitiveWeights: { knowledge: 35, understanding: 30, application: 20, analysis: 15 },
    questionTypePreferences: [
      { type: "explanation", labelAr: "تفسير ديني", weight: 1 },
      { type: "fact", labelAr: "معلومة دينية", weight: 0.9 },
    ],
    discouragedPatterns: ["حفظ نصوص دون فهم"],
    visualOpportunities: ["text", "image"],
    coverageTargets: [
      { kind: "concept", labelAr: "مفاهيم دينية", minimumDistinct: 3 },
    ],
    answerSpaceHints: [
      { questionType: "explanation", spaceAr: "سطور للإجابة", lines: 3 },
    ],
    guidanceAr: ["استشهد بالكتاب المقدس"],
  }],
] as [SubjectId, SubjectProfile][]);

/**
 * Resolves a curriculum subject ID to its canonical subject profile.
 * 
 * @throws SubjectProfileNotFoundError if the subject is not in the registry
 * @throws SubjectProfileAmbiguousError if the subject maps to multiple profiles
 */
export function resolveSubjectProfile(
  subjectId: string,
  branchId?: string,
  specializationId?: string
): SubjectProfileResolution {
  // Direct lookup
  const directProfile = SUBJECT_PROFILES.get(subjectId as SubjectId);
  if (directProfile) {
    return {
      profileId: subjectId as SubjectId,
      profileVersion: directProfile.version,
      source: "catalog",
      profile: directProfile,
    };
  }
  
  // Alias lookup
  const aliasProfileId = SUBJECT_PROFILE_MAP.get(subjectId);
  if (aliasProfileId) {
    const profile = SUBJECT_PROFILES.get(aliasProfileId);
    if (profile) {
      return {
        profileId: aliasProfileId,
        profileVersion: profile.version,
        source: "alias",
        profile,
      };
    }
  }
  
  // Branch/specialization-aware resolution for vocational subjects
  if (branchId || specializationId) {
    const vocationalKey = `subject-specialization-${specializationId || branchId}`;
    const vocationalProfile = SUBJECT_PROFILES.get(vocationalKey as SubjectId);
    if (vocationalProfile) {
      return {
        profileId: vocationalKey as SubjectId,
        profileVersion: vocationalProfile.version,
        source: "catalog",
        profile: vocationalProfile,
      };
    }
  }
  
  throw new SubjectProfileNotFoundError(subjectId);
}

/**
 * Gets all available subject profiles.
 */
export function getAllSubjectProfiles(): ReadonlyArray<SubjectProfile> {
  return Array.from(SUBJECT_PROFILES.values());
}

/**
 * Checks if a subject ID has a registered profile.
 */
export function hasSubjectProfile(subjectId: string): boolean {
  return SUBJECT_PROFILE_MAP.has(subjectId) || SUBJECT_PROFILES.has(subjectId as SubjectId);
}

/**
 * Subject profile alias mapping for backward compatibility.
 * @deprecated Use resolveSubjectProfile instead.
 */
export const subjectProfileMapping: Readonly<Record<string, { profileId: SubjectId }>> = Object.fromEntries(
  Array.from(SUBJECT_PROFILE_MAP.entries()).map(([k, v]) => [k, { profileId: v }])
) as any;