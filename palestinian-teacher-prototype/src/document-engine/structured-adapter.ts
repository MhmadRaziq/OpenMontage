import {extractExerciseItems} from '../assessment-generation/compiler/compileAssessmentPrompt.ts';
import type { GeneratedAssessmentResponse, GeneratedItem, GeneratedPart, GeneratedQuestion, GeneratedRubric, GeneratedSection } from "../assessment-generation/validators/qualityTypes.ts";
import { buildEvidenceCatalog, evidenceKindOf, packsOf, type GroundingSet } from "../assessment-generation/evidence-refs.ts";
import { resolveVisualReference } from "../assessment-generation/visual-refs.ts";
import type { Question, QuestionType, Section } from "../types.ts";
import { structuredComparisonOf } from "./comparison.ts";

export const structuredResponseAdapterVersion = "assessment-response-adapter-v2.1" as const;

const legacyTypeByQuestionType = new Map<string, QuestionType>([
  ["mcq", "mcq"], ["true_false", "true_false"], ["short", "short"], ["short_answer", "short"],
  ["fill_blank", "short"], ["definition", "short"], ["explanation", "short"], ["calculation", "problem"],
  ["word_problem", "problem"], ["multi_step_calculation", "problem"], ["comparison", "short"],
  ["diagram", "short"], ["image", "short"], ["labeling", "short"],
  ["practical_scenario", "problem"],
]);

type AdaptedNode = {
  id: string;
  prompt: string;
  problemStatement?: string;
  parts?:Question["parts"];
  marks: number;
  options: string[];
  expectedAnswer?: string;
  rubric?: GeneratedRubric | null;
  evidenceRefs: string[];
  questionType?: string;
  cognitiveLevel?: string;
  difficulty?: string;
  visualRef?: string | null;
  comparisonSubjects?: string[] | null;
  comparisonDimensions?: string[] | null;
  items?: Question["items"];
  practicalReference?:GeneratedQuestion["practicalReference"];
};

function rubricText(rubric: GeneratedRubric | null | undefined): string {
  if (!rubric) return "";
  if (typeof rubric === "string") return rubric;
  return rubric.map((point) => `${point.point} (${point.marks})`).join("؛ ");
}

function pagesForRefs(refs: string[], catalog: ReturnType<typeof buildEvidenceCatalog>) {
  const pages = new Set<number>();
  for (const ref of refs) {
    for (const page of catalog.get(ref)?.pages ?? []) pages.add(page);
  }
  return [...pages].sort((a, b) => a - b).map((page) => ({ page }));
}

function toNode(
  item: GeneratedItem | GeneratedPart | GeneratedQuestion,
  inherited: { questionType?: string; cognitiveLevel?: string; difficulty?: string; visualRef?: string | null },
): AdaptedNode {
  const visualRef = item.visualRef ?? inherited.visualRef;
  const comparison = structuredComparisonOf(item);
  return {
    id: item.id,
    prompt: item.prompt ?? "",
    problemStatement: item.problemStatement ?? undefined,
    marks: item.marks,
    options: "options" in item && item.options ? item.options.slice(0, 4) : [],
    expectedAnswer: item.expectedAnswer ?? ("answer" in item ? item.answer : undefined),
    rubric: item.rubric,
    evidenceRefs: item.evidenceRefs ?? [],
    questionType: "questionType" in item ? item.questionType ?? inherited.questionType : inherited.questionType,
    cognitiveLevel: item.cognitiveLevel ?? inherited.cognitiveLevel,
    difficulty: item.difficulty ?? inherited.difficulty,
    visualRef,
    comparisonSubjects: comparison?.comparisonSubjects ?? null,
    comparisonDimensions: comparison?.comparisonDimensions ?? null,
    practicalReference:"practicalReference" in item?item.practicalReference:undefined,
  };
}

function practicalAnswer(reference:AdaptedNode["practicalReference"],fallback?:string,rubric?:GeneratedItem["rubric"]|null){
 if(!reference)return fallback?.trim()??"";
 const rubricText=Array.isArray(rubric)?rubric.map(point=>`• ${point.point} (${point.marks} علامات)`).join("\n"):typeof rubric==="string"?rubric:"";
 return [`حل نموذجي مقترح — Kotlin:\n${reference.code}`,reference.explanation?`شرح الحل المقترح: ${reference.explanation}`:"",
   `حالات اختبار مقترحة — نواتج متوقعة:\n${reference.testCases.map((test,i)=>`حالة ${i+1} — المدخل: ${test.input||'دون إدخال'} — الناتج المتوقع: ${test.expectedOutput}`).join("\n")}`,
   rubricText?`سلم التصحيح والائتمان الجزئي:\n${rubricText}`:""].filter(Boolean).join("\n\n");
}

function itemToQuestionItem(item: GeneratedItem, index: number): NonNullable<Question["items"]>[number] {
  const comparison = structuredComparisonOf(item);
  return {
    id: item.id || `item-${index + 1}`,
    label: `${index + 1})`,
    prompt: item.prompt,
    marks: item.marks,
    answer: item.expectedAnswer ?? item.answer ?? "",
    rubric: rubricText(item.rubric),
    ...(comparison ? { comparison } : {}),
  };
}

function nodesForQuestion(question: GeneratedQuestion, worksheet: boolean): AdaptedNode[] {
  const inherited = {
    questionType: question.questionType ?? question.kind,
    cognitiveLevel: question.cognitiveLevel,
    difficulty: question.difficulty,
    visualRef: question.visualRef,
  };
  if(inherited.questionType==='practical_scenario'){
    return [{...toNode(question,inherited),parts:(question.parts??[]).map((part,index)=>({id:part.id,label:['أ','ب','ج'][index]??String(index+1),prompt:part.prompt??'',marks:part.marks,answer:part.expectedAnswer??'',rubric:rubricText(part.rubric),sourceEvidence:part.evidenceRefs??[],sources:[]}))}];
  }
  if (inherited.questionType === "diagram" || inherited.visualRef) {
    if (worksheet && question.items?.length) {
      const id = question.items.length === 1 ? question.items[0].id || question.id : question.id;
      return [{
        ...toNode(question, { ...inherited, questionType: "diagram" }),
        id,
        evidenceRefs: [...new Set([...(question.evidenceRefs ?? []), ...question.items.flatMap(item => item.evidenceRefs ?? [])])],
        items: question.items.map((item, index) => ({
          ...itemToQuestionItem(item, index),
          id: item.id && item.id !== id ? item.id : `${id}-part-${index + 1}`,
        })),
      }];
    }
    const items = question.items?.length ? question.items : [question];
    return items.map((item, index) => ({
      ...toNode(item, { ...inherited, questionType: "diagram", visualRef: inherited.visualRef }),
      items: question.items?.length ? question.items.map((entry, itemIndex) => itemToQuestionItem(entry, itemIndex)) : undefined,
      id: item.id || `${question.id}-item-${index + 1}`,
    }));
  }
  if (question.items?.length) {
    return question.items.map((item) => toNode(item, inherited));
  }
  if (question.parts?.length) {
    return question.parts.flatMap((part) => {
      const partInherited = { ...inherited, questionType: part.questionType ?? inherited.questionType };
      if (part.items?.length) return part.items.map((item) => toNode(item, partInherited));
      return [toNode(part, partInherited)];
    });
  }
  return [toNode(question, inherited)];
}

function nodesForSection(section: GeneratedSection, worksheet: boolean): AdaptedNode[] {
  const nodes: AdaptedNode[] = [];
  for (const child of section.sections ?? []) nodes.push(...nodesForSection(child, worksheet));
  for (const question of section.questions ?? []) nodes.push(...nodesForQuestion(question, worksheet));
  return nodes;
}

/** Derives the owning lesson of a question from its evidence ref prefix (`<lessonId>:...`). */
function lessonIdForRefs(refs: readonly string[], set: GroundingSet, fallback: string): string {
  const lessonIds = packsOf(set).map((pack) => pack.lessonId);
  for (const ref of refs) {
    const match = lessonIds.find((lessonId) => ref.startsWith(`${lessonId}:`));
    if (match) return match;
  }
  return fallback;
}

/**
 * Preserves the validated section hierarchy and grounded visual references in
 * the flat Artifact shape used by the live teacher/student worksheet renderer.
 * Internal refs remain for validation only; the renderer never prints them.
 * Accepts a single pack or the full multi-lesson grounding set; each question
 * keeps the lesson id of its own evidence refs.
 */
export function adaptGeneratedAssessmentToArtifact(response: GeneratedAssessmentResponse, set: GroundingSet, options: {
  title: string;
  instructions: string;
  lessonId: string;
}) {
  const catalog = buildEvidenceCatalog(set);
  const printed = new Map<number, number | undefined>(
    packsOf(set).flatMap((pack) => pack.physicalPages.map((page, index) => [page, pack.printedPages?.[index] ?? undefined] as const)),
  );
  const worksheet = response.metadata?.documentType === "worksheet";
  const questions: Question[] = [];
  const sections: Section[] = response.sections.map((section, sectionIndex) => {
    const nodes = nodesForSection(section, worksheet);
    const questionIds: string[] = [];
    for (const node of nodes) {
      const refs = [...new Set(node.evidenceRefs)];
      const sources = pagesForRefs(refs, catalog).map((source) => ({ ...source, printedPage: printed.get(source.page) }));
      const resolvedVisual = resolveVisualReference(node.visualRef, set);
      const isVisual = node.questionType === "diagram" || Boolean(resolvedVisual) ||
        (node.evidenceRefs ?? []).some((ref) => evidenceKindOf(ref) === "figure" || evidenceKindOf(ref) === "table");
      const id = node.id || `assessment-item-${questions.length + 1}`;
      const comparison = structuredComparisonOf(node);
      questionIds.push(id);
      questions.push({
        id,
        type: legacyTypeByQuestionType.get(node.questionType ?? "") ?? "short",
        sourceLessonId: lessonIdForRefs(refs, set, options.lessonId),
        prompt: node.prompt,
        problemStatement: node.problemStatement,
        parts:node.parts?.map(part=>({...part,sources:pagesForRefs(part.sourceEvidence,catalog)})),
        sourceExercise:node.questionType==='practical_scenario'?packsOf(set).flatMap(p=>extractExerciseItems(p)).filter(e=>refs.includes(e.conceptRef)).map(e=>({id:e.id,lessonId:e.lessonId,conceptRef:e.conceptRef,sourcePages:e.sourcePages}))[0]:undefined,
        expression: undefined,
        options: legacyTypeByQuestionType.get(node.questionType ?? "") === "mcq" ? node.options.slice(0, 4) : [],
        answer: practicalAnswer(node.practicalReference,node.expectedAnswer,node.rubric),
        ...(node.practicalReference?{practicalReference:node.practicalReference,answerSpaceHint:"مساحة كافية لكتابة برنامج Kotlin كاملاً واختباره."}:{}),
        marks: node.marks,
        rubric: rubricText(node.rubric),
        sources,
        sourceEvidence: refs,
        answerEvidence: refs,
        requiresVisualContext: isVisual,
        visualRef: resolvedVisual?.ref,
        visualCaption: resolvedVisual?.captionAr,
        questionType: node.questionType,
        cognitiveLevel: node.cognitiveLevel,
        items: node.items,
        ...(comparison ? { comparison } : {}),
        activitySectionId: section.id || `assessment-section-${sectionIndex + 1}`,
      });
    }
    return {
      id: section.id || `assessment-section-${sectionIndex + 1}`,
      type: "worksheet",
      title: section.title ?? `نشاط ${sectionIndex + 1}`,
      purpose: section.purpose ?? "",
      text: "",
      questionIds,
      sourceEvidence: section.evidenceRefs ?? [],
      sources: pagesForRefs(section.evidenceRefs ?? [], catalog).map((source) => ({ ...source, printedPage: printed.get(source.page) })),
    };
  });
  for (const question of response.questions ?? []) {
    for (const node of nodesForQuestion(question, worksheet)) {
      const refs = [...new Set(node.evidenceRefs)];
      const comparison = structuredComparisonOf(node);
      questions.push({
        id: node.id || `assessment-item-${questions.length + 1}`,
        type: legacyTypeByQuestionType.get(node.questionType ?? "") ?? "short",
        sourceLessonId: lessonIdForRefs(refs, set, options.lessonId),
        prompt: node.prompt,
        problemStatement: node.problemStatement,
        parts:node.parts?.map(part=>({...part,sources:pagesForRefs(part.sourceEvidence,catalog)})),
        sourceExercise:node.questionType==='practical_scenario'?packsOf(set).flatMap(p=>extractExerciseItems(p)).filter(e=>refs.includes(e.conceptRef)).map(e=>({id:e.id,lessonId:e.lessonId,conceptRef:e.conceptRef,sourcePages:e.sourcePages}))[0]:undefined,
        options: legacyTypeByQuestionType.get(node.questionType ?? "") === "mcq" ? node.options.slice(0, 4) : [],
        answer: practicalAnswer(node.practicalReference,node.expectedAnswer,node.rubric),
        ...(node.practicalReference?{practicalReference:node.practicalReference,answerSpaceHint:"مساحة كافية لكتابة برنامج Kotlin كاملاً واختباره."}:{}),
        marks: node.marks,
        rubric: rubricText(node.rubric),
        sources: pagesForRefs(refs, catalog).map((source) => ({ ...source, printedPage: printed.get(source.page) })),
        sourceEvidence: refs,
        answerEvidence: refs,
        requiresVisualContext: node.questionType === "diagram" || Boolean(resolveVisualReference(node.visualRef, set)),
        visualRef: resolveVisualReference(node.visualRef, set)?.ref,
        visualCaption: resolveVisualReference(node.visualRef, set)?.captionAr,
        questionType: node.questionType,
        cognitiveLevel: node.cognitiveLevel,
        items: node.items,
        ...(comparison ? { comparison } : {}),
      });
    }
  }
  return { title: options.title, instructions: options.instructions, questions, sections };
}
