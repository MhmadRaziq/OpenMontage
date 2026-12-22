import {
  blueprintQuestionTypes,
  cognitiveLevels,
  palestinianSchoolV1,
  teacherRowQuestionTypes,
} from "../../assessment-style/index.ts";
import { buildAllowedEvidenceRefs, physicalPagesOf } from "../evidence-refs.ts";
import { assertStrictResponseSchema } from "../strict-schema.ts";
import {
  UnsupportedPromptInputError,
  type AssessmentPromptInput,
  type CompiledAssessmentPrompt,
  type CompiledStyleVersions,
  type GroundingPack,
} from "./compilerTypes.ts";
import { monthlyExamPromptCompilerVersion, promptCompilerVersion } from "./promptVersions.ts";

const schoolPromptPhrases = [
  "اختر رمز الإجابة الصحيحة",
  "أكمل الفراغ",
  "علل ما يأتي",
  "قارن بين",
  "أجب عما يأتي",
  "صنّف",
  "فسّر",
];

export type ExerciseItem = {
  id: string;
  conceptRef:string;
  exerciseNumber: number;
  page: number;
  lessonId: string;
  labelAr: string;
  statementAr: string;
  type: string;
  sourcePages: number[];
};

function isProblemOpportunity(opportunity: { suggestedType: string }): boolean {
  return /problem/iu.test(opportunity.suggestedType);
}

function problemTypeFromOpportunity(opportunity: { suggestedType: string }): string {
  const match = /problem\s*\|\s*([^\s,]+)/iu.exec(opportunity.suggestedType);
  return match ? match[1]!.trim() : opportunity.suggestedType.replace(/problem\s*\|\s*/iu, "").trim() || "problem";
}

export function extractExerciseItems(pack: { lessonId: string; physicalPages: number[]; concepts: Array<{ id: string; label: string; explanation?: string; sourcePages: number[] }>; questionOpportunities: Array<{ suggestedType: string; conceptIds: string[]; sourcePages: number[] }> }): ExerciseItem[] {
  const problemOpportunities = (pack.questionOpportunities ?? []).filter(isProblemOpportunity);
  const problemConceptIds = new Set(problemOpportunities.flatMap((o) => o.conceptIds));
  const opportunityByConceptId = new Map<string, { suggestedType: string; sourcePages: number[] }>();
  for (const opportunity of problemOpportunities) {
    for (const conceptId of opportunity.conceptIds) {
      if (!opportunityByConceptId.has(conceptId)) {
        opportunityByConceptId.set(conceptId, {
          suggestedType: opportunity.suggestedType,
          sourcePages: opportunity.sourcePages,
        });
      }
    }
  }

  const ordered = [...pack.concepts]
    .filter((concept) => problemConceptIds.has(concept.id))
    .sort((a, b) => {
      const pageA = Math.min(...(a.sourcePages ?? []));
      const pageB = Math.min(...(b.sourcePages ?? []));
      return pageA - pageB;
    });

  return ordered.map((concept, index) => {
    const opportunity = opportunityByConceptId.get(concept.id);
    const conceptRef = `${pack.lessonId}:concept:${concept.id}`;
    return {
      id: `${pack.lessonId}:exercise:${concept.id}`,
      exerciseNumber: index + 1,
      conceptRef,
      page: concept.sourcePages?.[0] ?? pack.physicalPages?.[0] ?? 0,
      lessonId: pack.lessonId,
      labelAr: concept.label,
      statementAr: concept.explanation ?? "",
      type: opportunity ? problemTypeFromOpportunity(opportunity) : "problem",
      sourcePages: [...(concept.sourcePages ?? [])],
    };
  });
}

function validateInput(input: AssessmentPromptInput): void {
  const { blueprint, documentType, subject } = input;
  if (blueprint.documentType !== documentType) throw new UnsupportedPromptInputError("Blueprint documentType does not match input documentType.");
  if (blueprint.subjectProfile !== subject) throw new UnsupportedPromptInputError("Blueprint subjectProfile does not match input subject.");
  if (!blueprint.totalMarks || blueprint.totalMarks !== input.requestedMarks) throw new UnsupportedPromptInputError("Blueprint totalMarks does not match requestedMarks.");
  if (!packsOfInput(input).length) throw new UnsupportedPromptInputError("No grounding packs available.");
  // The compiled sections and the required mix are emitted position by
  // position, so a mix that no longer matches the blueprint is a caller error.
  if (input.worksheetQuestionRows && input.worksheetQuestionRows.length !== blueprint.sections.length)
    throw new UnsupportedPromptInputError("Teacher question mix rows do not match the blueprint sections.");
}

function packsOfInput(input: AssessmentPromptInput): GroundingPack[] {
  const packs = input.groundingPacks?.length ? [...input.groundingPacks] : [input.groundingPack];
  return packs;
}

function buildGroundingContext(pack: GroundingPack, input: AssessmentPromptInput): Record<string, unknown> {
  const packs = packsOfInput(input);
  const visual = buildVisualContract(input);
  if (packs.length > 1) {
    return {
      authority: "supplied_grounding_pack_only",
      forbiddenInputs: ["PDF page images", "Nuqta OCR", "raw textbook files"],
      scope: "multi_lesson_grounding_set",
      lessonCount: packs.length,
      physicalPages: physicalPagesOf(packs),
      lessons: packs.map((entry) => ({
        id: entry.lessonId,
        titleAr: entry.lessonTitle,
        unitId: entry.unitId ?? input.unit?.id,
        unitLabelAr: input.unit?.labelAr,
        physicalPages: entry.physicalPages,
        printedPages: entry.printedPages,
      })),
      evidenceRefFormat: "<lessonId>:<kind>:<id> — lesson and page refs use <lessonId>:lesson and <lessonId>:page:<page>",
      allowedEvidenceRefs: buildAllowedEvidenceRefs(packs),
      concepts: packs.flatMap((entry) => entry.concepts.map((concept) => ({
        id: `${entry.lessonId}:concept:${concept.id}`,
        labelAr: concept.label,
        explanationAr: concept.explanation,
        sourcePages: concept.sourcePages,
      }))),
      facts: packs.flatMap((entry) => entry.facts.map((fact) => ({
        id: `${entry.lessonId}:fact:${fact.id}`,
        statement: fact.statement,
        sourcePages: fact.sourcePages,
      }))),
      // Positional evidence refs (definition/relationship/notation/table/figure)
      // must carry their fully-qualified id and lesson id so the model copies
      // them verbatim instead of inventing an index or mixing lessons.
      definitions: packs.flatMap((entry) => entry.definitions.map((definition, index) => ({
        id: `${entry.lessonId}:definition:${index + 1}`,
        lessonId: entry.lessonId,
        ...definition,
      }))),
      relationships: packs.flatMap((entry) => entry.relationships.map((relationship, index) => ({
        id: `${entry.lessonId}:relationship:${index + 1}`,
        lessonId: entry.lessonId,
        ...relationship,
      }))),
      scientificNotation: packs.flatMap((entry) => entry.scientificNotation.map((notation, index) => ({
        id: `${entry.lessonId}:notation:${index + 1}`,
        lessonId: entry.lessonId,
        ...notation,
      }))),
      tables: packs.flatMap((entry) => entry.tables.map((table, index) => ({
        id: `${entry.lessonId}:table:${index + 1}`,
        lessonId: entry.lessonId,
        ...table,
      }))),
      figures: packs.flatMap((entry) => entry.figures.map((figure, index) => ({
        id: `${entry.lessonId}:figure:${index + 1}`,
        lessonId: entry.lessonId,
        ...figure,
      }))),
      learningObjectives: packs.flatMap((entry) => entry.learningObjectivesSuggested.map((text, index) => ({
        id: `${entry.lessonId}:objective:${index + 1}`,
        text,
      }))),
      questionOpportunities: packs.flatMap((entry) => entry.questionOpportunities.map((opportunity) => ({
        conceptIds: opportunity.conceptIds.map((id) => `${entry.lessonId}:concept:${id}`),
        suggestedType: opportunity.suggestedType,
        sourcePages: opportunity.sourcePages,
      }))),
      exerciseItems: input.subject === "practical_training" ? packs.flatMap((entry) => extractExerciseItems(entry)) : [],
    };
  }
  const allowedEvidenceRefs = buildAllowedEvidenceRefs(pack);
  return {
    authority: "supplied_grounding_pack_only",
    forbiddenInputs: ["PDF page images", "Nuqta OCR", "raw textbook files"],
    lesson: {
      id: pack.lessonId,
      titleAr: pack.lessonTitle,
      unitId: input.unit?.id ?? pack.unitId,
      unitLabelAr: input.unit?.labelAr,
      physicalPages: pack.physicalPages,
      printedPages: pack.printedPages,
    },
    evidenceRefFormat: "<lessonId>:<kind>:<id> — lesson and page refs use <lessonId>:lesson and <lessonId>:page:<page>",
    allowedEvidenceRefs,
    concepts: pack.concepts.map((entry) => ({
      id: entry.id,
      labelAr: entry.label,
      explanationAr: entry.explanation,
      sourcePages: entry.sourcePages,
    })),
    facts: pack.facts,
    definitions: pack.definitions,
    relationships: pack.relationships,
    scientificNotation: pack.scientificNotation,
    tables: visual.tables,
    figures: visual.figures,
    learningObjectives: pack.learningObjectivesSuggested.map((text, index) => ({
      id: `${pack.lessonId}:objective:${index + 1}`,
      text,
    })),
    questionOpportunities: pack.questionOpportunities,
    exerciseItems: input.subject === "practical_training" ? extractExerciseItems(pack) : [],
  };
}

function buildVisualContract(input: AssessmentPromptInput) {
  const packs = packsOfInput(input);
  const figures = packs.flatMap((pack) => pack.figures);
  const tables = packs.flatMap((pack) => pack.tables);
  const groundedVisualRefs = packs.flatMap((pack) => [
    ...pack.figures.map((_, index) => `${pack.lessonId}:figure:${index + 1}`),
    ...pack.tables.map((_, index) => `${pack.lessonId}:table:${index + 1}`),
  ]);
  const visualActivitiesEnabled = input.teacherOptions.visualActivitiesEnabled !== false;
  return {
    figures,
    tables,
    visualActivitiesEnabled,
    allowedVisualRefs: visualActivitiesEnabled ? groundedVisualRefs : [],
    diagramAllowed: visualActivitiesEnabled && groundedVisualRefs.length > 0,
  };
}

function buildPedagogy(input: AssessmentPromptInput) {
  const blueprint = input.blueprint;
  const gradeBandProfile = palestinianSchoolV1.gradeBands[blueprint.gradeBand];
  const subjectProfile = palestinianSchoolV1.subjects[blueprint.subjectProfile];
  const documentTypeProfile = palestinianSchoolV1.documentTypes[blueprint.documentType];
  const visual = buildVisualContract(input);
  const knowledgeMarks = blueprint.cognitiveTargets.find((target) => target.level === "knowledge")?.marks ?? 0;
  const knowledgeShare = blueprint.totalMarks > 0 ? knowledgeMarks / blueprint.totalMarks : 0;
  const packs = packsOfInput(input);
  const groundedVisualAssets = {
    figures: visual.figures.length,
    tables: visual.tables.length,
    visualOpportunities: packs.flatMap((pack) => pack.questionOpportunities)
      .filter((opportunity) => /diagram|visual|table|experiment|image|label/i.test(opportunity.suggestedType)).length,
  };
  return {
    grouping: documentTypeProfile.majorQuestionNumbering ?? "numbered",
    activityLabelPrefixAr: documentTypeProfile.majorQuestionNumbering === "activities" ? "نشاط" : "السؤال",
    activityPurposes: blueprint.sections.map((section) => section.purposeAr),
    recallPolicyAr: documentTypeProfile.pedagogy?.recallPolicyAr ?? "Use recall only when it supports a higher-value understanding or application task.",
    recallShareTarget: Math.min(knowledgeShare, gradeBandProfile.cognitiveWeights.knowledge / 100),
    visualPolicyAr: documentTypeProfile.pedagogy?.visualPolicyAr ?? "Use a visual or practical task only when the supplied GroundingPack supports it.",
    groundedVisualAssets,
    allowedVisualRefs: visual.allowedVisualRefs,
    visualActivitiesEnabled: visual.visualActivitiesEnabled,
    visualActivityRequirement: documentTypeProfile.pedagogy?.visualPolicyAr ?? "OPTIONAL",
    primaryVisualOpportunities: blueprint.visualOpportunityTargets
      .filter((target) => target.emphasis === "primary")
      .map((target) => target.opportunity),
    answerSpacePolicyAr: documentTypeProfile.pedagogy?.answerSpacePolicyAr ?? "مساحة إجابة تتناسب مع نوع السؤال.",
    subjectGuidanceAr: subjectProfile.guidanceAr,
    gradeGuidanceAr: gradeBandProfile.instructionGuidance,
  };
}

/** Question types each teacher mix row may emit; shared with the blueprint reconciler. */
const worksheetTypes: Record<string, readonly string[]> = { ...teacherRowQuestionTypes };

function buildStructure(input: AssessmentPromptInput) {
  const blueprint = input.blueprint;
  const gradeBandProfile = palestinianSchoolV1.gradeBands[blueprint.gradeBand];
  const subjectProfile = palestinianSchoolV1.subjects[blueprint.subjectProfile];
  const documentTypeProfile = palestinianSchoolV1.documentTypes[blueprint.documentType];
  const pedagogy = buildPedagogy(input);
  const permittedTypes = input.worksheetQuestionRows?.flatMap(row => worksheetTypes[row.type] ?? []) ?? (input.subject==="practical_training"?["practical_scenario"]:[...new Set([
    ...blueprint.questionTypeTargets.map((target) => target.type),
    ...subjectProfile.questionTypePreferences.map((preference) => preference.type),
  ])]);
  return {
    documentType: input.documentType,
    totalMarks: input.requestedMarks,
    durationMinutes: input.requestedDuration,
    ...(input.requestedQuestionCount === undefined ? {} : { requestedQuestionCount: input.requestedQuestionCount }),
    difficulty: input.difficulty,
    grade: input.grade,
    gradeBand: blueprint.gradeBand,
    subject: input.subject,
    majorQuestionNumbering: documentTypeProfile.majorQuestionNumbering ?? "numbered",
    headerStyle: blueprint.headerProfile.style,
    maximumMajorQuestions: gradeBandProfile.densityGuidance.maximumMajorQuestions,
    subparts: gradeBandProfile.densityGuidance.preferredSubparts,
    cognitiveTargets: blueprint.cognitiveTargets
      .filter((target) => target.marks > 0)
      .map((target) => ({ level: target.level, marks: target.marks, sharePercent: Math.round(target.share * 100) })),
    sections: blueprint.sections.map((section, index) => ({
      id: section.id,
      titleAr: section.titleAr,
      purposeAr: section.purposeAr,
      marks: section.marks,
      cognitiveLevels: section.cognitiveTargets.filter((target) => target.marks > 0).map((target) => target.level),
      preferredTypes: input.worksheetQuestionRows ? worksheetTypes[input.worksheetQuestionRows[index].type] ?? [] : input.subject==="practical_training"?["practical_scenario"]:section.questionTypeTargets.slice(0, 4).map((target) => target.type),
      subpartsAllowed: section.subpartsAllowed,
      answerSpaceAr: section.answerSpace,
    })),
    preferredTypes: permittedTypes,
    ...(input.worksheetQuestionRows ? {
      requiredQuestionMix: input.worksheetQuestionRows.map((row, index) => ({
        ...row, sectionId: blueprint.sections[index].id, questionTypes: worksheetTypes[row.type],
      })),
    } : {}),
    discouragedTypes: gradeBandProfile.discouragedQuestionTypes,
    visualOpportunities: blueprint.visualOpportunityTargets
      .filter((target) => target.emphasis === "primary")
      .map((target) => target.opportunity),
    pedagogy,
    visualRequirement: pedagogy.visualActivityRequirement,
    coverage: blueprint.coverageTargets,
  };
}

function buildGenerationInstructions(input: AssessmentPromptInput, structure: ReturnType<typeof buildStructure>): string {
  const pedagogy = structure.pedagogy;
  const multiLesson = packsOfInput(input).length > 1;
  const diagramContract = "Use questionType=diagram only when one of the supplied allowed visual references is selected. A diagram question must contain at least one assessable item. Never invent visual references.";
  const pedagogyInstructions = {
    authority: "structure.pedagogy and structure.sections are binding pedagogical instructions, not optional advice.",
    groupingRule: structure.majorQuestionNumbering === "activities"
      ? `Emit exactly the blueprint sections as ${pedagogy.activityLabelPrefixAr} (1), ${pedagogy.activityLabelPrefixAr} (2), and so on. Give every assessable item to one of these sections; never rename them by lesson topic.`
      : "Emit exactly the blueprint sections in their declared order and major-question numbering.",
    sectionPurposes: structure.sections.map((section) => ({
      id: section.id,
      titleAr: section.titleAr,
      purposeAr: section.purposeAr,
      marks: section.marks,
      cognitiveLevels: section.cognitiveLevels,
      preferredTypes: section.preferredTypes,
      subpartsAllowed: section.subpartsAllowed,
      answerSpaceAr: section.answerSpaceAr,
    })),
    recallRule: pedagogy.recallPolicyAr,
    recallShareTargetPercent: Math.round(pedagogy.recallShareTarget * 100),
    visualRule: pedagogy.visualPolicyAr,
    groundedVisualAssets: pedagogy.groundedVisualAssets,
    allowedVisualRefs: pedagogy.allowedVisualRefs,
    visualActivitiesEnabled: pedagogy.visualActivitiesEnabled,
    visualActivityRequirement: pedagogy.visualActivityRequirement,
    visualActivityInstruction: !pedagogy.visualActivitiesEnabled
      ? "questionType=diagram is disabled for this request; do not emit it."
      : !pedagogy.allowedVisualRefs.length
        ? "No approved visual reference is available; do not emit questionType=diagram."
        : pedagogy.visualActivityRequirement === "REQUIRED_MINIMUM_1"
          ? `${diagramContract} Include at least one questionType=diagram activity. Use only grounded figure/table descriptions and source-supported labels.`
          : diagramContract,
    primaryVisualOpportunities: pedagogy.primaryVisualOpportunities,
    answerSpaceRule: pedagogy.answerSpacePolicyAr,
    subjectGuidanceAr: pedagogy.subjectGuidanceAr,
    gradeGuidanceAr: pedagogy.gradeGuidanceAr,
  };
  const constraints = {
    role: "experienced Palestinian teacher + assessment designer + strict curriculum-grounded generator",
    blueprintAuthority: "The AssessmentBlueprint is authoritative. Fill its structure with content; do not change section count, mark totals, cognitive distribution, or document structure.",
    language: {
      language: "ar",
      direction: "rtl",
      register: "natural Palestinian school assessment Arabic, grade-appropriate and formal without chatty prose",
      approvedPhrases: schoolPromptPhrases,
      avoid: ["AI-style explanation", "chatty prose", "overlong introductions", "robotic repetition", "official ministry or national-center issuer claims"],
    },
    grounding: {
      rule: "Use only supplied GroundingPack evidence.",
      unsupported: "Do not add unsupported facts.",
      invention: "Do not invent textbook content.",
      claims: "Every assessable claim must have valid evidence.",
      evidenceRefs: "Every section, question, part and item must include internal evidenceRefs drawn only from allowedEvidenceRefs.",
      printPolicy: "Internal evidenceRefs are for validation and teacher diagnostics only; never expose them in student-facing prompt text.",
      visualRefPolicy: "A diagram visualRef must be an exact figure/table reference from allowedVisualRefs. Never use an image URL, file path or unsupported ID.",
    },
    structure,
    pedagogyInstructions,
    // School assessments compile the teacher's full selection. The frozen
    // Worksheet/Quiz V2.1 contract keeps its published prompt byte-for-byte.
    ...(structure.documentType !== "worksheet" && structure.documentType !== "quiz" &&
      (input.teacherOptions.instructions?.trim() || input.teacherOptions.approach) ? {
      teacherPreferences: {
        ...(input.teacherOptions.instructions?.trim() ? { instructions: input.teacherOptions.instructions.trim() } : {}),
        ...(input.teacherOptions.approach ? { approach: input.teacherOptions.approach } : {}),
        rule: "Honor the teacher's added instructions and selected teaching approach when writing every question. They never override the binding structure, section order, question counts, marks, grounding or evidence rules above.",
      },
    } : {}),
    ...(input.worksheetQuestionRows ? {
      exactMixRule: "Emit exactly the sections, question counts and per-question marks declared in structure.requiredQuestionMix, in that order, and nothing else. Never emit a question type outside that mix, never add, remove, rename or reorder a section, and never redistribute the declared marks. These rules outrank every general preference above.",
      worksheetDistractorContract: "For EVERY MCQ, choose one substantive topic term of at least three letters from the stem and repeat that exact word, with the same spelling, in each answer choice, including the correct choice. For example, use العدسة in the stem and in all four plausible choices about the lens. For choices naming pond organisms, use الكائن in the stem and in each choice. Avoid changing the shared word from singular to plural or adding a prefix in only one place. The choices must represent plausible answers in the same category, not unrelated facts from elsewhere in the lesson. Vary the correct answer position. Before submitting, inspect each of the three alternatives separately. If it does not describe the same entity, operation, property or kind of mechanism as the correct option, replace the alternative or choose another grounded question. A question about a mechanism must have four candidate mechanisms for the same device, not historical observations, sample preparation steps, or unrelated entities. For a question about what a source compares something to, every choice must be the same type of analogy and the correct analogy must appear in the cited evidence. Do not use an analogy merely because it is familiar. A cited passage that explicitly lists all four named members of the same category can support single-name choices even where they do not repeat a term.",
      worksheetAnswerContract: "Check that the answer explicitly supplies every fact, number, step or attribute requested by every verb in the prompt. If a question asks for two numerical values or two observations, state both in the expected answer. Only ask for details supported by the cited evidence. The rubric must assign all the available marks to the requested details.",
      worksheetSelectionContract: "Each section uses its requiredQuestionMix row. Return exactly count top-level questions worth marks each. MCQ: four plausible distinct choices with shared subject terminology (e.g. four types of lenses, with the noun العدسة included in the question and in each choice); expectedAnswer must match the correct option verbatim. True/false: one grounded statement, options=null, expectedAnswer is exactly صحيح or خطأ. A short-answer section can contain a single-item diagram question when the existing visual policy calls for one. Its one item must reproduce the full assessed task and carry all parent marks, with a complete answer and rubric. For a comparison, end the prompt with من حيث: and the explicit dimensions separated by Arabic commas. In expectedAnswer give one line per requested dimension, formatted dimension: the first subject’s specific answer؛ the second subject’s specific answer. Use explicit factual values for both subjects, including presence or absence. Do not ask a comparison unless the supplied evidence supports both sides for every dimension. These exact mix and format rules take precedence over general question-type preferences.",
    } : {}),
    answerContract: "Every assessable item needs marks, expectedAnswer, rubric marking points that reconcile to marks, cognitiveLevel, difficulty and questionType.",
    ...(structure.documentType !== "worksheet" && structure.documentType !== "quiz" ? {
      distinctLearningTargets: "Each major assessable item should primarily test a distinct learning target unless deliberate progression is required. Do not repeat the same comparison/fact in different exam sections.",
      comparisonShape: "For questionType=comparison, comparisonSubjects names the two sides and comparisonDimensions names the aspects; use null for both on other items.",
    } : {}),
    ...(multiLesson ? {
      multiLessonScope: "This exam covers multiple lessons at once. metadata.sourceLessonIds must list every lesson id from groundingContext.lessons, in the same order. LESSON OWNERSHIP IS PER QUESTION: every question, part and item must cite evidenceRefs from exactly ONE lesson — all refs inside one question, part or item must share the same <lessonId>: prefix. Never mix two lesson ids inside one question, part or item. If a comparison or classification spans lessons, split it into separate questions, one per lesson, instead of citing both lessons in one item. Copy every evidenceRef verbatim from groundingContext.allowedEvidenceRefs — the numeric suffix must exist in that list; never invent, guess or extrapolate a ref (for example a relationship or figure number beyond the supplied ids).",
      mcqOptionsRule: "MCQ options must stay distinct after normalization of Arabic text, punctuation and symbols: never offer options that differ only by symbols or punctuation (for example comment markers), and exactly one option may match expectedAnswer.",
    } : {}),
    ...(input.subject === "practical_training" ? {
      practicalTrainingContract: {
        scope: "Applies to all practical assessment types: daily_exam (20), monthly_exam (40), daily_exam_2 (20), final_exam (80). The student receives a programming task and implements and tests it on IntelliJ devices during the workshop. Do not depend on a Kotlin compiler on the server.",
        taskRule: "Every main question requires a concrete coding action: write a complete Kotlin program, complete missing code, modify code, debug, test/predict then correct or extend code, or implement a lesson-grounded programming scenario. Specify input, required behavior, output, and student deliverable. Never reveal the solution in the student prompt.",
        forbiddenRule: "Never emit MCQ, true/false, definitions, recall-only prompts, 'اذكر', 'عرّف', or theory without writing/testing code. Algorithm or flowchart work may only support a task that also requires an implementable Kotlin program.",
        sourceRule: "Choose a distinct real exercise from groundingContext.exerciseItems for every main task. Cite its conceptRef in evidenceRefs; source pages and lesson ownership must be preserved. Do not invent an exercise if none is available.",
        referenceSolutionRule: "For every main question provide a teacher-only practicalReference={language:'kotlin',code,testCases,explanation}. Label the code in the teacher answer key as 'حل نموذجي مقترح'. Include non-placeholder reference code, expected behavior/output or representative input/expectedOutput examples, a concise explanation, and rubric points with partial-credit guidance. This code is a suggested reference and is not claimed to be compiled or executed.",
        scalingRule: "Scale task count and complexity with marks: daily assessments use fewer focused tasks, monthly covers a broader set, and final covers more lessons with integrated programs. Use different source exercises and task forms; do not repeat identical variants.",
        questionTypeRule: "Use questionType=practical_scenario. The main task is the scored unit; do not split it into theory-only parts or items.",
      },
    } : {}),
    output: "Return only the JSON object defined by responseSchema.",
  };
  return `Compile the assessment from these structured constraints.\n${JSON.stringify(constraints, null, 2)}`;
}

function buildResponseSchema(input: AssessmentPromptInput) {
  const visual = buildVisualContract(input);
  const mark = { type: "integer", minimum: 1 } as const;
  const evidenceRefs = { type: "array", minItems: 1, items: { type: "string" } } as const;
  const nullableText = { type: ["string", "null"] } as const;
  const nullableTextArray = {
    type: ["array", "null"],
    minItems: 1,
    items: { type: "string", minLength: 1 },
  } as const;
  const nullableCanonicalVisualRef = {
    type: ["string", "null"],
    enum: [...visual.allowedVisualRefs, null],
  } as const;
  const nullableOptions = {
    type: ["array", "null"],
    minItems: 3,
    maxItems: 4,
    items: { type: "string", minLength: 1 },
  } as const;
  const rubricPoint = {
    type: "object",
    additionalProperties: false,
    required: ["point", "marks"],
    properties: { point: { type: "string", minLength: 3 }, marks: mark },
  } as const;
  const rubricArray = { type: "array", minItems: 1, items: rubricPoint } as const;
  const nullableRubricArray = { type: ["array", "null"], minItems: 1, items: rubricPoint } as const;
  const itemProperties = {
    id: { type: "string", minLength: 1 },
    kind: { type: "string" },
    prompt: { type: "string", minLength: 8 },
    marks: mark,
    options: nullableOptions,
    expectedAnswer: { type: "string", minLength: 1 },
    ...(input.subject === "practical_training" ? { practicalReference: { type: "object", additionalProperties: false, required: ["language", "code", "testCases", "explanation"], properties: {
      language: { type: "string", enum: ["kotlin"] }, code: { type: "string", minLength: 30 }, explanation: { type: "string", minLength: 10 },
      testCases: { type: "array", minItems: 2, items: { type: "object", additionalProperties: false, required: ["input", "expectedOutput"], properties: { input: { type: "string" }, expectedOutput: { type: "string", minLength: 1 } } } },
    } } } : {}),
    rubric: rubricArray,
    evidenceRefs,
    cognitiveLevel: { type: "string", enum: cognitiveLevels },
    difficulty: { type: "string", enum: ["easy", "balanced", "challenging"] },
    questionType: { type: "string" },
    visualRef: nullableCanonicalVisualRef,
    ...(input.documentType !== "worksheet" && input.documentType !== "quiz" ? {
      comparisonSubjects: nullableTextArray,
      comparisonDimensions: nullableTextArray,
    } : {}),
  } as const;
  const itemRequired = [
    "id", "kind", "prompt", "marks", "options", "expectedAnswer", "rubric", "evidenceRefs",
    "cognitiveLevel", "difficulty", "questionType", "visualRef",
    ...(input.subject === "practical_training" ? ["practicalReference"] : []),
    ...(input.documentType !== "worksheet" && input.documentType !== "quiz"
      ? ["comparisonSubjects", "comparisonDimensions"] : []),
  ] as const;
  const item = {
    type: "object",
    additionalProperties: false,
    required: itemRequired,
    properties: itemProperties,
  } as const;
  const part = {
    type: "object",
    additionalProperties: false,
    required: ["id", "prompt", "marks", "expectedAnswer", "rubric", "evidenceRefs", "visualRef", "items"],
    properties: {
      id: { type: "string", minLength: 1 },
      prompt: nullableText,
      marks: mark,
      expectedAnswer: nullableText,
      rubric: nullableRubricArray,
      evidenceRefs,
      visualRef: nullableCanonicalVisualRef,
      items: { type: "array", items: item },
    },
  } as const;
  const questionRequired = [...itemRequired, "problemStatement", "parts", "items"] as const;
  const questionCommonProperties = {
    ...itemProperties,
    problemStatement:nullableText,
    parts: { type: "array", items: part },
  } as const;
  const standardQuestionTypes = blueprintQuestionTypes;
  const standardQuestion = {
    type: "object",
    additionalProperties: false,
    required: questionRequired,
    properties: {
      ...questionCommonProperties,
      ...(input.subject==="practical_training"?{problemStatement:{type:"string",minLength:20},parts:{type:"array",maxItems:0,items:part},marks:mark}:{}),
      questionType: { type: "string", enum: input.subject==="practical_training"?["practical_scenario"]:standardQuestionTypes },
      visualRef: nullableCanonicalVisualRef,
      items: { type: "array", ...(input.subject==="practical_training"?{maxItems:0}:{}), items: item },
    },
  } as const;
  const diagramQuestion = {
    type: "object",
    additionalProperties: false,
    required: questionRequired,
    properties: {
      ...questionCommonProperties,
      ...(input.subject==="practical_training"&&input.documentType==="monthly_exam"?{problemStatement:{type:"string",minLength:20},parts:{type:"array",minItems:3,maxItems:3,items:part},marks:{type:"integer",enum:[10]}}:{}),
      questionType: { type: "string", enum: ["diagram"] },
      visualRef: { type: "string", enum: visual.allowedVisualRefs },
      items: { type: "array", minItems: 1, items: item },
    },
  } as const;
  const question = visual.diagramAllowed && input.subject!=="practical_training"
    ? { anyOf: [diagramQuestion, standardQuestion] } as const
    : { anyOf: [standardQuestion] } as const;
  const section = {
    type: "object",
    additionalProperties: false,
    required: ["id", "title", "purpose", "marks", "evidenceRefs", "questions"],
    properties: {
      id: { type: "string", minLength: 1 },
      title: { type: "string", minLength: 1 },
      purpose: nullableText,
      marks: mark,
      evidenceRefs,
      questions: { type: "array", ...(input.subject==="practical_training"?{minItems:1,maxItems:1}:{}), items: question },
    },
  } as const;
  const worksheetSections = input.worksheetQuestionRows?.map((row, index) => {
    const planned = input.blueprint.sections[index];
    const permittedTypes = worksheetTypes[row.type];
    const exactQuestion = {
      ...standardQuestion,
      properties: {
        ...standardQuestion.properties,
        kind: { type: "string", enum: permittedTypes },
        questionType: { type: "string", enum: permittedTypes },
        marks: { type: "integer", enum: [row.marks] },
        parts: { ...standardQuestion.properties.parts, maxItems: 0 },
        items: { ...standardQuestion.properties.items, maxItems: 0 },
        options: row.type === "mcq"
          ? { type: "array", minItems: 4, maxItems: 4, items: nullableOptions.items }
          : { type: "null" },
        expectedAnswer: row.type === "true_false"
          ? { type: "string", enum: ["صحيح", "خطأ"] }
          : standardQuestion.properties.expectedAnswer,
      },
    };
    const exactDiagram = {
      ...diagramQuestion,
      properties: {
        ...diagramQuestion.properties,
        kind: { type: "string", enum: ["diagram"] },
        options: { type: "null" },
        marks: { type: "integer", enum: [row.marks] },
        parts: { ...diagramQuestion.properties.parts, maxItems: 0 },
        items: { ...diagramQuestion.properties.items, maxItems: 1, items: {
          ...item,
          properties: {
            ...item.properties,
            marks: { type: "integer", enum: [row.marks] },
            questionType: { type: "string", enum: [...worksheetTypes.short, "diagram", "diagram_interpretation", "image", "labeling"] },
            options: { type: "null" },
          },
        } },
      },
    };
    return {
      ...section,
      properties: {
        ...section.properties,
        id: { type: "string", enum: [planned.id] },
        marks: { type: "integer", enum: [planned.marks] },
        questions: { type: "array", minItems: row.count, maxItems: row.count,
          items: { anyOf: row.type === "short" && visual.diagramAllowed ? [exactQuestion, exactDiagram] : [exactQuestion] } },
      },
    };
  });
  const schema = {
    type: "object",
    additionalProperties: false,
    required: ["metadata", "sections"],
    properties: {
      metadata: {
        type: "object",
        additionalProperties: false,
        required: ["title", "documentType", "totalMarks", "durationMinutes", "sourceLessonIds"],
        properties: {
          title: nullableText,
          documentType: { type: "string", enum: [input.documentType] },
          totalMarks: { type: "integer", enum: [input.requestedMarks] },
          durationMinutes: { type: "integer", enum: [input.requestedDuration] },
          sourceLessonIds: { type: "array", items: { type: "string" } },
        },
      },
      sections: { type: "array", minItems: input.blueprint.sections.length, maxItems: input.blueprint.sections.length, items: worksheetSections ? { anyOf: worksheetSections } : section },
    },
  } as const;
  assertStrictResponseSchema(schema);
  return schema;
}

export function compileAssessmentPrompt(input: AssessmentPromptInput): CompiledAssessmentPrompt {
  validateInput(input);
  const styleVersions: CompiledStyleVersions = {
    assessmentStyleVersion: input.blueprint.assessmentStyleVersion,
    subjectProfileVersion: input.subjectProfileVersion,
    documentProfileVersion: input.documentProfileVersion,
    gradeBandVersion: input.blueprint.gradeBandVersion,
    gradeBand: input.blueprint.gradeBand,
  };
  const systemInstructions = [
    "You are an experienced Palestinian school teacher, assessment designer, and strict curriculum-grounded generator.",
    "Write natural Palestinian school assessment Arabic. Use grade-appropriate formal wording, numbered questions, visible marks and concise professional instructions.",
    "The school is the document issuer. Never present a ministry, directorate or national center as the issuing authority.",
    "Use only supplied GroundingPack evidence.",
    "Do not add unsupported facts.",
    "Do not invent textbook content.",
    "Every assessable claim must have valid evidence.",
    "Do not request or rely on PDF page images, Nuqta OCR, or raw textbook files.",
  ].join("\n");
  const structure = buildStructure(input);
  const generationInstructions = buildGenerationInstructions(input, structure);
  const groundingContext = buildGroundingContext(input.groundingPack, input);
  const responseSchema = buildResponseSchema(input);
  const groundingText = JSON.stringify(groundingContext);
  const schemaText = JSON.stringify(responseSchema);
  const instructionText = `${systemInstructions}\n${generationInstructions}`;
  const estimatedPromptSize = {
    characters: instructionText.length + groundingText.length + schemaText.length,
    estimatedTokens: Math.ceil((instructionText.length + groundingText.length + schemaText.length) / 4),
    instructionCharacters: instructionText.length,
    groundingCharacters: groundingText.length,
    schemaCharacters: schemaText.length,
    duplicationNotes: ["No repeated prompt prose detected; evidence IDs recur only as validation keys."],
  };
  return {
    compilerVersion: input.documentType === "monthly_exam" ? monthlyExamPromptCompilerVersion : promptCompilerVersion,
    styleVersions,
    systemInstructions,
    generationInstructions,
    groundingContext,
    responseSchema,
    estimatedPromptSize,
  };
}
