import type { CurriculumCoordinates } from "../data/teacher-curriculum.ts";
import { assertPracticalAssessmentRequest, GenerationError, isLiveDocumentType, practicalTrainingSubjectId, type LiveDocumentType } from "./generation-contract.ts";
import { isSchoolAssessment } from "../assessment-style/school-assessments.ts";
import { defaultConfig } from "./generation.ts";
import { assessmentScope, schoolAssessmentConfig } from "../assessment-style/school-assessments.ts";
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

/** Canonicalizes explicitly typed Practical Training requests at the boundary. */
export function canonicalizeTeacherGenerationRequest<S extends CurriculumCoordinates>(input: TeacherGenerationRequest<S>): TeacherGenerationRequest<S> {
  assertPracticalAssessmentRequest(input);
  if (input.selection.subjectId !== practicalTrainingSubjectId) return input;
  const type = input.documentType;
  if (!type || type === "worksheet") throw new GenerationError("practical_assessment_type_required");
  // Only assessment document types (exams) are valid for schoolAssessmentConfig
  if (!isSchoolAssessment(type)) return input;
  const scope = assessmentScope({ gradeId: input.selection.gradeId, subjectId: input.selection.subjectId, branchLabel: "الفرع الصناعي" });
  const config = schoolAssessmentConfig(type, scope, structuredClone(input.config));
  config.lessonIds = [...input.config.lessonIds];
  return { ...input, task: "exam", documentType: type, config };
}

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
  input = canonicalizeTeacherGenerationRequest(input);
  if (input.documentType !== undefined && !isLiveDocumentType(input.documentType))
    throw new GenerationError("unsupported_document_type");
  const isLessonPlan = input.task === "lesson_plan";
  const { target, rows, ...configRest } = input.config;
  const config = {
    ...configRest,
    lessonIds: [...input.config.lessonIds],
  } as Config;
  if (!isLessonPlan) {
    config.rows = input.config.rows.map((row) => ({ ...row }));
    config.target = input.config.target;
  }
  return {
    task: input.task,
    ...(input.documentType !== undefined ? { documentType: input.documentType } : {}),
    selection: { ...input.selection },
    config,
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
  input = canonicalizeTeacherGenerationRequest(input);
  if (input.task === "exam" && (!input.documentType || input.documentType === "worksheet"))
    throw new GenerationError("document_type_required");
  return buildTeacherGenerationRequest(input);
}
