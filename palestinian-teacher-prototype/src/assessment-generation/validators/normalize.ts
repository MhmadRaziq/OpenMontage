import { normalizeArabicText } from "../evidence-refs.ts";
import type {
  GeneratedAssessmentResponse,
  GeneratedPart,
  GeneratedQuestion,
  GeneratedRubric,
  GeneratedSection,
  QualityFinding,
  QualitySeverity,
  RubricPoint,
} from "./qualityTypes.ts";

export type AssessableNode = {
  id: string;
  path: string;
  kind: string;
  prompt: string;
  marks: number;
  options: string[];
  expectedAnswer?: string;
  rubric?: GeneratedRubric | null;
  evidenceRefs: string[];
  cognitiveLevel?: string;
  difficulty?: string;
};

const severityOrder: Record<QualitySeverity, number> = { FAIL: 0, WARNING: 1, PASS: 2 };

export function sortFindings(findings: QualityFinding[]): QualityFinding[] {
  return findings.sort((a, b) => severityOrder[a.severity] - severityOrder[b.severity] || a.code.localeCompare(b.code));
}

export function finding(
  severity: QualitySeverity,
  category: QualityFinding["category"],
  code: string,
  message: string,
  path?: string,
): QualityFinding {
  return path ? { severity, category, code, message, path } : { severity, category, code, message };
}

export function expectedAnswerOf(item: { expectedAnswer?: string | null; answer?: string }): string | undefined {
  return item.expectedAnswer ?? item.answer;
}

export function effectiveKind(item: { kind?: string; questionType?: string }): string {
  return item.questionType ?? item.kind ?? "unknown";
}

function toNode(
  item: GeneratedQuestion | GeneratedPart,
  path: string,
  fallbackKind: string,
): AssessableNode {
  const question = item as GeneratedQuestion;
  return {
    id: item.id,
    path,
    kind: effectiveKind(item) === "unknown" ? fallbackKind : effectiveKind(item),
    prompt: question.prompt ?? "",
    marks: item.marks,
    options: question.options ?? [],
    expectedAnswer: expectedAnswerOf(item),
    rubric: item.rubric,
    evidenceRefs: item.evidenceRefs ?? [],
    cognitiveLevel: item.cognitiveLevel,
    difficulty: item.difficulty,
  };
}

export function collectAssessableNodes(response: GeneratedAssessmentResponse): AssessableNode[] {
  const nodes: AssessableNode[] = [];
  const visitQuestion = (question: GeneratedQuestion, path: string) => {
    if (question.items?.length) {
      question.items.forEach((item, index) => {
        nodes.push(toNode({ ...item, questionType: item.questionType ?? question.questionType ?? question.kind, cognitiveLevel: item.cognitiveLevel ?? question.cognitiveLevel }, `${path}.items[${index}]`, effectiveKind(question)));
      });
      return;
    }
    if (question.parts?.length) {
      question.parts.forEach((part, index) => {
        const partPath = `${path}.parts[${index}]`;
        if (part.items?.length) {
          part.items.forEach((item, itemIndex) => {
            nodes.push(toNode({ ...item, questionType: item.questionType ?? part.questionType ?? question.questionType ?? question.kind, cognitiveLevel: item.cognitiveLevel ?? part.cognitiveLevel ?? question.cognitiveLevel }, `${partPath}.items[${itemIndex}]`, effectiveKind(part)));
          });
          return;
        }
        nodes.push(toNode({ ...part, questionType: part.questionType ?? question.questionType ?? question.kind, cognitiveLevel: part.cognitiveLevel ?? question.cognitiveLevel }, partPath, effectiveKind(question)));
      });
      return;
    }
    nodes.push(toNode(question, path, effectiveKind(question)));
  };
  const visitSection = (section: GeneratedSection, path: string) => {
    for (const child of section.sections ?? []) visitSection(child, `${path}.sections[${(section.sections ?? []).indexOf(child)}]`);
    for (const [index, question] of (section.questions ?? []).entries()) visitQuestion(question, `${path}.questions[${index}]`);
  };
  for (const [index, section] of response.sections.entries()) visitSection(section, `sections[${index}]`);
  for (const [index, question] of (response.questions ?? []).entries()) visitQuestion(question, `questions[${index}]`);
  return nodes;
}

const legacyMarkWords: { pattern: RegExp; marks: number }[] = [
  { pattern: /علامتان|درجتان|اثنتان|٢/gu, marks: 2 },
  { pattern: /ثلاث|ثلاثة|٣/gu, marks: 3 },
  { pattern: /أربع|أربعة|٤/gu, marks: 4 },
  { pattern: /خمس|خمسة|٥/gu, marks: 5 },
];

export function normalizeRubric(rubric: GeneratedRubric | null | undefined): { points: RubricPoint[]; total: number | null; isLegacyText: boolean } {
  if (!rubric) return { points: [], total: null, isLegacyText: false };
  if (Array.isArray(rubric)) {
    return { points: rubric, total: rubric.reduce((sum, point) => sum + point.marks, 0), isLegacyText: false };
  }
  let count = 0;
  let text = rubric;
  for (const entry of legacyMarkWords) {
    const matches = text.match(entry.pattern);
    if (matches?.length) {
      count += matches.length * entry.marks;
      text = text.replace(entry.pattern, " ");
    }
  }
  const singularMatches = text.match(/علامة|درجة|درج/gu)?.length ?? 0;
  count += singularMatches;
  const digits = rubric.match(/[٠-٩0-9]+/gu) ?? [];
  if (!count && digits.length) {
    count = digits.reduce((sum, digit) => sum + Number(digit.replace(/[٠-٩]/gu, (value) => String("٠١٢٣٤٥٦٧٨٩".indexOf(value)))), 0);
  }
  return { points: [], total: count || null, isLegacyText: true };
}

export function normalizeKey(value: string): string {
  return normalizeArabicText(value);
}

export function tokenSet(value: string): Set<string> {
  return new Set(normalizeArabicText(value).split(" ").filter((token) => token.length > 1));
}

export function jaccard(a: Set<string>, b: Set<string>): number {
  if (!a.size || !b.size) return 0;
  const intersection = [...a].filter((token) => b.has(token)).length;
  const union = new Set([...a, ...b]).size;
  return intersection / union;
}
