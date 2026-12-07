export type GradeRecord = { id: string; number: number; labelAr: string };
export type SubjectRecord = { id: string; labelAr: string };
export type SemesterRecord = { id: string; number: 1 | 2; labelAr: string };
export type BookEdition = {
  id: string;
  gradeId: string;
  subjectId: string;
  semesterId: string;
  titleAr: string;
  editionLabel: string;
  sourceOrganization?: string;
  sourceUrl?: string;
  revision?: string;
  status: "draft" | "reviewed" | "retired";
  synthetic: boolean;
};
export type UnitRecord = { id: string; bookEditionId: string; titleAr: string; order: number };
export type LessonRecord = { id: string; unitId: string; titleAr: string; order: number };
export type CurriculumCatalog = {
  grades: GradeRecord[];
  subjects: SubjectRecord[];
  semesters: SemesterRecord[];
  bookEditions: BookEdition[];
  units: UnitRecord[];
  lessons: LessonRecord[];
};
export type SourceMetadata = {
  id: string;
  lessonId: string;
  bookEditionId: string;
  pageStart?: number;
  pageEnd?: number;
  sourceType: "textbook" | "teacher_guide" | "supplement";
  reviewed: boolean;
  synthetic: boolean;
  provenance: {
    sourceTitle: string;
    sourceUrl?: string;
    importedAt: string;
    checksum: string;
  };
};
export type LessonSource = SourceMetadata & { text: string };
export type SourceSnapshot = {
  bookEditionIds: string[];
  lessonIds: string[];
  sources: (SourceMetadata & { provenanceLabel: string })[];
};
