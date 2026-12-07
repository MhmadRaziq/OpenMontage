import type { AssessmentDocument, AssessmentItem, AssessmentPart, AssessmentQuestion, AssessmentSection } from "./types.ts";

const arabicDigitsMap: Record<string, string> = {
  "0": "٠", "1": "١", "2": "٢", "3": "٣", "4": "٤",
  "5": "٥", "6": "٦", "7": "٧", "8": "٨", "9": "٩",
};

export function arabicDigits(value: number | string): string {
  return String(value).replace(/[0-9]/g, (digit) => arabicDigitsMap[digit]!);
}

/**
 * Latin digits for numeric/data-entry surfaces (steppers, totals,
 * configuration summaries) where editing precision matters.
 * Arabic-Indic digits remain the convention for prose and counts
 * rendered as language content (see arabicDigits).
 */
export function latinDigits(value: number | string): string {
  return String(value);
}

export function marksNoun(marks: number): string {
  if (marks === 1) return "علامة";
  if (marks === 2) return "علامتان";
  if (marks <= 10) return "علامات";
  return "علامة";
}

export function marksPhrase(marks: number): string {
  return `${arabicDigits(marks)} ${marksNoun(marks)}`;
}

export function questionCountPhrase(count: number): string {
  const value = arabicDigits(count);
  if (count === 1) return `${value} سؤالًا واحدًا`;
  if (count === 2) return `${value} سؤالين`;
  if (count <= 10) return `${value} أسئلة`;
  return `${value} سؤالًا`;
}

function requiredMarks(value: number | undefined, path: string): number {
  if (!Number.isInteger(value) || value === undefined || value < 0) {
    throw new Error(`Missing or invalid marks at ${path}`);
  }
  return value;
}

function sum(values: number[]): number {
  return values.reduce((total, value) => total + value, 0);
}

export function itemMarks(item: AssessmentItem): number {
  return requiredMarks(item.marks, `item:${item.id}`);
}

export function partMarks(part: AssessmentPart): number {
  if (part.items?.length) return sum(part.items.map(itemMarks));
  return requiredMarks(part.marks, `part:${part.id}`);
}

export function questionMarks(question: AssessmentQuestion): number {
  if (question.parts?.length) return sum(question.parts.map(partMarks));
  return requiredMarks(question.marks, `question:${question.id}`);
}

export function sectionMarks(section: AssessmentSection): number {
  const children = [
    ...(section.sections ?? []).map(sectionMarks),
    ...(section.questions ?? []).map(questionMarks),
  ];
  if (children.length) return sum(children);
  return requiredMarks(section.marks, `section:${section.id}`);
}

export function safeMarks(value: () => number): string | undefined {
  try { return marksPhrase(value()); }
  catch { return undefined; }
}

export function countDocumentQuestions(document: AssessmentDocument): number {
  function countSection(section: AssessmentSection): number {
    return (section.questions?.length ?? 0) + (section.sections ?? []).reduce((total, child) => total + countSection(child), 0);
  }
  return document.sections.reduce((total, section) => total + countSection(section), 0) + (document.questions?.length ?? 0);
}

/** Major questions are the document's top-level sections, or loose top-level questions for flat artifacts. */
export function countDocumentMajorQuestions(document: AssessmentDocument): number {
  if (document.sections.length) return document.sections.length;
  return document.questions?.length ?? 0;
}

function countQuestionAssessableItems(question: AssessmentQuestion): number {
  if (question.parts?.length) {
    return question.parts.reduce(
      (total, part) => total + Math.max(1, part.items?.length ?? 0),
      0,
    );
  }
  return Math.max(1, question.items?.length ?? 0);
}

function countSectionAssessableItems(section: AssessmentSection): number {
  return (section.questions ?? []).reduce(
    (total, question) => total + countQuestionAssessableItems(question),
    0,
  ) + (section.sections ?? []).reduce((total, child) => total + countSectionAssessableItems(child), 0);
}

export function countDocumentAssessableItems(document: AssessmentDocument): number {
  return document.sections.reduce(
    (total, section) => total + countSectionAssessableItems(section),
    0,
  ) + (document.questions ?? []).reduce(
    (total, question) => total + countQuestionAssessableItems(question),
    0,
  );
}

export function computeAssessmentMarks(document: AssessmentDocument): number {
  const children = [
    ...document.sections.map(sectionMarks),
    ...(document.questions ?? []).map(questionMarks),
  ];
  return sum(children);
}

export function validateAssessmentDocument(document: AssessmentDocument): number {
  const computed = computeAssessmentMarks(document);
  if (document.metadata.totalMarks !== undefined && document.metadata.totalMarks !== computed) {
    throw new Error(`AssessmentDocument totalMarks mismatch: declared ${document.metadata.totalMarks}, computed ${computed}`);
  }
  return computed;
}
