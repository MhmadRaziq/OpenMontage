import type { CurriculumCoordinates } from './teacher-curriculum.ts';
export const developmentSourceBadge = 'اختبار تجريبي — المصدر غير معتمد نهائياً';
export type DevelopmentGeneration = { ownerId: string; assignmentId: string; bookEditionId: string; mode: 'guarded'; subjectAssignments?:{assignmentId:string;subjectId:string}[] };
export function developmentContextAllowed(capability: DevelopmentGeneration | undefined, selection: CurriculumCoordinates, ownerId?: string) {
 return !!capability && capability.ownerId===ownerId && (capability.subjectAssignments?capability.subjectAssignments.some(a=>a.assignmentId===selection.assignmentId&&a.subjectId===selection.subjectId):capability.assignmentId===selection.assignmentId);
}
export function developmentSelectionAllowed(capability: DevelopmentGeneration | undefined, selection: CurriculumCoordinates, ownerId?: string) {
 return developmentContextAllowed(capability,selection,ownerId) && !!selection.lessonId;
}
