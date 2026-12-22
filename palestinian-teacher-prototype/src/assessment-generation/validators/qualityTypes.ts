import type { AssessmentBlueprint, CognitiveLevel, Difficulty } from "../../assessment-style/index.ts";
import type { GroundingSet } from "../evidence-refs.ts";

export type QualitySeverity = "PASS" | "WARNING" | "FAIL";

export type QualityCategory =
  | "grounding"
  | "coverage"
  | "cognitiveBalance"
  | "questionQuality"
  | "diversity"
  | "markingQuality"
  | "subjectFit"
  | "gradeFit";

export type QualityFinding = {
  severity: QualitySeverity;
  category: QualityCategory;
  code: string;
  message: string;
  path?: string;
};

export type RubricPoint = { point: string; marks: number };
export type GeneratedRubric = RubricPoint[] | string;
export type PracticalReferenceSolution = { language: "kotlin"; code: string; testCases: { input: string; expectedOutput: string }[]; explanation?: string };

export type GeneratedItem = {
  id: string;
  kind?: string;
  prompt: string;
  problemStatement?: string | null;
  marks: number;
  options?: string[] | null;
  expectedAnswer?: string;
  rubric?: GeneratedRubric;
  evidenceRefs?: string[];
  cognitiveLevel?: CognitiveLevel;
  difficulty?: Difficulty;
  questionType?: string;
  visualRef?: string | null;
  comparisonSubjects?: string[] | null;
  comparisonDimensions?: string[] | null;
  answer?: string;
  practicalReference?: PracticalReferenceSolution;
};

export type GeneratedPart = {
  id: string;
  prompt?: string | null;
  problemStatement?: string | null;
  marks: number;
  expectedAnswer?: string | null;
  rubric?: GeneratedRubric | null;
  evidenceRefs?: string[];
  cognitiveLevel?: CognitiveLevel;
  difficulty?: Difficulty;
  questionType?: string;
  visualRef?: string | null;
  items?: GeneratedItem[];
};

export type GeneratedQuestion = GeneratedItem & {
  parts?: GeneratedPart[];
  items?: GeneratedItem[];
};

export type GeneratedSection = {
  id: string;
  title?: string;
  purpose?: string | null;
  marks?: number;
  evidenceRefs?: string[];
  sections?: GeneratedSection[];
  questions?: GeneratedQuestion[];
};

export type GeneratedAssessmentResponse = {
  metadata?: {
    title?: string;
    documentType?: string;
    totalMarks?: number;
    durationMinutes?: number;
    sourceLessonIds?: string[];
    grade?: number;
    subject?: string;
  };
  sections: GeneratedSection[];
  questions?: GeneratedQuestion[];
};

export type PageCoverageDiagnostic = {
  representedPages: number[];
  missingPages: number[];
  pageCoverageRatio: number;
};

export type QualityScore = {
  total: number;
  grounding: number;
  coverage: number;
  cognitiveBalance: number;
  questionQuality: number;
  diversity: number;
  markingQuality: number;
  subjectFit: number;
  gradeFit: number;
};

export type PedagogicalQualityReport = {
  validatorVersion: string;
  status: QualitySeverity;
  findings: QualityFinding[];
  pageCoverage: PageCoverageDiagnostic;
  qualityScore: QualityScore;
  counts: {
    sections: number;
    assessableItems: number;
    totalMarks: number;
  };
};

export type PedagogicalQualityOptions = {
  response: GeneratedAssessmentResponse;
  blueprint: AssessmentBlueprint;
  groundingPack: GroundingSet;
  grade: number;
  subject: string;
  strictRubric?: boolean;
  strictStructure?: boolean;
  strictDistractors?: boolean;
};
