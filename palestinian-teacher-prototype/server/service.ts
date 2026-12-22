import {runGenerationQuality} from '../src/lib/generation-quality.ts';
import { scopeSnapshot, snapshotSources } from "../src/data/curriculum.ts";
import {
  GenerationError,
  isLiveDocumentType,
  questionTypes,
  sectionTypes,
  timedSections,
} from "../src/lib/generation-contract.ts";
import type { GenerationInput } from "../src/lib/generation-contract.ts";
import { mixTotal } from "../src/lib/generation.ts";
import type { Artifact, Question, Scope } from "../src/types.ts";
import { getLessonSources } from "./curriculum/retrieval.ts";
import type { LessonSource } from "../src/data/curriculum-model.ts";

const object = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === "object" && !Array.isArray(v);
const string = (v: unknown, max = 2000): v is string =>
  typeof v === "string" && v.trim().length > 0 && v.length <= max;
const integer = (v: unknown, min: number, max: number): v is number =>
  typeof v === "number" && Number.isInteger(v) && v >= min && v <= max;
const invalid = () => new GenerationError("invalid_request");
const malformed = () => new GenerationError("invalid_output");

export function validateRequest(value: unknown): GenerationInput {
  if (!object(value) || !object(value.selection) || !object(value.config))
    throw invalid();
  const { task, selection, config, documentType } = value;
  if (task !== "worksheet" && task !== "exam" && task !== "lesson_plan")
    throw invalid();
  if (documentType !== undefined && !isLiveDocumentType(documentType))
    throw new GenerationError("unsupported_document_type");
  // A typed document must agree with its task. Worksheet and Lesson Plan each
  // have exactly one task; every assessment document type belongs to `exam`.
  if (documentType !== undefined && !["worksheet", "lesson_plan"].includes(documentType) && task !== "exam") throw invalid();
  if (documentType === "worksheet" && task !== "worksheet") throw invalid();
  if (documentType === "lesson_plan" && task !== "lesson_plan") throw invalid();
  if (
    !["gradeId", "subjectId", "semesterId", "unitId", "lessonId"].every((key) =>
      string(selection[key], 60),
    )
  ) throw invalid();
  if (
    !Array.isArray(config.lessonIds) ||
    !config.lessonIds.length ||
    config.lessonIds.length > 80 ||
    !config.lessonIds.every((id) => string(id, 60)) ||
    new Set(config.lessonIds).size !== config.lessonIds.length ||
    !config.lessonIds.includes(selection.lessonId as string) ||
    (task === "lesson_plan" &&
      (config.lessonIds.length !== 1 || config.lessonIds[0] !== selection.lessonId))
  ) throw invalid();
  if (!integer(
    config.duration,
    task === "lesson_plan" ? 20 : 5,
    task === "lesson_plan" ? 120 : 180,
  )) throw invalid();
  if (!["سهل", "متوازن", "متقدم"].includes(String(config.difficulty))) throw invalid();
  if (!["تلقائي", "تعلم نشط", "تعلم تعاوني"].includes(String(config.approach))) throw invalid();
  if (
    typeof config.instructions !== "string" ||
      config.instructions.length > 2000
    ) throw invalid();

  // Lesson Plan does not use assessment fields (rows, target)
  const isLessonPlan = task === "lesson_plan";

  if (!isLessonPlan) {
    if (!integer(config.target, 1, 200)) throw invalid();
    if (
      !Array.isArray(config.rows) ||
      config.rows.length !== 4
    ) throw invalid();
    const seen = new Set<unknown>();
    for (const row of config.rows) {
      if (
        !object(row) ||
        !questionTypes.some((type) => type === row.type) ||
        seen.has(row.type) ||
        typeof row.enabled !== "boolean" ||
        !integer(row.count, 1, 20) ||
        !integer(row.marks, 1, 20)
      )
        throw invalid();
      seen.add(row.type);
    }
  }
    // Whitelist fields rather than forward arbitrary request data to the model.
    const input = {
      task,
      ...(documentType !== undefined ? { documentType } : {}),
      selection: {
        gradeId: selection.gradeId,
        subjectId: selection.subjectId,
        semesterId: selection.semesterId,
        unitId: selection.unitId,
        lessonId: selection.lessonId,
      },
      config: {
        lessonIds: config.lessonIds,
        duration: config.duration,
        difficulty: config.difficulty,
        approach: config.approach,
        instructions: config.instructions,
        ...(!isLessonPlan ? {
          target: config.target as number,
          rows: (config.rows as Array<{type: string; enabled: boolean; count: number; marks: number}>).map((row) => ({
            type: row.type,
            enabled: row.enabled,
            count: row.count,
            marks: row.marks,
          })),
        } : {}),
      },
    } as GenerationInput;
    if (
      task !== "lesson_plan" &&
      (!mixTotal(input.config) ||
        (task === "exam" && mixTotal(input.config) !== config.target))
    )
      throw invalid();
    return input;
}
export function retrieveSources(input: GenerationInput, sources?: readonly LessonSource[]): LessonSource[] {
  return getLessonSources(input.selection, input.config.lessonIds, { sources }).flatMap((lesson) => lesson.sources);
}
export interface ModelAdapter {
  name: string;
  model: string;
  generate(input: GenerationInput, sources: LessonSource[]): Promise<unknown>;
}

export function validateDocument(
  raw: unknown,
  input: GenerationInput,
): Pick<Artifact, "title" | "instructions" | "questions" | "sections"> {
  if (
    !object(raw) ||
    !string(raw.title, 160) ||
    !string(raw.instructions, 2000)
  )
    throw malformed();
  const base = {
    title: raw.title.trim(),
    instructions: raw.instructions.trim(),
  };
  if (input.task === "lesson_plan") {
    if (
      !Array.isArray(raw.sections) ||
      raw.sections.length !== sectionTypes.length
    )
      throw malformed();
    const seen = new Set<unknown>();
    const sections = raw.sections.map((section) => {
      if (
        !object(section) ||
        !sectionTypes.some((type) => type === section.type) ||
        seen.has(section.type) ||
        !string(section.title, 120) ||
        !string(section.text)
      )
        throw malformed();
      seen.add(section.type);
      if (
        timedSections.includes(String(section.type))
          ? !integer(section.minutes, 1, input.config.duration)
          : section.minutes !== null
      )
        throw malformed();
      return {
        id: crypto.randomUUID(),
        type: String(section.type),
        title: section.title.trim(),
        text: section.text.trim(),
        minutes:
          typeof section.minutes === "number" ? section.minutes : undefined,
      };
    });
    if (
      sections.reduce((total, section) => total + (section.minutes ?? 0), 0) !==
      input.config.duration
    )
      throw malformed();
    return {
      ...base,
      questions: [],
      sections: sectionTypes.map(
        (type) => sections.find((section) => section.type === type)!,
      ),
    };
  }
  const enabled = input.config.rows.filter((row) => row.enabled);
  if (
    !Array.isArray(raw.questions) ||
    raw.questions.length !== enabled.reduce((n, row) => n + row.count, 0)
  )
    throw malformed();
  const counts = new Map<string, number>();
  const addressedLessons = new Set<string>();
  const questions: Question[] = raw.questions.map((q) => {
    if (!object(q)) throw malformed();
    const row = enabled.find((r) => r.type === q.type);
    if (
      !row ||
      q.marks !== row.marks ||
      !string(q.prompt) ||
      !string(q.answer) ||
      !string(q.rubric) ||
      (q.expression !== null && !string(q.expression, 500)) ||
      !Array.isArray(q.options) ||
      !q.options.every((option) => string(option, 500)) ||
      !string(q.lessonId, 60) ||
      !input.config.lessonIds.includes(q.lessonId)
    )
      throw malformed();
    const options: string[] = q.options.map((option) => option.trim());
    if (
      row.type === "mcq"
        ? options.length !== 4 ||
          new Set(options).size !== 4 ||
          !options.includes(q.answer.trim())
        : options.length !== 0
    )
      throw malformed();
    if (row.type === "true_false" && !["صحيح", "خطأ"].includes(q.answer.trim()))
      throw malformed();
    counts.set(row.type, (counts.get(row.type) ?? 0) + 1);
    addressedLessons.add(q.lessonId);
    return {
      id: crypto.randomUUID(),
      type: row.type,
      sourceLessonId: q.lessonId,
      prompt: q.prompt.trim(),
      expression: q.expression === null ? undefined : q.expression.trim(),
      options,
      answer: q.answer.trim(),
      marks: row.marks,
      rubric: q.rubric.trim(),
    };
  });
  if (
    enabled.some((row) => counts.get(row.type) !== row.count) ||
    (questions.length >= input.config.lessonIds.length &&
      addressedLessons.size !== input.config.lessonIds.length)
  )
    throw malformed();
  return { ...base, questions, sections: [] };
}

export async function generate(
  inputValue: unknown,
  adapter: ModelAdapter,
): Promise<Artifact> {
  const input = validateRequest(inputValue);
  const sources = retrieveSources(input);
  const document = validateDocument(
    await adapter.generate(input, sources),
    input,
  );
  const provenance = sources.map(({ text: _text, ...metadata }) => metadata);
  const scope: Scope = {
    ...scopeSnapshot(input.selection, input.config.lessonIds),
    sourceLabel: sources[0].provenance.sourceTitle,
  };
  const now = new Date().toISOString();
  return runGenerationQuality({
    ...document,
    id: crypto.randomUUID(),
    type: input.task,
    creationConfig: input.config,
    sourceSnapshot: snapshotSources(input.config.lessonIds, provenance),
    createdAt: now,
    updatedAt: now,
    scope,
    saved: false,
    schoolName: "",
    duration: input.config.duration,
    target: input.config.target,
    difficulty: input.config.difficulty,
    approach: input.config.approach,
    generationMeta: {
      mode: "real",
      provider: adapter.name,
      model: adapter.model,
      generatedAt: now,
      sourceLessonIds: [...input.config.lessonIds],
      sourceEditionIds: [...new Set(sources.map((s) => s.bookEditionId))],
      sources: provenance,
    },
  }, {config:input.config,lessonIds:input.config.lessonIds,documentType:input.documentType});
}
