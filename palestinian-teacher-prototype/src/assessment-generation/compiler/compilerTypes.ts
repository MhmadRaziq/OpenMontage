import type {
  AssessmentBlueprint,
  AssessmentStyleVersion,
  Difficulty,
  DocumentTypeId,
  GradeBandId,
  SubjectId,
} from "../../assessment-style/index.ts";

export type GroundingConcept = { id: string; label: string; explanation: string; sourcePages: number[] };
export type GroundingFact = { id: string; statement: string; sourcePages: number[] };
export type GroundingDefinition = { term: string; definition: string; sourcePages: number[] };
export type GroundingRelationship = { description: string; sourcePages: number[] };
export type GroundingNotation = { value: string; context: string; sourcePages: number[] };
export type GroundingTable = { title: string; summary: string; sourcePages: number[] };
export type GroundingFigure = { description: string; educationalMeaning: string; sourcePages: number[] };
export type GroundingOpportunity = { conceptIds: string[]; suggestedType: string; sourcePages: number[] };

/** Sanitized factual authority. It deliberately excludes images, OCR, raw textbook files and provider metadata. */
export type GroundingPack = {
  packKey?: string;
  lessonId: string;
  lessonTitle: string;
  unitId?: string;
  physicalPages: number[];
  printedPages?: (number | null)[];
  concepts: GroundingConcept[];
  facts: GroundingFact[];
  definitions: GroundingDefinition[];
  relationships: GroundingRelationship[];
  scientificNotation: GroundingNotation[];
  tables: GroundingTable[];
  figures: GroundingFigure[];
  learningObjectivesSuggested: string[];
  questionOpportunities: GroundingOpportunity[];
};

export type TeacherOptions = {
  language?: "ar";
  direction?: "rtl";
  schoolName?: string;
  teacherName?: string;
  classSection?: string;
  academicYear?: string;
  includeStudentInfo?: boolean;
  includeTeacherAnswerKey?: boolean;
  visualActivitiesEnabled?: boolean;
  /** Free-text directions the teacher added on the customize step. */
  instructions?: string;
  /** The teaching approach the teacher selected for this document. */
  approach?: string;
};

/** One enabled question family selected by the teacher: count and per-question marks. */
export type WorksheetQuestionRow = { type: string; count: number; marks: number };

export type AssessmentPromptInput = {
  groundingPack: GroundingPack;
  /**
   * The full grounding set for multi-lesson scopes (e.g. a monthly exam over
   * several lessons). When present, `groundingPack` is the primary pack and
   * every pack here must be part of the selected lessons. Single-lesson
   * prompts leave this undefined so the compiled output is unchanged.
   */
  groundingPacks?: readonly GroundingPack[];
  blueprint: AssessmentBlueprint;
  teacherOptions: TeacherOptions;
  documentType: DocumentTypeId;
  grade: number;
  subject: SubjectId;
  unit?: { id?: string; labelAr?: string };
  lessons: { id: string; labelAr?: string }[];
  requestedMarks: number;
  requestedDuration: number;
  requestedQuestionCount?: number;
  /**
   * The teacher's selected question mix. When present it is the structure
   * authority: one blueprint section per row, with the row's own count,
   * per-question marks and section total. Disabled families never appear.
   */
  worksheetQuestionRows?: readonly WorksheetQuestionRow[];
  difficulty: Difficulty;
  assessmentStyleVersion: AssessmentStyleVersion;
  subjectProfileVersion: string;
  documentProfileVersion: string;
};

export type CompiledStyleVersions = {
  assessmentStyleVersion: AssessmentStyleVersion;
  subjectProfileVersion: string;
  documentProfileVersion: string;
  gradeBandVersion: string;
  gradeBand: GradeBandId;
};

export type PromptSizeEstimate = {
  characters: number;
  estimatedTokens: number;
  instructionCharacters: number;
  groundingCharacters: number;
  schemaCharacters: number;
  duplicationNotes: string[];
};

export type CompiledAssessmentPrompt = {
  compilerVersion: string;
  styleVersions: CompiledStyleVersions;
  systemInstructions: string;
  generationInstructions: string;
  groundingContext: Record<string, unknown>;
  responseSchema: Record<string, unknown>;
  estimatedPromptSize: PromptSizeEstimate;
};

export class UnsupportedPromptInputError extends Error {
  override name = "UnsupportedPromptInputError";
}
