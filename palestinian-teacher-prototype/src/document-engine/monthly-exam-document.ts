import { buildEvidenceCatalog, packsOf, type GroundingSet } from "../assessment-generation/evidence-refs.ts";
import type {
  GeneratedAssessmentResponse,
  GeneratedItem,
  GeneratedPart,
  GeneratedQuestion,
  GeneratedRubric,
  GeneratedSection,
} from "../assessment-generation/validators/qualityTypes.ts";
import { resolveVisualReference } from "../assessment-generation/visual-refs.ts";
import { structuredComparisonOf } from "./comparison.ts";
import { arabicDigits, computeAssessmentMarks, marksPhrase, validateAssessmentDocument } from "./marks.ts";
import type {
  AssessmentDocument,
  AssessmentItem,
  AssessmentPart,
  AssessmentQuestion,
  AssessmentSection,
  AssessmentTeacherProfile,
  QuestionKind,
  SourceReference,
} from "./types.ts";
import { resolveAssessmentVisualResource } from "./visual-resource.ts";

export const monthlyExamDocumentVersion = "monthly-exam-document-v1" as const;

const arabicLetters = ["أ", "ب", "ج", "د", "ه", "و", "ز", "ح"];
const arabicOrdinals = ["الأول", "الثاني", "الثالث", "الرابع", "الخامس"];

export type MonthlyExamReconciliation = {
  totalMarks: number;
  sections: {
    id: string;
    marks: number;
    questions: {
      id: string;
      marks: number;
      parts: { id: string; marks: number; items: number; rubricMarks: number | null }[];
    }[];
  }[];
};

const kindByQuestionType = new Map<string, QuestionKind>([
  ["mcq", "mcq"],
  ["true_false", "true_false"],
  ["matching", "matching"],
  ["short_answer", "short_answer"],
  ["definition", "short_answer"],
  ["fill_blank", "short_answer"],
  ["explanation", "explanation"],
  ["comparison", "comparison"],
  ["calculation", "calculation"],
  ["word_problem", "calculation"],
  ["multi_step_calculation", "calculation"],
  ["procedure", "short_answer"],
  ["experiment", "short_answer"],
  ["diagram", "image"],
  ["diagram_interpretation", "image"],
  ["image", "image"],
  ["labeling", "image"],
  ["table", "table"],
]);

function fail(message: string): never {
  throw new Error(`Monthly exam reconciliation failed: ${message}`);
}

function cleanUnitLabel(label: string | undefined): string | undefined {
  const cleaned = label?.replace(/^الوحدة\s+\S+\s*:\s*/u, "").trim();
  return cleaned || undefined;
}

function rubricTotal(rubric: GeneratedRubric | null | undefined): number | null {
  if (!Array.isArray(rubric)) return null;
  return rubric.reduce((total, point) => total + point.marks, 0);
}

function assertEquation(label: string, expected: number, actual: number): void {
  if (expected !== actual) fail(`${label}: declared ${marksPhrase(expected)} but children reconcile to ${marksPhrase(actual)}`);
}

function assertRubric(label: string, marks: number, rubric: GeneratedRubric | null | undefined): number | null {
  const total = rubricTotal(rubric);
  if (total !== null) assertEquation(`${label} rubric`, marks, total);
  return total;
}

/**
 * Exact offline reconciliation for every section, question, part, item and
 * rubric. It runs before any document is built or rendered.
 */
export function reconcileMonthlyExamResponse(response: GeneratedAssessmentResponse): MonthlyExamReconciliation {
  const sections = response.sections.map((section, sectionIndex) => {
    let sectionChildren = 0;
    const questions = (section.questions ?? []).map((question, questionIndex) => {
      const questionPath = `sections[${sectionIndex}].questions[${questionIndex}]`;
      let questionChildren = 0;
      const parts = (question.parts ?? []).map((part, partIndex) => {
        const partPath = `${questionPath}.parts[${partIndex}]`;
        const items = part.items ?? [];
        const itemTotal = items.reduce((total, item) => total + item.marks, 0);
        if (items.length) assertEquation(partPath, part.marks, itemTotal);
        for (const [itemIndex, item] of items.entries()) {
          assertRubric(`${partPath}.items[${itemIndex}]`, item.marks, item.rubric);
        }
        const rubricMarks = assertRubric(partPath, part.marks, part.rubric);
        questionChildren += part.marks;
        return { id: part.id, marks: part.marks, items: items.length, rubricMarks };
      });
      if (parts.length) {
        assertEquation(questionPath, question.marks, questionChildren);
      } else {
        const items = question.items ?? [];
        if (items.length) {
          const itemTotal = items.reduce((total, item) => total + item.marks, 0);
          assertEquation(questionPath, question.marks, itemTotal);
          for (const [itemIndex, item] of items.entries()) {
            assertRubric(`${questionPath}.items[${itemIndex}]`, item.marks, item.rubric);
          }
        } else {
          assertRubric(questionPath, question.marks, question.rubric);
        }
      }
      sectionChildren += question.marks;
      return { id: question.id, marks: question.marks, parts };
    });
    if (questions.length) assertEquation(`sections[${sectionIndex}]`, section.marks ?? 0, sectionChildren);
    return { id: section.id, marks: section.marks ?? 0, questions };
  });
  const totalMarks = sections.reduce((total, section) => total + section.marks, 0);
  const declared = response.metadata?.totalMarks;
  if (declared === undefined) fail("metadata.totalMarks is missing");
  assertEquation("response total", declared, totalMarks);
  return { totalMarks, sections };
}

function rubricText(rubric: GeneratedRubric | null | undefined): string | undefined {
  if (typeof rubric === "string") return rubric.trim() || undefined;
  if (!Array.isArray(rubric)) return undefined;
  return rubric.map((point) => `${point.point} (${marksPhrase(point.marks)})`).join("؛ ");
}

function questionKind(type: string | undefined): QuestionKind {
  return (type && kindByQuestionType.get(type)) || "short_answer";
}

function friendlySources(refs: string[], set: GroundingSet): SourceReference[] {
  const catalog = buildEvidenceCatalog(set);
  const printed = new Map<number, number | undefined>(
    packsOf(set).flatMap((pack) => pack.physicalPages.map((page, index) => [page, pack.printedPages?.[index] ?? undefined] as const)),
  );
  const pages = new Set<number>();
  for (const ref of refs) {
    for (const page of catalog.get(ref)?.pages ?? []) pages.add(page);
  }
  return [...pages].sort((left, right) => left - right).map((page) => ({
    id: `source-page-${page}`,
    label: `الكتاب المدرسي، ص ${arabicDigits(printed.get(page) ?? page)}`,
  }));
}

function visualFor(
  question: GeneratedQuestion,
  set: GroundingSet,
): Pick<AssessmentQuestion, "visualRef" | "visualCaption" | "visualResource"> {
  const candidates = [
    question.visualRef,
    ...(question.parts ?? []).flatMap((part) => [
      part.visualRef,
      ...(part.items ?? []).map((item) => item.visualRef),
    ]),
    ...(question.items ?? []).map((item) => item.visualRef),
  ];
  for (const candidate of candidates) {
    const resolved = resolveVisualReference(candidate, set);
    if (!resolved) continue;
    const caption = resolved.captionAr || resolved.description;
    return {
      visualRef: resolved.ref,
      visualCaption: caption,
      visualResource: resolveAssessmentVisualResource({ visualRef: resolved.ref, visualCaption: caption }),
    };
  }
  return {};
}

function itemAnswer(item: GeneratedItem): string {
  return (item.expectedAnswer ?? item.answer ?? "").trim();
}

function rubricForItems(items: GeneratedItem[]): string | undefined {
  const texts = items.map((item) => rubricText(item.rubric)).filter((text): text is string => Boolean(text));
  return texts.length ? texts.join("؛ ") : undefined;
}

function buildItem(item: GeneratedItem, index: number): AssessmentItem {
  const comparison = structuredComparisonOf(item);
  return {
    id: item.id,
    label: `${arabicDigits(index + 1)})`,
    prompt: item.prompt,
    kind: questionKind(item.questionType ?? item.kind),
    marks: item.marks,
    options: item.options ?? undefined,
    answer: itemAnswer(item),
    ...(comparison ? { comparison } : {}),
  };
}

function comparisonForQuestion(question: GeneratedQuestion) {
  const candidates: (GeneratedQuestion | GeneratedPart | GeneratedItem)[] = [
    question,
    ...(question.parts ?? []),
    ...(question.parts ?? []).flatMap((part) => part.items ?? []),
    ...(question.items ?? []),
  ];
  for (const candidate of candidates) {
    const comparison = structuredComparisonOf(candidate);
    if (comparison) return comparison;
  }
  return undefined;
}

function buildPart(part: GeneratedPart, index: number): AssessmentPart {
  const items = (part.items ?? []).map((item, itemIndex) => buildItem(item, itemIndex));
  const expectedAnswers = (part.items ?? []).map(itemAnswer).filter(Boolean);
  const answer = (part.expectedAnswer ?? "").trim() || expectedAnswers.join("؛ ");
  const rubric = rubricText(part.rubric) ?? rubricForItems(part.items ?? []);
  return {
    id: part.id,
    label: `${arabicLetters[index] ?? arabicDigits(index + 1)})`,
    marks: part.marks,
    ...(part.prompt ? { prompt: part.prompt } : {}),
    ...(answer ? { answer } : {}),
    ...(rubric ? { rubric } : {}),
    ...(items.length ? { items } : {}),
  };
}

function buildQuestion(question: GeneratedQuestion, set: GroundingSet): AssessmentQuestion {
  const parts = question.parts?.length
    ? question.parts.map((part, index) => buildPart(part, index))
    : [buildPart({
      id: question.id,
      prompt: question.prompt,
    problemStatement:question.problemStatement??undefined,
      marks: question.marks,
      expectedAnswer: question.expectedAnswer ?? question.answer ?? null,
      rubric: question.rubric ?? null,
      evidenceRefs: question.evidenceRefs ?? [],
      items: question.items ?? [],
    }, 0)];
  const comparison = comparisonForQuestion(question);
  const result: AssessmentQuestion = {
    id: question.id,
    kind: questionKind(question.questionType ?? question.kind),
    label: "",
    prompt: question.prompt,
    problemStatement:question.problemStatement??undefined,
    marks: question.marks,
    options: question.options ?? undefined,
    questionType: question.questionType ?? question.kind,
    parts,
    ...(comparison ? { comparison } : {}),
    ...visualFor(question, set),
  };
  result.answerSpaceHint = result.kind;
  return result;
}

function questionsForSection(section: GeneratedSection, set: GroundingSet): {
  questions: AssessmentQuestion[];
  sourceReferences: SourceReference[];
} {
  const questions: AssessmentQuestion[] = [];
  const sourceReferences: SourceReference[] = [];
  for (const question of section.questions ?? []) {
    const documentQuestion = buildQuestion(question, set);
    const refs = [
      ...(section.evidenceRefs ?? []),
      ...(question.evidenceRefs ?? []),
      ...(question.parts ?? []).flatMap((part) => [
        ...(part.evidenceRefs ?? []),
        ...(part.items ?? []).flatMap((item) => item.evidenceRefs ?? []),
      ]),
      ...(question.items ?? []).flatMap((item) => item.evidenceRefs ?? []),
    ];
    documentQuestion.sourceReferenceIds = friendlySources(refs, set).map((source) => source.id);
    for (const source of friendlySources(refs, set)) {
      if (!sourceReferences.some((entry) => entry.id === source.id)) sourceReferences.push(source);
    }
    questions.push(documentQuestion);
  }
  return { questions, sourceReferences };
}

export type MonthlyExamDocumentOptions = {
  response: GeneratedAssessmentResponse;
  /** Single lesson pack, or the full multi-lesson grounding set of a monthly exam. */
  groundingPack: GroundingSet;
  profile?: AssessmentTeacherProfile;
  day?: string;
  date?: string;
  section?: string;
  unitLabel?: string;
  instructions?: string[];
};

/** Builds the formal student/teacher document from a reconciled offline response. */
export function buildMonthlyExamDocument(options: MonthlyExamDocumentOptions): AssessmentDocument {
  const { response, groundingPack, profile = {} } = options;
  const reconciliation = reconcileMonthlyExamResponse(response);
  if (response.metadata?.documentType !== "monthly_exam") fail("metadata.documentType is not monthly_exam");
  if (response.metadata?.durationMinutes === undefined) fail("metadata.durationMinutes is missing");
  const primaryPack = packsOf(groundingPack)[0]!;
  const lessonId = response.metadata.sourceLessonIds?.[0] ?? primaryPack.lessonId;
  const lessonTitle = primaryPack.lessonTitle;
  const sections: AssessmentSection[] = [];
  const sourceReferences: SourceReference[] = [];

  response.sections.forEach((section, index) => {
    const built = questionsForSection(section, groundingPack);
    const title = /^السؤال/iu.test(section.title ?? "")
      ? section.title!
      : `السؤال ${arabicOrdinals[index] ?? arabicDigits(index + 1)}: ${section.title ?? "أجب عما يأتي."}`;
    sections.push({
      id: section.id,
      title,
      marks: section.marks,
      questions: built.questions,
    });
    for (const source of built.sourceReferences) {
      if (!sourceReferences.some((entry) => entry.id === source.id)) sourceReferences.push(source);
    }
  });

  const document: AssessmentDocument = {
    id: `monthly-exam-${lessonId}`,
    template: "monthly_exam",
    metadata: {
      title: response.metadata.title || `اختبار شهري: ${lessonTitle}`,
      totalMarks: reconciliation.totalMarks,
      sourceLessonIds: response.metadata.sourceLessonIds ?? [lessonId],
    },
    header: {
      kind: "exam",
      examTypeLabel: "اختبار شهري",
      subject: "العلوم والحياة",
      grade: "الصف الثامن الأساسي",
      semester: "الفصل الدراسي الأول",
      academicYear: profile.academicYear,
      section: options.section ?? profile.defaultClassSection,
      unit: cleanUnitLabel(options.unitLabel ?? (primaryPack.unitId ? "الوحدة الأولى: الخلية والحياة" : undefined)),
      lesson: cleanUnitLabel(lessonTitle),
      day: options.day,
      date: options.date,
      duration: `${arabicDigits(response.metadata.durationMinutes)} دقيقة`,
    },
    instructions: options.instructions ?? [
      "أجب عن جميع الأسئلة.",
      "اكتب إجابتك في المساحة المخصصة بخط واضح.",
    ],
    sections,
    sourceReferences,
  };
  validateAssessmentDocument(document);
  if (computeAssessmentMarks(document) !== reconciliation.totalMarks) fail("document totals diverged from response totals");
  return document;
}
