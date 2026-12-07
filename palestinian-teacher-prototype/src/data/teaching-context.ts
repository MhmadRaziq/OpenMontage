import type { CurriculumCoordinates, Label } from "./teacher-curriculum.ts";

export type TeachingContext = CurriculumCoordinates & {
  teacherScopeId: string; assignmentId: string; bookEditionId: string; unitId: string; lessonId: string;
};

export type TeachingChoice = {
  key: string; label: string; coordinates: CurriculumCoordinates;
  grade: Label; branch?: Label; specialization?: Label; subject: Label;
};
