export const assessmentStyleVersion = "palestinian-school-v1" as const;
export type AssessmentStyleVersion = typeof assessmentStyleVersion;

export type GradeBandId = "grades-1-4" | "grades-5-7" | "grades-8-10" | "grades-11-12";
export type SubjectId =
  | "science"
  | "mathematics"
  | "arabic"
  | "english"
  | "islamic"
  | "social_studies"
  | "technology"
  | "vocational"
  | "practical_training";
export type DocumentTypeId = "worksheet" | "quiz" | "monthly_exam" | "midterm_exam" | "final_exam";
export type Difficulty = "easy" | "balanced" | "challenging";
export type CognitiveLevel = "knowledge" | "understanding" | "application" | "analysis";
export const blueprintQuestionTypes = [
  "mcq",
  "true_false",
  "short_answer",
  "definition",
  "fill_blank",
  "matching",
  "classification",
  "labeling",
  "comparison",
  "explanation",
  "calculation",
  "word_problem",
  "multi_step_calculation",
  "representation",
  "proof",
  "experiment",
  "procedure",
  "sequencing",
  "table",
  "image",
  "diagram_interpretation",
  "oral_response",
  "performance_task",
  "reading_comprehension",
  "vocabulary",
  "grammar",
  "extraction",
  "parsing",
  "spelling",
  "rhetoric",
  "expression",
  "reference",
  "writing",
  "extended_response",
  "cause_effect",
  "ordering",
  "map_interpretation",
  "text_interpretation",
  "practical_scenario",
  "diagnosis",
  "safety_scenario",
] as const;
export type BlueprintQuestionType = (typeof blueprintQuestionTypes)[number];
export type GroundingOpportunity =
  | "concept"
  | "fact"
  | "definition"
  | "experiment"
  | "procedure"
  | "diagram"
  | "visual"
  | "table"
  | "calculation"
  | "comparison"
  | "sequence"
  | "map"
  | "text";

export type CognitiveDistribution = Record<CognitiveLevel, number>;

export type AnswerSpaceHint = {
  questionType: BlueprintQuestionType;
  spaceAr: string;
  lines?: number;
};

export type QuestionTypePreference = {
  type: BlueprintQuestionType;
  labelAr: string;
  weight: number;
};

export type CoverageTarget = {
  kind: "concept" | "learning_objective" | "evidence_item" | "cognitive_level";
  labelAr: string;
  minimumDistinct: number;
};

export type VisualOpportunityTarget = {
  opportunity: GroundingOpportunity;
  labelAr: string;
  emphasis: "primary" | "optional";
  reasonAr: string;
};

export type BaseProfile = {
  id: AssessmentStyleVersion;
  version: AssessmentStyleVersion;
  language: "ar";
  direction: "rtl";
  conventions: string[];
  qualityPrinciples: string[];
  identity: {
    issuer: "school";
    forbiddenIssuerClaims: string[];
  };
  studentInfoFields: string[];
  teacherFields: string[];
  instructionStyle: string[];
  answerSpaceDefaults: AnswerSpaceHint[];
  pageCoveragePolicy: {
    mode: "diagnostic_only";
    blocking: false;
    noteAr: string;
  };
};

export type GradeBandProfile = {
  id: GradeBandId;
  version: string;
  labelAr: string;
  grades: [number, number];
  cognitiveWeights: CognitiveDistribution;
  preferredQuestionTypes: BlueprintQuestionType[];
  discouragedQuestionTypes: BlueprintQuestionType[];
  instructionGuidance: string[];
  densityGuidance: {
    maximumMajorQuestions: number;
    preferredSubparts: "minimal" | "moderate" | "extended";
  };
  answerSpaceGuidance: string;
  formalExamDensity: "light" | "moderate" | "high";
};

export type DocumentSectionPlan = {
  id: string;
  titleAr: string;
  purposeAr: string;
  weight: number;
  cognitiveLevels: CognitiveLevel[];
  questionTypeBias: BlueprintQuestionType[];
  subpartsAllowed: boolean;
  answerSpace: string;
};

export type DocumentTypeProfile = {
  id: DocumentTypeId;
  version: string;
  labelAr: string;
  purposeAr: string;
  headerStyle: "worksheet_light" | "formal";
  majorQuestionNumbering: "activities" | "numbered" | "none";
  sectionPlan: DocumentSectionPlan[];
  minutesPerMark: number;
  fixedMinutes: number;
  studentInfoFields?: string[];
  guidanceAr: string[];
  /** Generic pedagogy rules derived from the document type, not from a lesson. */
  pedagogy?: {
    grouping: "activities" | "numbered";
    recallPolicyAr: string;
    visualPolicyAr: string;
    answerSpacePolicyAr: string;
  };
};

export type SubjectProfile = {
  id: SubjectId;
  version: string;
  labelAr: string;
  cognitiveWeights: CognitiveDistribution;
  questionTypePreferences: QuestionTypePreference[];
  discouragedPatterns: string[];
  visualOpportunities: GroundingOpportunity[];
  coverageTargets: CoverageTarget[];
  answerSpaceHints: AnswerSpaceHint[];
  guidanceAr: string[];
};

export type AssessmentStyleProfile = {
  version: AssessmentStyleVersion;
  base: BaseProfile;
  gradeBands: Record<GradeBandId, GradeBandProfile>;
  documentTypes: Record<DocumentTypeId, DocumentTypeProfile>;
  subjects: Record<SubjectId, SubjectProfile>;
};

export type BlueprintInput = {
  grade: number;
  subject: SubjectId;
  documentType: DocumentTypeId;
  totalMarks: number;
  difficulty: Difficulty;
  durationMinutes?: number;
  groundingSignals?: GroundingOpportunity[];
  sourceLessonIds?: string[];
};

export type BlueprintCognitiveTarget = {
  level: CognitiveLevel;
  marks: number;
  share: number;
};

export type BlueprintSection = {
  id: string;
  titleAr: string;
  purposeAr: string;
  marks: number;
  cognitiveTargets: BlueprintCognitiveTarget[];
  questionTypeTargets: QuestionTypePreference[];
  subpartsAllowed: boolean;
  answerSpace: string;
};

export type AssessmentBlueprint = {
  assessmentStyleVersion: AssessmentStyleVersion;
  subjectProfileVersion: string;
  documentProfileVersion: string;
  gradeBandVersion: string;
  documentType: DocumentTypeId;
  gradeBand: GradeBandId;
  subjectProfile: SubjectId;
  sourceLessonIds: string[];
  totalMarks: number;
  suggestedDuration: number;
  sections: BlueprintSection[];
  questionTypeTargets: QuestionTypePreference[];
  cognitiveTargets: BlueprintCognitiveTarget[];
  coverageTargets: CoverageTarget[];
  visualOpportunityTargets: VisualOpportunityTarget[];
  difficultyTarget: {
    level: Difficulty;
    labelAr: string;
    guidanceAr: string[];
  };
  answerSpaceHints: AnswerSpaceHint[];
  headerProfile: {
    style: "worksheet_light" | "formal";
    language: "ar";
    direction: "rtl";
    issuer: "school";
    forbiddenIssuerClaims: string[];
    studentInfoFields: string[];
    showMarks: boolean;
    teacherVersionIncludes: string[];
  };
  pageCoveragePolicy: BaseProfile["pageCoveragePolicy"];
  groundingSignals: GroundingOpportunity[];
  qualityPrinciples: string[];
  notesAr: string[];
};
