export type AssessmentTemplate = "worksheet" | "monthly_exam" | "formal_exam";
export type RenderMode = "STUDENT" | "TEACHER";

export type QuestionKind =
  | "mcq"
  | "true_false"
  | "short_answer"
  | "fill_blank"
  | "matching"
  | "comparison"
  | "explanation"
  | "calculation"
  | "image"
  | "table";

export type AssessmentTeacherProfile = {
  schoolName?: string;
  directorateName?: string;
  schoolLogo?: string;
  teacherName?: string;
  academicYear?: string;
  defaultClassSection?: string;
};

export type SourceReference = {
  id: string;
  label: string;
  pageLabel?: string;
  evidenceIds?: string[];
};

export type AnswerKeyEntry = {
  questionId: string;
  answer: string;
  marks?: number;
};

export type RubricEntry = {
  questionId: string;
  text: string;
  marks?: number;
};

export type RenderableVisualAsset = {
  src: string;
  alt?: string;
  caption?: string;
};

export type VisualResourceStatus = "asset" | "description_only" | "unsupported";

export type AssessmentVisualResource = {
  status: VisualResourceStatus;
  asset?: RenderableVisualAsset;
  description?: string;
};

export type AssessmentComparison = {
  aspectLabel?: string;
  sides?: string[];
  rows?: { aspect: string; values?: string[] }[];
  comparisonSubjects?: string[];
  comparisonDimensions?: string[];
};

export type AssessmentItem = {
  id: string;
  prompt: string;
  kind?: QuestionKind;
  label?: string;
  marks?: number;
  answer?: string;
  options?: string[];
  pairs?: { right: string; left: string }[];
  table?: { headers?: string[]; rows?: string[][] };
  comparison?: AssessmentComparison;
};

export type AssessmentPart = {
  id: string;
  label?: string;
  prompt?: string;
  marks?: number;
  answer?: string;
  rubric?: string;
  items?: AssessmentItem[];
};

export type AssessmentQuestion = {
  id: string;
  kind: QuestionKind;
  prompt: string;
  problemStatement?: string;
  label?: string;
  marks?: number;
  options?: string[];
  pairs?: { right: string; left: string }[];
  table?: { headers?: string[]; rows?: string[][] };
  image?: { src?: string; alt?: string; caption?: string };
  visualRef?: string;
  visualCaption?: string;
  visualResource?: AssessmentVisualResource;
  comparison?: AssessmentComparison;
  items?: AssessmentItem[];
  answer?: string;
  rubric?: string;
  parts?: AssessmentPart[];
  sourceReferenceIds?: string[];
  questionType?: string;
  cognitiveLevel?: string;
  answerSpaceHint?: string;
};

export type AssessmentSection = {
  id: string;
  title: string;
  instructions?: string;
  teacherPurpose?: string;
  marks?: number;
  questions?: AssessmentQuestion[];
  sections?: AssessmentSection[];
};

export type AssessmentHeader = {
  title?:string;
  showEmblem?:boolean;
  kind: "worksheet" | "exam";
  examTypeLabel?: string;
  subject?: string;
  grade?: string;
  section?: string;
  unit?: string;
  lesson?: string;
  semester?: string;
  academicYear?: string;
  day?: string;
  date?: string;
  duration?: string;
  objectives?: string[];
};

export type AssessmentDocument = {
  id: string;
  template: AssessmentTemplate;
  metadata: {
    title: string;
    subjectId?: string;
    totalMarks?: number;
    generatedFromArtifactId?: string;
    sourceLessonIds?: string[];
  };
  header: AssessmentHeader;
  instructions: string[];
  sections: AssessmentSection[];
  questions?: AssessmentQuestion[];
  answerKey?: AnswerKeyEntry[];
  rubric?: RubricEntry[];
  sourceReferences?: SourceReference[];
};
