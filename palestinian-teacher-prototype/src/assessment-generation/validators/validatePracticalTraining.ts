import {extractExerciseItems,type ExerciseItem} from '../compiler/compileAssessmentPrompt.ts';
import type { AssessmentBlueprint } from "../../assessment-style/index.ts";
import { type GroundingSet } from "../evidence-refs.ts";
import type { GeneratedAssessmentResponse, GeneratedPart, GeneratedQuestion, QualityFinding } from "./qualityTypes.ts";
import { finding } from "./normalize.ts";

type PracticalStage = "analysis" | "algorithm" | "flowchart";

const practicalExamDocumentTypes = new Set(["monthly_exam", "midterm_exam", "final_exam"]);

const stageOrder: PracticalStage[] = ["analysis", "algorithm", "flowchart"];

function exerciseItemsOf(pack: GroundingSet): ExerciseItem[] {
  const packs = Array.isArray(pack) ? pack : [pack];
  return packs.flatMap((entry) => extractExerciseItems(entry as never));
}

const stageByPosition = (index: number): PracticalStage | undefined => stageOrder[index];

function classifyStageFallback(prompt: string | null | undefined): PracticalStage | undefined {
  if (!prompt) return undefined;
  const text = prompt.replace(/[\u064B-\u065F\u0670]/gu, "").replace(/[أإآ]/gu, "ا").toLowerCase();
  const scores: Record<PracticalStage, number> = { analysis: 0, algorithm: 0, flowchart: 0 };
  for (const token of ["مدخل", "مخرج", "معالج", "تحليل", "عناصر", "البيانات", "المعطيات"]) if (text.includes(token)) scores.analysis += 1;
  for (const token of ["خوارزم", "خطوات الحل", "خطوات البرنامج", "إجراءات", "تسلسل", "تنفيذ"]) if (text.includes(token)) scores.algorithm += 1;
  for (const token of ["مخطط", "سير", "flowchart", "draw", "رسم", "الانسياب"]) if (text.includes(token)) scores.flowchart += 1;
  let best: PracticalStage | undefined;
  let bestScore = 0;
  for (const stage of stageOrder) {
    if (scores[stage] > bestScore) { bestScore = scores[stage]; best = stage; }
  }
  return bestScore > 0 ? best : undefined;
}

type StageNode = { stage: PracticalStage; marks: number; path: string };

function stageNodes(question: GeneratedQuestion, path: string): StageNode[] {
  const nodes: StageNode[] = [];
  const parts: GeneratedPart[] = question.parts ?? [];
  if (parts.length === 3) {
    for (const [index, part] of parts.entries()) {
      const stage = stageByPosition(index);
      if (stage) nodes.push({ stage, marks: part.marks, path: `${path}.parts[${index}]` });
    }
    return nodes;
  }
  if (parts.length) {
    for (const [index, part] of parts.entries()) {
      const stage = stageByPosition(index) ?? classifyStageFallback(part.prompt);
      if (stage) nodes.push({ stage, marks: part.marks, path: `${path}.parts[${index}]` });
    }
    return nodes;
  }
  for (const [index, item] of (question.items ?? []).entries()) {
    const stage = classifyStageFallback(item.prompt);
    if (stage) nodes.push({ stage, marks: item.marks, path: `${path}.items[${index}]` });
  }
  return nodes;
}

function forbiddenKind(kind: string | undefined): boolean {
  return kind === "mcq" || kind === "true_false";
}

/**
 * Generic directive phrases that, by themselves, do NOT constitute a concrete
 * practical problem. A problemStatement must contain real problem data beyond
 * these directive-only tokens.
 */
const genericDirectiveTokens = [
  "حلّل", "حلل", "المدخلات", "المخرجات", "المعالجة", "عناصر", "المسألة",
  "البيانات", "المعطيات", "الخوارزمية", "خطوات الحل", "إجراءات", "اكتب", "ارسم",
  "مخطط", "سير العمليات", "البداية", "النهاية", "الإدخال", "الإخراج",
];

// Concrete problem-domain vocabulary that indicates an actual scenario with
// inputs, processing and expected output.
const problemDomainTokens = [
  "راتب", "إجمالي", "معدل", "متوسط", "مقارنة", "إذا", "شرط", "تكرار", "حلقة",
  "قيمة", "مبلغ", "عدد", "ناتج", "صافي", "خصم", "ضريبة", "احسب", "حساب",
  "تطبيق", "موظف", "طالب", "فاتورة", "سلعة", "سعر", "كمية", "فواتير", "علاوة",
];

// Tokens that indicate LEAKED SOLUTION details in a problemStatement.
// A valid problemStatement should describe the SCENARIO/TASK only, not reveal:
// - explicit inputs classification (المدخلات:)
// - explicit processing/formula (المعالجة:)
// - explicit output value (المخرجات:)
// - solved numeric results
// - explicit algorithm steps/condition/loop implementation
const leakedSolutionTokens = [
  "المدخلات:",
  "المدخلات :",
  "المخرجات:",
  "المخرجات :",
  "المخرج:",
  "المخرج :",
  "المعالجة:",
  "المعالجة :",
  "ثم تحسب",
  "ثم احسب",
  "ثم اطبع",
  "ثم عرض",
  "إذا تحقق",
  "إلا اطبع",
  "إلا عرض",
  "س =", "s =", "acc =", "m =", "c =",
  "×", "×", "+", "-", "÷",
  "الخوارزمية:",
  "خطوات الحل:",
  "مسار العودة",
  "شرط الخروج",
  "التهيئة",
  "التكرار",
];

function stripGenericDirectives(text: string): string {
  let core = text;
  for (const token of genericDirectiveTokens) {
    core = core.replace(new RegExp(token, "gu"), " ");
  }
  core = core.replace(/\(\s*[٠-٩0-9]+\s*علامات?\s*\)/gu, " ");
  core = core.replace(/\s+/gu, " ").trim();
  return core;
}

function isSubstantiveProblemStatement(text: string | null | undefined): boolean {
  if (!text) return false;
  const normalized = text
    .replace(/[\u064B-\u065F\u0670]/gu, "")
    .replace(/[أإآ]/gu, "ا")
    .replace(/ة/gu, "ه")
    .toLowerCase();
  const core = stripGenericDirectives(normalized);
  if (core.length < 12) return false;
  const hasDigits = /[٠-٩0-9]/.test(core);
  const hasDomain = problemDomainTokens.some((token) => core.includes(token));
  return hasDigits || hasDomain;
}

/**
 * Returns true if the problemStatement LEAKS solution details that should
 * be derived by the student in parts (أ، ب، ج).
 * Checks for explicit inputs/outputs/processing labels, solved numeric results,
 * and explicit algorithm/flowchart implementation details.
 */
function leaksSolutionDetails(text: string | null | undefined): boolean {
  if (!text) return false;
  const normalized = text
    .replace(/[\u064B-\u065F\u0670]/gu, "")
    .replace(/[أإآ]/gu, "ا")
    .replace(/ة/gu, "ه")
    .toLowerCase();
  return leakedSolutionTokens.some((token) => normalized.includes(token.toLowerCase()));
}

/**
 * Enforces the Practical Training assessment style: every major question is one
 * scenario based on a REAL textbook exercise from groundingContext.exerciseItems,
 * with analysis, algorithm and flowchart stages, no recall-only item types,
 * and a marks split across the three stages.
 */
export function validatePracticalTraining(options: {
  response: GeneratedAssessmentResponse;
  blueprint: AssessmentBlueprint;
  groundingPack?: GroundingSet;
}): QualityFinding[] {
  const { response, blueprint, groundingPack } = options;
  const practicalSubjectIds = new Set(["practical_training", "subject-practical-training"]);
  const isPractical=practicalSubjectIds.has(blueprint.subjectProfile as string);
  if (!isPractical) return [];
  if (!practicalExamDocumentTypes.has(blueprint.documentType)) return [];

  const exerciseItems = groundingPack ? exerciseItemsOf(groundingPack) : [];
  const exerciseIdsByLesson = new Map<string, Set<string>>();
  for (const item of exerciseItems) {
    if (!exerciseIdsByLesson.has(item.lessonId)) exerciseIdsByLesson.set(item.lessonId, new Set());
    exerciseIdsByLesson.get(item.lessonId)!.add(item.id);
  }

  const findings: QualityFinding[] = [];
  const stageMarks: Record<PracticalStage, number> = { analysis: 0, algorithm: 0, flowchart: 0 };
  let questionCount = 0;

  const visitQuestion = (question: GeneratedQuestion, path: string) => {
    questionCount += 1;
    if(blueprint.documentType==='monthly_exam'&&question.marks!==10)findings.push(finding('FAIL','markingQuality','practical_question_marks','كل سؤال رئيسي يتطلب عشر علامات.',path));
    if(question.items?.length)findings.push(finding('FAIL','subjectFit','practical_unexpected_items','الأجزاء الثلاثة تبقى تحت السؤال الرئيسي.',path));
    if (forbiddenKind(question.questionType) || forbiddenKind(question.kind)) {
      findings.push(finding(
        "FAIL",
        "subjectFit",
        "practical_forbidden_question_type",
        "لا يجوز استخدام اختيار من متعدد أو صح وخطأ في امتحان التدريب العملي؛ استخدم سيناريو عملياً متكاملاً.",
        path,
      ));
    }
    for (const [index, item] of (question.items ?? []).entries()) {
      if (forbiddenKind(item.questionType)) {
        findings.push(finding(
          "FAIL",
          "subjectFit",
          "practical_forbidden_question_type",
          "لا يجوز استخدام اختيار من متعدد أو صح وخطأ في امتحان التدريب العملي.",
          `${path}.items[${index}]`,
        ));
      }
    }

    const parts = question.parts ?? [];
    if (parts.length !== 3) {
      findings.push(finding(
        "FAIL",
        "subjectFit",
        "practical_missing_stages",
        "كل سؤال رئيسي في التدريب العملي يحتاج ثلاثة أجزاء: تحليل المدخلات والمخرجات والمعالجة، وكتابة الخوارزمية، ورسم مخطط سير العمليات.",
        path,
      ));
    }

    // Every practical question MUST have a substantive problem statement.
    if (!isSubstantiveProblemStatement(question.problemStatement)) {
      findings.push(finding(
        "FAIL",
        "subjectFit",
        "practical_missing_problem_statement",
        "السؤال الرئيسي لا يتضمن بياناً نصياً للتمرين الفعلي (المدخلات، المعالجة، المخرجات). لا تكتفِ بطلب التحليل دون بيان المسألة.",
        path,
      ));
    }
    // Block problem statements that leak solution details (inputs/outputs/processing labels,
    // solved numeric results, algorithm steps). The problemStatement must describe the
    // scenario/task only; student derives details in parts (أ، ب، ج).
    if (leaksSolutionDetails(question.problemStatement)) {
      findings.push(finding(
        "FAIL",
        "subjectFit",
        "practical_problem_statement_leaks_solution",
        "بيان المسألة يكشف تفاصيل الحل (المدخلات/المخرجات/المعالجة، نتائج محسوبة، خطوات الخوارزمية). يجب أن يصف السيناريو فقط.",
        path,
      ));
    }

    // Every practical question must reference a real source exercise.
    const questionRefs = new Set(question.evidenceRefs ?? []);
    const hasExerciseRef = exerciseItems.some((item) => questionRefs.has(item.conceptRef));
    if (!hasExerciseRef) {
      findings.push(finding(
        "FAIL",
        "subjectFit",
        "practical_missing_source_exercise",
        "السؤال الرئيسي لا يستند إلى تمرين مصدري حقيقي من groundingContext.exerciseItems; يجب الإشارة إلى تمرين المصدر عبر evidenceRefs.",
        path,
      ));
    }

    const ownedExercise=exerciseItems.find(item=>questionRefs.has(item.conceptRef));
    if(ownedExercise){
      const childRefs=(question.parts??[]).flatMap(part=>[...(part.evidenceRefs??[]),...(part.items??[]).flatMap(item=>item.evidenceRefs??[])]);
      if(childRefs.some(ref=>!ref.startsWith(ownedExercise.lessonId+':')))findings.push(finding('FAIL','grounding','practical_foreign_part_evidence','لا يجوز استعارة دليل من درس آخر لأجزاء السؤال.',path));
    }
    // All evidence refs for a question must belong to the same lesson.
    const refLessons = new Set(
      [...questionRefs]
        .map((ref) => {
          for (const [lessonId, ids] of exerciseIdsByLesson) {
            if (ids.has(ref)) return lessonId;
          }
          const match = /^([^:]+):/.exec(ref);
          return match ? match[1] : undefined;
        })
        .filter((lessonId): lessonId is string => lessonId !== undefined),
    );
    if (refLessons.size > 1) {
      findings.push(finding(
        "FAIL",
        "grounding",
        "cross_lesson_evidence",
        "السؤال يستشهد بمراجع من أكثر من درس واحد؛ قسمه إلى سؤال لكل درس.",
        path,
      ));
    }

    const nodes = stageNodes(question, path);
    const present = new Set(nodes.map((node) => node.stage));
    for (const stage of stageOrder) {
      if (!present.has(stage)) {
        findings.push(finding(
          "FAIL",
          "subjectFit",
          `practical_missing_${stage}`,
          stage === "analysis"
            ? "السؤال لا يتضمن جزءاً صريحاً لتحليل المدخلات والمخرجات والمعالجة."
            : stage === "algorithm"
              ? "السؤال لا يتضمن جزءاً صريحاً لكتابة الخوارزمية."
              : "السؤال لا يتضمن جزءاً صريحاً لرسم مخطط سير العمليات.",
          path,
        ));
      }
    }
    for (const node of nodes) {
      if (!Number.isInteger(node.marks) || node.marks < 1) {
        findings.push(finding(
          "FAIL",
          "markingQuality",
          "practical_stage_without_marks",
          "كل مرحلة من مراحل السيناريو العملي تحتاج علامات موجبة.",
          node.path,
        ));
      }
      stageMarks[node.stage] += node.marks;
    }
  };

  for (const [sectionIndex, section] of response.sections.entries()) {
    for (const [questionIndex, question] of (section.questions ?? []).entries()) {
      visitQuestion(question, `sections[${sectionIndex}].questions[${questionIndex}]`);
    }
  }
  for (const [questionIndex, question] of (response.questions ?? []).entries()) {
    visitQuestion(question, `questions[${questionIndex}]`);
  }

  if(blueprint.documentType==='monthly_exam'&&questionCount!==4)findings.push(finding('FAIL','markingQuality','practical_question_count','الاختبار الشهري يتطلب أربعة أسئلة رئيسية فقط.','sections'));
  if (questionCount > 0) {
    const total = stageMarks.analysis + stageMarks.algorithm + stageMarks.flowchart;
    for (const stage of stageOrder) {
      const share = total > 0 ? stageMarks[stage] / total : 0;
      if (share < 0.1) {
        findings.push(finding(
          "FAIL",
          "markingQuality",
          `practical_${stage}_marks_low`,
          `علامات مرحلة ${stage} أقل من ١٠٪ من علامات الاختبار؛ وزّع العلامات على التحليل والخوارزمية والمخطط.`,
          "sections",
        ));
      } else if (share > 0.6) {
        findings.push(finding(
          "FAIL",
          "markingQuality",
          `practical_${stage}_marks_high`,
          `علامات مرحلة ${stage} تتجاوز ٦٠٪ من الاختبار؛ وازن المراحل الثلاث.`,
          "sections",
        ));
      }
    }
  }
  return findings;
}
