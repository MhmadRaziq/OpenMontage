import type { AssessmentBlueprint, SubjectId } from "../assessment-style/types.ts";
import type { Artifact, Question, QuestionType, Scope } from "../types.ts";
import { answerSpaceForQuestion } from "./answer-space.ts";
import { arabicDigits, computeAssessmentMarks } from "./marks.ts";
import { deriveWorksheetActivityPlan, groupQuestionsIntoActivities } from "./worksheet-activities.ts";
import { resolveAssessmentVisualResource } from "./visual-resource.ts";
import type {
  AssessmentDocument,
  AssessmentQuestion,
  AssessmentSection,
  AssessmentTemplate,
  AssessmentTeacherProfile,
  QuestionKind,
  SourceReference,
} from "./types.ts";

export type FlatWorksheetArtifact = Pick<Artifact, "id" | "type" | "title" | "instructions" | "questions" | "scope"> &
  Partial<Pick<Artifact, "duration" | "target" | "curriculumSnapshot" | "schoolName" | "sections" | "documentHeader" | "manualQuestionOrder">>;

export type AdaptOptions = {
  template?: AssessmentTemplate;
  profile?: AssessmentTeacherProfile;
  blueprint?: AssessmentBlueprint;
};

const kindByType: Record<QuestionType, QuestionKind> = {
  mcq: "mcq",
  true_false: "true_false",
  short: "short_answer",
  problem: "calculation",
};

const arabicLetters = ["أ", "ب", "ج", "د", "ه", "و", "ز", "ح"];
const examOrdinals = ["الأول", "الثاني", "الثالث", "الرابع", "الخامس"];
const examTitles: Partial<Record<QuestionKind, string>> = {
  mcq: "اختر رمز الإجابة الصحيحة.",
  true_false: "ضع علامة صح أو خطأ.",
  short_answer: "أجب عما يأتي.",
  calculation: "أظهر خطوات الحل.",
};

function pageLabel(page: number, printedPage?: number): string {
  return `ص ${arabicDigits(printedPage ?? page)}`;
}

function sourceLabel(question: Question): string {
  const pages = (question.sources ?? []).map((source) => pageLabel(source.page, source.printedPage));
  if (!pages.length) return "الكتاب المدرسي";
  return `الكتاب المدرسي، ${pages.join("، ")}`;
}

function buildSourceReferences(questions: Question[]): SourceReference[] {
  return questions.map((question) => ({
    id: `source-${question.id}`,
    label: sourceLabel(question),
    evidenceIds: [...new Set([...(question.sourceEvidence ?? []), ...(question.answerEvidence ?? [])])],
  }));
}

/** Generic response-shape inference from the prompt, never from lesson content. */
function inferredQuestionType(question: Question): string {
  if (question.requiresVisualContext) return "image";
  if (/احسب|أوجد قيمة|مقدار التكبير/iu.test(question.prompt)) return "calculation";
  if (/قارن|مقارنة|الفرق بين/iu.test(question.prompt)) return "comparison";
  if (/خطوت|الخطوات|طريقة|كيفية/iu.test(question.prompt)) return "procedure";
  if (/ما المقصود|عرّف|عرف/iu.test(question.prompt)) return "definition";
  if (/أكمل الفراغ/iu.test(question.prompt)) return "fill_blank";
  if (/علّل|علل|فسّر|فسر|لماذا/iu.test(question.prompt)) return "explanation";
  if (question.type === "mcq") return "mcq";
  if (question.type === "true_false") return "true_false";
  if (question.type === "problem") return "calculation";
  return "short_answer";
}

function inferredCognitiveLevel(questionType: string): string {
  if (questionType === "calculation" || questionType === "procedure") return "application";
  if (questionType === "comparison" || questionType === "explanation") return "analysis";
  if (questionType === "definition" || questionType === "fill_blank" || questionType === "mcq" || questionType === "true_false") return "knowledge";
  return "understanding";
}

function questionToDocument(question: Question, index: number): AssessmentQuestion {
  const questionType = question.questionType ?? inferredQuestionType(question);
  const cognitiveLevel = question.cognitiveLevel ?? inferredCognitiveLevel(questionType);
  const visualKind = questionType === "diagram" || Boolean(question.visualRef) || question.requiresVisualContext;
  const kind: QuestionKind = visualKind ? "image" : kindByType[question.type];
  const visualResource = resolveAssessmentVisualResource(question);
  const documentQuestion: AssessmentQuestion = {
    id: question.id,
    kind,
    label: `${arabicLetters[index % arabicLetters.length]!})`,
    prompt: question.prompt,
    problemStatement:question.problemStatement??undefined,
    ...(question.parts?.length?{parts:question.parts.map(part=>({id:part.id,label:part.label+')',prompt:part.prompt,marks:part.marks,answer:part.answer,rubric:part.rubric}))}:{}),
    options: question.options,
    answer: question.answer,
    rubric: question.rubric,
    marks: question.marks,
    sourceReferenceIds: [`source-${question.id}`],
    questionType,
    cognitiveLevel,
    ...(question.answerSpaceHint?{answerSpaceHint:question.answerSpaceHint}:{}),
    ...(question.visualRef ? { visualRef: question.visualRef } : {}),
    ...(question.visualCaption ? { visualCaption: question.visualCaption } : {}),
    ...(visualResource ? { visualResource } : {}),
    ...(question.comparison ? { comparison: question.comparison } : {}),
    ...(question.items?.length ? {
      items: question.items.map((item, itemIndex) => ({
        id: item.id,
        label: item.label ?? `${arabicDigits(itemIndex + 1)})`,
        prompt: item.prompt,
        kind,
        marks: item.marks,
        answer: item.answer,
        ...(item.comparison ? { comparison: item.comparison } : {}),
      })),
    } : {}),
  };
  documentQuestion.answerSpaceHint = answerSpaceForQuestion(documentQuestion).labelAr || questionType;
  return documentQuestion;
}

/** Render contiguous runs in the teacher's explicit question order without changing source groups. */
function orderedDeclaredSections(artifact:FlatWorksheetArtifact,questions:Question[]){
 const declared=(artifact.sections??[]).filter(s=>s.questionIds?.length);
 if(!artifact.manualQuestionOrder)return declared;
 const byQuestion=new Map(declared.flatMap(s=>s.questionIds!.map(id=>[id,s] as const)));
 if(!questions.every(q=>byQuestion.has(q.id)))return declared;
 const runs:typeof declared=[];let previous:string|undefined;
 for(const q of questions){const section=byQuestion.get(q.id)!;
  if(previous===section.id)runs.at(-1)!.questionIds!.push(q.id);
  else{runs.push({...section,questionIds:[q.id]});previous=section.id;}
 }
 return runs;
}

function groupedSections(
  questions: Question[],
  template: AssessmentTemplate,
  scope: Scope,
  artifact: FlatWorksheetArtifact,
  blueprint?: AssessmentBlueprint,
): AssessmentSection[] {
  if (template === "worksheet") {
    const declared = orderedDeclaredSections(artifact,questions);
    if (declared.length) {
      const byId = new Map(questions.map((question) => [question.id, question]));
      return declared.flatMap((section, sectionIndex) => {
        const grouped = section.questionIds!.flatMap((id) => {
          const question = byId.get(id);
          return question ? [question] : [];
        });
        if (!grouped.length) return [];
        const documentQuestions = grouped.map((question, index) => questionToDocument(question, index));
        return [{
          id: section.id || `worksheet-section-${sectionIndex + 1}`,
          title: section.title,
          teacherPurpose: section.purpose,
          marks: documentQuestions.reduce((sum, question) => sum + (question.marks ?? 0), 0),
          questions: documentQuestions,
        }];
      });
    }
    const gradeMatch = /(\d+)/u.exec(scope.gradeId);
    const plan = deriveWorksheetActivityPlan(
      blueprint,
      scope.subjectId as SubjectId,
      gradeMatch ? Number(gradeMatch[1]) : undefined,
    );
    return groupQuestionsIntoActivities(questions.map((question, index) => questionToDocument(question, index)), plan);
  }
  if (template === "monthly_exam") {
    const declared = orderedDeclaredSections(artifact,questions);
    if (declared.length) {
      const byId = new Map(questions.map((question) => [question.id, question]));
      return declared.flatMap((section, sectionIndex) => {
        const grouped = section.questionIds!.flatMap((id) => {
          const question = byId.get(id);
          return question ? [question] : [];
        });
        if (!grouped.length) return [];
        const documentQuestions = grouped.map((question, index) => questionToDocument(question, index));
        const rawTitle = section.title?.trim() || "";
        const title = /^السؤال/iu.test(rawTitle)
          ? rawTitle.replace(/^السؤال\s+(?:الأول|الثاني|الثالث|الرابع|الخامس|السادس|السابع|الثامن|التاسع|العاشر|[0-9٠-٩]+)/u,`السؤال ${examOrdinals[sectionIndex]??arabicDigits(sectionIndex+1)}`)
          : `السؤال ${examOrdinals[sectionIndex] ?? arabicDigits(sectionIndex + 1)}: ${rawTitle || "أجب عما يأتي."}`;
        return [{
          id: section.id || `monthly-section-${sectionIndex + 1}`,
          title,
          teacherPurpose: section.purpose,
          marks: documentQuestions.reduce((sum, question) => sum + (question.marks ?? 0), 0),
          questions: documentQuestions,
        }];
      });
    }
  }
  const groups = new Map<QuestionKind, Question[]>();
  for (const question of questions) {
    const kind = kindByType[question.type];
    groups.set(kind, [...(groups.get(kind) ?? []), question]);
  }
  let ordinal = 0;
  return [...groups.entries()].map(([kind, grouped]) => {
    const suffix = examTitles[kind] ?? "أجب عما يأتي.";
    const title = `السؤال ${examOrdinals[ordinal] ?? arabicDigits(ordinal + 1)}: ${suffix}`;
    ordinal += 1;
    return {
      id: `section-${kind}`,
      title,
      questions: grouped.map((question, index) => questionToDocument(question, index)),
    };
  });
}

export function adaptArtifactToAssessmentDocument(
  artifact: FlatWorksheetArtifact,
  options: AdaptOptions = {},
): AssessmentDocument {
  const template = options.template ?? "worksheet";
  const profile = options.profile ?? {};
  const scope = artifact.scope as Scope;
  const lesson = template === "worksheet"
    ? scope.lessonLabels[0] ?? "الدرس"
    : (scope.lessonLabels.length ? scope.lessonLabels.join("، ") : "الدرس");
  const unit = template === "worksheet"
    ? scope.unitLabels[0]
    : (scope.unitLabels.length ? scope.unitLabels.join("، ") : undefined);
  const subject = scope.subjectLabel || "المبحث";
  const practicalTraining=scope.subjectId==="subject-practical-training";
  const grade = scope.gradeLabel || "الصف";
  const semester = scope.semesterLabel || "الفصل الدراسي";
  const academicYear = (artifact.curriculumSnapshot as { academicYear?: string } | undefined)?.academicYear ??
    profile.academicYear ?? "________";
  const references = buildSourceReferences(artifact.questions);
  const document: AssessmentDocument = {
    id: `assessment-${artifact.id}-${template}`,
    template,
    metadata: {
      title: template === "worksheet" ? artifact.title : `${template === "monthly_exam" ? "اختبار شهري" : "امتحان رسمي"}: ${lesson}`,
      subjectId: scope.subjectId,
      generatedFromArtifactId: artifact.id,
      sourceLessonIds: scope.lessonIds,
      totalMarks: artifact.target ?? 0,
    },
    header: {
      kind: template === "worksheet" ? "worksheet" : "exam",
      examTypeLabel: template === "monthly_exam" ? "اختبار شهري" : template === "formal_exam" ? "امتحان رسمي" : undefined,
      subject,
      grade,
      section: profile.defaultClassSection,
      unit,
      lesson,
      semester,
      academicYear,
      duration: artifact.duration ? `${arabicDigits(artifact.duration)} دقيقة` : undefined,
    },
    instructions: practicalTraining
      ? ["نفّذ المهام البرمجية في IntelliJ IDEA واختبرها بمدخلات مناسبة."]
      : template === "worksheet"
        ? [artifact.instructions]
        : ["أجب عن الأسئلة الآتية بخط واضح.", "اقرأ السؤال جيدًا قبل الإجابة، واكتب إجابتك في المساحة المخصصة."],
    sections: groupedSections(artifact.questions, template, scope, artifact, options.blueprint),
    answerKey: artifact.questions.map((question) => ({ questionId: question.id, answer: question.answer, marks: question.marks })),
    rubric: artifact.questions.map((question) => ({ questionId: question.id, text: question.rubric, marks: question.marks })),
    sourceReferences: references,
  };
  const h=artifact.documentHeader;
  if(h){
    document.header={...document.header,title:h.title,showEmblem:h.showEmblem,day:h.day,date:h.date,grade:h.grade??document.header.grade,section:h.section??document.header.section,semester:h.semester??document.header.semester,academicYear:h.academicYear??document.header.academicYear,duration:h.durationMinutes!==undefined?`${arabicDigits(h.durationMinutes)} دقيقة`:document.header.duration};
    if(h.instructions!==undefined)document.instructions=h.instructions.split('\n').filter(line=>line.trim()&&!(practicalTraining&&/اكتب إجابتك في المساحة المخصصة/u.test(line)));
  }
  if (artifact.target === undefined) document.metadata.totalMarks = computeAssessmentMarks(document);
  return document;
}
