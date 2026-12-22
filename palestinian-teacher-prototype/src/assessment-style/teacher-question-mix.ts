import { cognitiveLevels, questionTypeLabelsAr } from "./blueprint.ts";
import type {
  AssessmentBlueprint,
  BlueprintCognitiveTarget,
  BlueprintQuestionType,
  BlueprintSection,
  CognitiveLevel,
  QuestionTypePreference,
} from "./types.ts";

/** The four question families the teacher creation tool exposes. */
export const teacherQuestionRowTypes = ["mcq", "true_false", "short", "problem"] as const;
export type TeacherQuestionRowType = (typeof teacherQuestionRowTypes)[number];

/** One teacher-selected family: its question count and the marks of each question. */
export type TeacherQuestionRow = { type: string; count: number; marks: number };

/** Question types each teacher row may emit, strongest match first. */
export const teacherRowQuestionTypes: Readonly<Record<TeacherQuestionRowType, readonly BlueprintQuestionType[]>> = {
  mcq: ["mcq"],
  true_false: ["true_false"],
  short: ["short_answer", "definition", "explanation", "comparison"],
  problem: ["calculation", "word_problem", "multi_step_calculation"],
};

type TeacherRowProfile = {
  titleAr: string;
  purposeAr: string;
  answerSpace: string;
  /** Relative cognitive spread inside the section; the section marks stay fixed. */
  cognitive: Partial<Record<CognitiveLevel, number>>;
};

/**
 * Pedagogical shape of every teacher row. A selected mix fixes the section
 * count, marks and question types; only the cognitive spread inside a section
 * is derived here, so honoring the teacher never re-allocates their total.
 */
const teacherRowProfiles: Readonly<Record<TeacherQuestionRowType, TeacherRowProfile>> = {
  mcq: {
    titleAr: "اختر الإجابة الصحيحة",
    purposeAr: "قياس التعرّف والفهم عبر خيارات متجانسة مستندة إلى المادة المصدرية.",
    answerSpace: "سطر واحد لكل سؤال.",
    cognitive: { knowledge: 3, understanding: 2 },
  },
  true_false: {
    titleAr: "ضع علامة (✓) أو (✗)",
    purposeAr: "الحكم على عبارات مصدرية بصحيح أو خطأ.",
    answerSpace: "سطر واحد.",
    cognitive: { knowledge: 2, understanding: 1 },
  },
  short: {
    titleAr: "أجب عن الأسئلة الآتية",
    purposeAr: "إجابات قصيرة وتعاريف وتعليل ومقارنة مستندة إلى الدليل المصدرى.",
    answerSpace: "أسطر للإجابة الكتابية.",
    cognitive: { understanding: 3, application: 2, analysis: 2 },
  },
  problem: {
    titleAr: "حل المسائل والتطبيقات",
    purposeAr: "تطبيق وحساب وتحليل كمّي في مواقف مصدرية متعددة الخطوات.",
    answerSpace: "مساحة عمل مع خطوات الحل.",
    cognitive: { application: 3, analysis: 2 },
  },
};

function allocateByWeights(total: number, weights: number[]): number[] {
  const result = weights.map(() => 0);
  const active = weights.flatMap((weight, index) => (weight > 0 ? [{ weight, index }] : []));
  if (!active.length || total <= 0) return result;
  const sum = active.reduce((accumulator, entry) => accumulator + entry.weight, 0);
  const raw = active.map((entry) => (total * entry.weight) / sum);
  const allocated = raw.map((value) => Math.floor(value));
  let remaining = total - allocated.reduce((accumulator, value) => accumulator + value, 0);
  const order = raw
    .map((value, position) => ({ position, fraction: value - Math.floor(value) }))
    .sort((left, right) => right.fraction - left.fraction || left.position - right.position);
  for (let cursor = 0; remaining > 0; cursor += 1, remaining -= 1) {
    const entry = active[order[cursor % order.length]!.position]!;
    result[entry.index]! += 1;
  }
  active.forEach((entry, position) => { result[entry.index]! += allocated[position]!; });
  return result;
}

export class TeacherQuestionMixError extends Error {
  override name = "TeacherQuestionMixError";
}

export function isTeacherQuestionRowType(value: string): value is TeacherQuestionRowType {
  return Object.hasOwn(teacherRowQuestionTypes, value);
}

/** Total marks implied by a teacher-selected mix. */
export function teacherQuestionMixTotal(rows: readonly TeacherQuestionRow[]): number {
  return rows.reduce((sum, row) => sum + row.count * row.marks, 0);
}

/**
 * A mix is authoritative only when every enabled row is usable and its marks
 * reconcile exactly with the requested total. Anything else falls back to the
 * document-type blueprint instead of silently changing the teacher's marks.
 */
export function isUsableTeacherQuestionMix(rows: readonly TeacherQuestionRow[], totalMarks: number): boolean {
  if (!rows.length || !Number.isInteger(totalMarks) || totalMarks <= 0) return false;
  if (!rows.every((row) => isTeacherQuestionRowType(row.type) &&
      Number.isInteger(row.count) && row.count > 0 &&
      Number.isInteger(row.marks) && row.marks > 0)) return false;
  return teacherQuestionMixTotal(rows) === totalMarks;
}

/**
 * Rebuilds the blueprint sections from the teacher's selected mix: one section
 * per enabled family, in the teacher's order, with the family's own count,
 * per-question marks and section total. Cognitive targets and question-type
 * preferences are re-derived from the same rows so every downstream gate reads
 * one consistent structure.
 */
export function reconcileBlueprintWithTeacherQuestionMix(
  blueprint: AssessmentBlueprint,
  rows: readonly TeacherQuestionRow[],
): AssessmentBlueprint {
  if (!isUsableTeacherQuestionMix(rows, blueprint.totalMarks))
    throw new TeacherQuestionMixError("Teacher question mix does not reconcile with the blueprint total marks.");
  const sections: BlueprintSection[] = rows.map((row, index) => {
    const type = row.type as TeacherQuestionRowType;
    const profile = teacherRowProfiles[type];
    const marks = row.count * row.marks;
    const allocated = allocateByWeights(marks, cognitiveLevels.map((level) => profile.cognitive[level] ?? 0));
    const cognitiveTargets: BlueprintCognitiveTarget[] = cognitiveLevels.map((level, position) => ({
      level,
      marks: allocated[position]!,
      share: marks > 0 ? Math.round((allocated[position]! / marks) * 1000) / 1000 : 0,
    }));
    const questionTypeTargets: QuestionTypePreference[] = teacherRowQuestionTypes[type].map((questionType, position) => ({
      type: questionType,
      labelAr: questionTypeLabelsAr[questionType] ?? questionType,
      weight: 1 / (position + 1),
    }));
    return {
      id: `exam-section-${index + 1}`,
      titleAr: profile.titleAr,
      purposeAr: profile.purposeAr,
      marks,
      cognitiveTargets,
      questionTypeTargets,
      subpartsAllowed: false,
      answerSpace: profile.answerSpace,
    };
  });
  const cognitiveTargets: BlueprintCognitiveTarget[] = cognitiveLevels.map((level) => {
    const marks = sections.reduce((sum, section) =>
      sum + (section.cognitiveTargets.find((target) => target.level === level)?.marks ?? 0), 0);
    return {
      level,
      marks,
      share: blueprint.totalMarks > 0 ? Math.round((marks / blueprint.totalMarks) * 1000) / 1000 : 0,
    };
  });
  const questionTypeTargets = new Map<BlueprintQuestionType, QuestionTypePreference>();
  for (const section of sections) {
    for (const target of section.questionTypeTargets) {
      if (!questionTypeTargets.has(target.type)) questionTypeTargets.set(target.type, { ...target });
    }
  }
  return {
    ...blueprint,
    sections,
    cognitiveTargets,
    questionTypeTargets: [...questionTypeTargets.values()],
    notesAr: [
      ...blueprint.notesAr,
      "يتبع هيكل الاختبار توزيعُ الأسئلة الذي اختاره المعلم؛ عدد الأسئلة وعلامات كل نوع معلَّمة من المعلم ولا يُعاد توزيعها.",
    ],
  };
}