import type { CurriculumCoordinates } from "../data/teacher-curriculum.ts";
import { GenerationError, isLiveDocumentType, type LiveDocumentType } from "./generation-contract.ts";
import { defaultConfig } from "./generation.ts";
import type { Config, Task } from "../types.ts";

/**
 * The single client-side request shape used by the teacher UI. `documentType`
 * is explicit: a bare `exam` task is never interpreted as a monthly exam.
 */
export type TeacherGenerationRequest<S extends CurriculumCoordinates = CurriculumCoordinates> = {
  task: Task;
  selection: S;
  config: Config;
  documentType?: LiveDocumentType;
};

/** The marks, duration and difficulty used by the Grade 8 Science pilot. */
export function monthlyExamConfigForLesson(lessonId: string): Config {
  const config = defaultConfig("exam", lessonId);
  config.duration = 35;
  config.difficulty = "متوازن";
  return config;
}

export function buildTeacherGenerationRequest<S extends CurriculumCoordinates>(
  input: TeacherGenerationRequest<S>,
): TeacherGenerationRequest<S> {
  if (input.documentType !== undefined && !isLiveDocumentType(input.documentType))
    throw new GenerationError("unsupported_document_type");
  return {
    task: input.task,
    ...(input.documentType !== undefined ? { documentType: input.documentType } : {}),
    selection: { ...input.selection },
    config: {
      ...input.config,
      lessonIds: [...input.config.lessonIds],
      rows: input.config.rows.map((row) => ({ ...row })),
    },
  };
}

/**
 * Live assessment requests must name their document type before they are
 * serialized. A bare `exam` task is ambiguous and is rejected locally so it
 * can never reach `/api/grounding/generate`.
 */
export function buildLiveTeacherGenerationRequest<S extends CurriculumCoordinates>(
  input: TeacherGenerationRequest<S>,
): TeacherGenerationRequest<S> {
  if (input.task === "exam" && (!input.documentType || input.documentType === "worksheet"))
    throw new GenerationError("document_type_required");
  return buildTeacherGenerationRequest(input);
}
