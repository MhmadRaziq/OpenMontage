import { palestinianSchoolV1 } from "./palestinian-school-v1/index.ts";
import type {
  AssessmentBlueprint,
  BlueprintCognitiveTarget,
  BlueprintInput,
  BlueprintQuestionType,
  BlueprintSection,
  CognitiveDistribution,
  CognitiveLevel,
  Difficulty,
  GradeBandId,
  GroundingOpportunity,
  QuestionTypePreference,
  VisualOpportunityTarget,
} from "./types.ts";

const cognitiveLevels: CognitiveLevel[] = ["knowledge", "understanding", "application", "analysis"];

const cognitiveLabelsAr: Record<CognitiveLevel, string> = {
  knowledge: "المعرفة والتذكّر",
  understanding: "الفهم",
  application: "التطبيق",
  analysis: "التحليل والتفكير",
};

const difficultyProfiles: Record<Difficulty, { labelAr: string; guidanceAr: string[]; weights: CognitiveDistribution }> = {
  easy: {
    labelAr: "سهل",
    guidanceAr: ["فضّل الأسئلة المباشرة والواضحة.", "قلّل عدد الأجزاء الفرعية.", "اترك مساحة إجابة قصيرة."],
    weights: { knowledge: 1.2, understanding: 1.15, application: 0.9, analysis: 0.7 },
  },
  balanced: {
    labelAr: "متوازن",
    guidanceAr: ["وازن بين التذكّر والفهم والتطبيق والتحليل.", "اترك تنوعاً محدوداً في أنواع الأسئلة."],
    weights: { knowledge: 1, understanding: 1, application: 1, analysis: 1 },
  },
  challenging: {
    labelAr: "تحدٍّ",
    guidanceAr: ["ارفع نسبة التطبيق والتحليل.", "اسمح بأسئلة متعددة الأجزاء.", "اترك مساحة إجابة أطول عند الحاجة."],
    weights: { knowledge: 0.8, understanding: 0.9, application: 1.15, analysis: 1.3 },
  },
};

const questionTypeLabelsAr: Record<string, string> = {
  mcq: "اختيار من متعدد",
  true_false: "صحيح وخطأ",
  short_answer: "إجابة قصيرة",
  definition: "تعريف مفهوم",
  fill_blank: "إكمال",
  matching: "مطابقة",
  classification: "تصنيف",
  labeling: "تسمية رسم",
  comparison: "مقارنة",
  explanation: "تعليل",
  calculation: "حساب",
  word_problem: "مسألة تطبيقية",
  multi_step_calculation: "حساب متعدد الخطوات",
  representation: "تمثيل",
  proof: "برهان أو تبرير",
  experiment: "تجربة أو ملاحظة",
  procedure: "خطوات عمل",
  sequencing: "ترتيب",
  table: "جدول",
  image: "رسم أو صورة",
  diagram_interpretation: "قراءة رسم",
  oral_response: "إجابة شفوية",
  performance_task: "مهمة أدائية",
  reading_comprehension: "فهم المقروء",
  vocabulary: "مفردات",
  grammar: "قواعد",
  extraction: "استخراج من النص",
  parsing: "إعراب",
  spelling: "إملاء",
  rhetoric: "بلاغة",
  expression: "تعبير كتابي",
  reference: "إشارة إلى النص",
  writing: "كتابة",
  extended_response: "إجابة كتابية أطول",
  cause_effect: "سبب ونتيجة",
  ordering: "ترتيب زمني",
  map_interpretation: "قراءة خريطة",
  text_interpretation: "تفسير نص",
  practical_scenario: "موقف تطبيقي",
  diagnosis: "تشخيص",
  safety_scenario: "موقف سلامة",
};

const groundingOpportunityLabelsAr: Record<GroundingOpportunity, string> = {
  concept: "مفاهيم",
  fact: "حقائق ومعلومات",
  definition: "تعريفات",
  experiment: "تجربة أو ملاحظة",
  procedure: "خطوات عمل",
  diagram: "رسم توضيحي",
  visual: "مادة بصرية",
  table: "جدول بيانات",
  calculation: "حساب أو قياس",
  comparison: "مقارنة",
  sequence: "ترتيب أو تسلسل",
  map: "خريطة",
  text: "نص مصدري",
};

const groundingOpportunityReasonsAr: Record<GroundingOpportunity, string> = {
  concept: "تظهر مفاهيم واضحة في المادة المصدرية.",
  fact: "تظهر معلومات محددة يمكن توظيفها في أسئلة موجزة.",
  definition: "يوجد تعريف مصدري يمكن استثماره.",
  experiment: "توجد تجربة أو ملاحظة عملية في المادة المصدرية.",
  procedure: "توجد خطوات عملية يمكن ترتيبها أو تطبيقها.",
  diagram: "يوجد رسم توضيحي يدعم القراءة البصرية.",
  visual: "توجد مادة بصرية تدعم التسمية أو التفسير.",
  table: "توجد بيانات قابلة للتنظيم في جدول.",
  calculation: "يوجد مقدار أو علاقة قابلة للحساب.",
  comparison: "يوجد عنصران أو أكثر قابلان للمقارنة.",
  sequence: "يوجد تسلسل زمني أو إجرائي.",
  map: "توجد خريطة أو بيانات مكانية.",
  text: "يوجد نص مصدري قابل للفهم والاستخراج.",
};

const groundingToQuestionTypes: Record<GroundingOpportunity, BlueprintQuestionType[]> = {
  concept: ["definition", "classification", "fill_blank"],
  fact: ["short_answer", "fill_blank", "explanation"],
  definition: ["definition", "fill_blank"],
  experiment: ["experiment", "explanation"],
  procedure: ["procedure", "sequencing", "practical_scenario"],
  diagram: ["diagram_interpretation", "labeling", "image"],
  visual: ["image", "labeling"],
  table: ["table", "calculation"],
  calculation: ["calculation", "multi_step_calculation"],
  comparison: ["comparison", "explanation"],
  sequence: ["sequencing", "ordering"],
  map: ["map_interpretation"],
  text: ["reading_comprehension", "extraction", "text_interpretation"],
};

export class UnsupportedProfileCombinationError extends Error {
  override name = "UnsupportedProfileCombinationError";
}

function fail(message: string): never {
  throw new UnsupportedProfileCombinationError(message);
}

function round(value: number, digits = 2): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

function allocateByWeights(total: number, weights: number[]): number[] {
  if (weights.length === 0) return [];
  if (total <= 0) return weights.map(() => 0);
  const weightSum = weights.reduce((sum, weight) => sum + weight, 0);
  if (weightSum <= 0) return weights.map((_, index) => (index === 0 ? total : 0));
  const raw = weights.map((weight) => (total * weight) / weightSum);
  const allocated = raw.map(Math.floor);
  let remaining = total - allocated.reduce((sum, value) => sum + value, 0);
  const order = raw
    .map((value, index) => ({ index, fraction: value - Math.floor(value) }))
    .sort((a, b) => b.fraction - a.fraction || a.index - b.index);
  for (let cursor = 0; remaining > 0; cursor += 1, remaining -= 1) {
    allocated[order[cursor % order.length]!.index]! += 1;
  }
  return allocated;
}

function resolveGradeBandId(grade: number): GradeBandId {
  if (!Number.isInteger(grade) || grade < 1 || grade > 12) {
    fail(`Unsupported grade: ${grade}. Expected an integer from 1 to 12.`);
  }
  if (grade <= 4) return "grades-1-4";
  if (grade <= 7) return "grades-5-7";
  if (grade <= 10) return "grades-8-10";
  return "grades-11-12";
}

function validateInput(input: BlueprintInput) {
  const gradeBandId = resolveGradeBandId(input.grade);
  if (!Object.hasOwn(palestinianSchoolV1.subjects, input.subject)) {
    fail(`Unsupported subject profile: ${String(input.subject)}.`);
  }
  if (!Object.hasOwn(palestinianSchoolV1.documentTypes, input.documentType)) {
    fail(`Unsupported document profile: ${String(input.documentType)}.`);
  }
  if (!Object.hasOwn(difficultyProfiles, input.difficulty)) {
    fail(`Unsupported difficulty: ${String(input.difficulty)}.`);
  }
  if (!Number.isInteger(input.totalMarks) || input.totalMarks < 1 || input.totalMarks > 200) {
    fail(`Unsupported totalMarks: ${String(input.totalMarks)}. Expected an integer from 1 to 200.`);
  }
  const validSignals = new Set<string>(Object.keys(groundingOpportunityLabelsAr));
  const signals = input.groundingSignals ?? [];
  for (const signal of signals) {
    if (!validSignals.has(signal)) fail(`Unsupported grounding signal: ${String(signal)}.`);
  }
  const uniqueSignals = [...new Set(signals)];
  return {
    gradeBandId,
    gradeBand: palestinianSchoolV1.gradeBands[gradeBandId],
    subject: palestinianSchoolV1.subjects[input.subject],
    documentType: palestinianSchoolV1.documentTypes[input.documentType],
    difficulty: difficultyProfiles[input.difficulty],
    uniqueSignals,
  };
}

function blendedCognitiveWeights(input: BlueprintInput): CognitiveDistribution {
  const { gradeBand, subject, difficulty } = validateInput(input);
  const result = {} as CognitiveDistribution;
  for (const level of cognitiveLevels) {
    const base = subject.cognitiveWeights[level] * 0.55 + gradeBand.cognitiveWeights[level] * 0.45;
    result[level] = base * difficulty.weights[level];
  }
  const sum = cognitiveLevels.reduce((total, level) => total + result[level], 0);
  for (const level of cognitiveLevels) result[level] = (result[level] / sum) * 100;
  return result;
}

function cognitiveTargetsFromMarks(marks: number, weights: CognitiveDistribution, levels: CognitiveLevel[]): BlueprintCognitiveTarget[] {
  const activeLevels = levels.filter((level) => weights[level] > 0);
  const activeWeights = activeLevels.length ? activeLevels : cognitiveLevels;
  const allocated = allocateByWeights(marks, activeWeights.map((level) => weights[level]));
  return cognitiveLevels.map((level) => {
    const index = activeWeights.indexOf(level);
    const levelMarks = index < 0 ? 0 : allocated[index]!;
    return { level, marks: levelMarks, share: marks > 0 ? round(levelMarks / marks, 3) : 0 };
  });
}

function scoreQuestionTypes(
  input: BlueprintInput,
  sectionBias: BlueprintQuestionType[],
  cognitiveWeights: CognitiveDistribution,
): Map<BlueprintQuestionType, number> {
  const { gradeBand, subject, uniqueSignals } = validateInput(input);
  const scores = new Map<BlueprintQuestionType, number>();
  const add = (type: BlueprintQuestionType, amount: number) => scores.set(type, (scores.get(type) ?? 0) + amount);

  for (const preference of subject.questionTypePreferences) add(preference.type, preference.weight * 2);
  for (const type of gradeBand.preferredQuestionTypes) add(type, 0.35);
  for (const type of sectionBias) add(type, 0.6);
  for (const signal of uniqueSignals) {
    for (const type of groundingToQuestionTypes[signal]) add(type, 0.25);
  }

  if (input.difficulty === "challenging") {
    add("proof", 0.3);
    add("diagnosis", 0.3);
    add("extended_response", 0.3);
  }
  if (cognitiveWeights.analysis >= 22) add("explanation", 0.25);

  for (const type of gradeBand.discouragedQuestionTypes) {
    const current = scores.get(type);
    if (current !== undefined) scores.set(type, current * 0.5);
  }
  return scores;
}

function topQuestionTypeTargets(scores: Map<BlueprintQuestionType, number>, limit: number): QuestionTypePreference[] {
  return [...scores.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, limit)
    .map(([type, weight]) => ({ type, labelAr: questionTypeLabelsAr[type] ?? type, weight: round(weight) }));
}

function buildVisualOpportunityTargets(input: BlueprintInput): VisualOpportunityTarget[] {
  const { subject, uniqueSignals } = validateInput(input);
  const signaled = uniqueSignals.filter((signal) => subject.visualOpportunities.includes(signal));
  const optional = subject.visualOpportunities
    .filter((signal) => !signaled.includes(signal))
    .slice(0, 3)
    .map((signal) => ({
      opportunity: signal,
      labelAr: groundingOpportunityLabelsAr[signal],
      emphasis: "optional" as const,
      reasonAr: `متاح في ملف المبحث ${subject.labelAr}؛ يُستخدم فقط إن دعمته المادة المصدرية.`,
    }));
  return [
    ...signaled.map((signal) => ({
      opportunity: signal,
      labelAr: groundingOpportunityLabelsAr[signal],
      emphasis: "primary" as const,
      reasonAr: groundingOpportunityReasonsAr[signal],
    })),
    ...optional,
  ];
}

function answerSpaceHintsFor(input: BlueprintInput): AssessmentBlueprint["answerSpaceHints"] {
  const { gradeBand, subject } = validateInput(input);
  const hints = new Map<string, AssessmentBlueprint["answerSpaceHints"][number]>();
  for (const hint of palestinianSchoolV1.base.answerSpaceDefaults) hints.set(hint.questionType, { ...hint });
  for (const hint of subject.answerSpaceHints) hints.set(hint.questionType, { ...hint });
  if (gradeBand.id === "grades-1-4") {
    for (const type of ["short_answer", "explanation", "calculation"] as const) {
      const hint = hints.get(type);
      if (hint) hints.set(type, { ...hint, lines: Math.max(1, (hint.lines ?? 1) - 1), spaceAr: `مساحة قصيرة: ${hint.spaceAr}` });
    }
  }
  if (gradeBand.id === "grades-11-12") {
    const hint = hints.get("short_answer");
    if (hint) hints.set("short_answer", { ...hint, lines: 4, spaceAr: "مساحة أطول للإجابة الكتابية" });
  }
  return [...hints.values()];
}

export function createAssessmentBlueprint(input: BlueprintInput): AssessmentBlueprint {
  const resolved = validateInput(input);
  const { gradeBandId, gradeBand, subject, documentType, difficulty, uniqueSignals } = resolved;
  const cognitiveWeights = blendedCognitiveWeights(input);
  const plannedSections = documentType.sectionPlan.slice(0, gradeBand.densityGuidance.maximumMajorQuestions);
  const plannedWeightSum = plannedSections.reduce((sum, section) => sum + section.weight, 0) || 1;
  const normalizedPlan = plannedSections.map((section) => ({ ...section, weight: section.weight / plannedWeightSum }));
  const sectionMarks = allocateSectionMarks(input.totalMarks, normalizedPlan.map((section) => section.weight));
  const activePlan = normalizedPlan.filter((_, index) => sectionMarks[index]! > 0);
  const activeMarks = sectionMarks.filter((marks) => marks > 0);
  const sectionScoreMaps: Map<BlueprintQuestionType, number>[] = [];

  const sections: BlueprintSection[] = activePlan.map((section, index) => {
    const marks = activeMarks[index]!;
    const sectionCognitive = cognitiveTargetsFromMarks(marks, cognitiveWeights, section.cognitiveLevels);
    const scores = scoreQuestionTypes(input, section.questionTypeBias, cognitiveWeights);
    sectionScoreMaps.push(scores);
    return {
      id: section.id,
      titleAr: section.titleAr,
      purposeAr: section.purposeAr,
      marks,
      cognitiveTargets: sectionCognitive,
      questionTypeTargets: topQuestionTypeTargets(scores, 5),
      subpartsAllowed: section.subpartsAllowed && gradeBand.densityGuidance.preferredSubparts !== "minimal",
      answerSpace: section.answerSpace,
    };
  });

  const overallScores = new Map<BlueprintQuestionType, number>();
  for (const scores of sectionScoreMaps) {
    for (const [type, score] of scores) overallScores.set(type, (overallScores.get(type) ?? 0) + score);
  }
  const cognitiveTargets = cognitiveTargetsFromMarks(input.totalMarks, cognitiveWeights, cognitiveLevels);
  const derivedDuration = documentType.fixedMinutes > 0
    ? Math.max(documentType.fixedMinutes, Math.round(input.totalMarks * documentType.minutesPerMark))
    : Math.round(input.totalMarks * documentType.minutesPerMark);
  const suggestedDuration = input.durationMinutes !== undefined &&
    Number.isInteger(input.durationMinutes) && input.durationMinutes > 0
    ? input.durationMinutes
    : derivedDuration;
  const studentInfoFields = [...new Set([...palestinianSchoolV1.base.studentInfoFields, ...(documentType.studentInfoFields ?? [])])];

  return {
    assessmentStyleVersion: palestinianSchoolV1.version,
    subjectProfileVersion: subject.version,
    documentProfileVersion: documentType.version,
    gradeBandVersion: gradeBand.version,
    documentType: input.documentType,
    gradeBand: gradeBandId,
    subjectProfile: input.subject,
    sourceLessonIds: input.sourceLessonIds ?? [],
    totalMarks: input.totalMarks,
    suggestedDuration,
    sections,
    questionTypeTargets: topQuestionTypeTargets(overallScores, 8),
    cognitiveTargets,
    coverageTargets: subject.coverageTargets.map((target) => ({ ...target })),
    visualOpportunityTargets: buildVisualOpportunityTargets(input),
    difficultyTarget: { level: input.difficulty, labelAr: difficulty.labelAr, guidanceAr: [...difficulty.guidanceAr] },
    answerSpaceHints: answerSpaceHintsFor(input),
    headerProfile: {
      style: documentType.headerStyle,
      language: "ar",
      direction: "rtl",
      issuer: "school",
      forbiddenIssuerClaims: [...palestinianSchoolV1.base.identity.forbiddenIssuerClaims],
      studentInfoFields,
      showMarks: true,
      teacherVersionIncludes: ["الإجابة المتوقعة", "سلم التصحيح", "مصادر ودية للطالب والمعلم"],
    },
    pageCoveragePolicy: { ...palestinianSchoolV1.base.pageCoveragePolicy },
    groundingSignals: uniqueSignals,
    qualityPrinciples: [...palestinianSchoolV1.base.qualityPrinciples],
    notesAr: [
      ...gradeBand.instructionGuidance,
      ...documentType.guidanceAr,
      ...subject.guidanceAr,
      gradeBand.answerSpaceGuidance,
      palestinianSchoolV1.base.pageCoveragePolicy.noteAr,
    ],
  };
}

function allocateSectionMarks(total: number, weights: number[]): number[] {
  if (total >= weights.length) {
    const increments = allocateByWeights(total - weights.length, weights);
    return increments.map((value) => value + 1);
  }
  return allocateByWeights(total, weights);
}

export { cognitiveLevels, cognitiveLabelsAr, questionTypeLabelsAr, resolveGradeBandId };
