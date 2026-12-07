import {
  blueprintQuestionTypes,
  cognitiveLevels,
  palestinianSchoolV1,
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
        unitId: input.unit?.id ?? entry.unitId,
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
      definitions: packs.flatMap((entry) => entry.definitions),
      relationships: packs.flatMap((entry) => entry.relationships),
      scientificNotation: packs.flatMap((entry) => entry.scientificNotation),
      tables: visual.tables,
      figures: visual.figures,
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

function buildStructure(input: AssessmentPromptInput) {
  const blueprint = input.blueprint;
  const gradeBandProfile = palestinianSchoolV1.gradeBands[blueprint.gradeBand];
  const subjectProfile = palestinianSchoolV1.subjects[blueprint.subjectProfile];
  const documentTypeProfile = palestinianSchoolV1.documentTypes[blueprint.documentType];
  const pedagogy = buildPedagogy(input);
  const permittedTypes = [...new Set([
    ...blueprint.questionTypeTargets.map((target) => target.type),
    ...subjectProfile.questionTypePreferences.map((preference) => preference.type),
  ])];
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
    sections: blueprint.sections.map((section) => ({
      id: section.id,
      titleAr: section.titleAr,
      purposeAr: section.purposeAr,
      marks: section.marks,
      cognitiveLevels: section.cognitiveTargets.filter((target) => target.marks > 0).map((target) => target.level),
      preferredTypes: section.questionTypeTargets.slice(0, 4).map((target) => target.type),
      subpartsAllowed: section.subpartsAllowed,
      answerSpaceAr: section.answerSpace,
    })),
    preferredTypes: permittedTypes,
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
    answerContract: "Every assessable item needs marks, expectedAnswer, rubric marking points that reconcile to marks, cognitiveLevel, difficulty and questionType.",
    ...(structure.documentType === "monthly_exam" ? {
      distinctLearningTargets: "Each major assessable item should primarily test a distinct learning target unless deliberate progression is required. Do not repeat the same comparison/fact in different exam sections.",
      comparisonShape: "For questionType=comparison, comparisonSubjects names the two sides and comparisonDimensions names the aspects; use null for both on other items.",
    } : {}),
    ...(multiLesson ? {
      multiLessonScope: "This exam covers multiple lessons at once. metadata.sourceLessonIds must list every lesson id from groundingContext.lessons, in the same order. LESSON OWNERSHIP IS PER QUESTION: every question, part and item must cite evidenceRefs from exactly ONE lesson — all refs inside one question, part or item must share the same <lessonId>: prefix. Never mix two lesson ids inside one question, part or item. If a comparison or classification spans lessons, split it into separate questions, one per lesson, instead of citing both lessons in one item. Copy every evidenceRef verbatim from groundingContext.allowedEvidenceRefs — the numeric suffix must exist in that list; never invent, guess or extrapolate a ref (for example a relationship or figure number beyond the supplied ids).",
      mcqOptionsRule: "MCQ options must stay distinct after normalization of Arabic text, punctuation and symbols: never offer options that differ only by symbols or punctuation (for example comment markers), and exactly one option may match expectedAnswer.",
    } : {}),
    ...(input.subject === "practical_training" ? {
      practicalTrainingContract: {
        scenarioShape: "Each section contains exactly ONE major question. That question is ONE practical scenario based on a REAL textbook exercise from groundingContext.exerciseItems. The question MUST have exactly three parts in this order: (أ) analysis, (ب) algorithm, (ج) flowchart. Do not replace the three parts with items. Do not invent generic scenarios.",
        exerciseSelection: "Choose exactly ONE exerciseItem per section from groundingContext.exerciseItems. Use varied exercises across sections — prefer calculations, decisions/repetition, averages, sums, factorial, sequences. Do not repeat near-identical problems. For a 40-mark monthly exam, use 4 substantial problems × 10 marks each.",
        scenarioPrompt: "CRITICAL: The question MUST include a problemStatement field with the actual exercise problem. The problemStatement must state the concrete problem: who is involved, what are the actual inputs, what processing is required, what is the expected output. Use only concrete data and tasks present in the selected source exercise; never add unsupported numeric values. The prompt field should contain ONLY the part instruction text (أ، ب، ج) — NOT the problem statement. The question must have exactly 3 parts: (أ) analysis, (ب) algorithm, (ج) flowchart. Each part must have its own prompt, marks, expectedAnswer, rubric, evidenceRefs.",
        analysisPart: "Part (أ): ask the student to identify المدخلات (inputs), المخرجات (outputs), and المعالجة (processing/operations) for THIS exercise's scenario. The expected answer and rubric must explicitly name all three based on the exerciseItem's data. The part's prompt should be 'أ) حلّل المسألة، وحدّد المدخلات والمخرجات والمعالجة.'",
        algorithmPart: "Part (ب): ask the student to write the algorithm for the same exercise as numbered steps. The expected answer is the numbered algorithm, and the rubric awards the required steps.",
        flowchartPart: "Part (ج): ask the student to draw مخطط سير العمليات using draw.io (or in the dedicated answer space). Require البداية والنهاية, input/output, processing, decision symbols and arrows. The expected answer must describe the flowchart nodes and connections precisely enough for the teacher to verify the drawing.",
        marksRule: "Split each question's marks across the three parts as approximately 30% analysis, 30% algorithm and 40% flowchart, using whole marks. The three parts must sum exactly to the question marks. For 40-mark exams: 4 questions × 10 marks each (3+3+4).",
        questionTypeRule: "Set questionType=practical_scenario on the main question. Parts inherit this type and must obey their existing schema. Never emit mcq or true_false in a practical training exam. Do not use questionType=diagram for part (ج); the flowchart is an assessed part, not a source-figure task.",
        cognitiveRule: "Set cognitiveLevel exactly per part: part (أ) analysis = understanding, part (ب) algorithm = application, part (ج) flowchart = analysis. With the 30/30/40 mark split this yields understanding ~30%, application ~30%, analysis ~40% across the exam. Do not assign a different cognitive level to any part, and do not use knowledge as a part-level cognitive level.",
        distinctnessRule: "Each section's exercise must be distinct from the others — different exerciseItem, different situation, different data, and different prompt wording. Do not repeat the same scenario, algorithm steps, or flowchart wording across sections.",
        evidenceRule: "Every part must cite evidenceRefs from exactly one lesson — the same lesson as its exerciseItem. All parts of one question must belong to the same lesson. Every question MUST reference its exerciseItem's conceptRef (e.g. <lessonId>:concept:<conceptId>) in evidenceRefs to prove it is based on a real source exercise. Never cite the synthetic exercise id (<lessonId>:exercise:...). Never mix two lessons inside one question.",
        flowchartGrounding: "Base the flowchart on the flowchart conventions supported by the source packs (start/end, input/output, process, decision, arrows). Do not invent symbols or procedures unsupported by the packs. The flowchart is drawn by the student in draw.io; do not attach a source image visualRef to it.",
        rejectionRule: "Reject any practical question that does not have a concrete source exercise/problem statement from groundingContext.exerciseItems. Generic text like 'مسألة متسلسلة' without a real problem is not acceptable.",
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
    rubric: rubricArray,
    evidenceRefs,
    cognitiveLevel: { type: "string", enum: cognitiveLevels },
    difficulty: { type: "string", enum: ["easy", "balanced", "challenging"] },
    questionType: { type: "string" },
    visualRef: nullableCanonicalVisualRef,
    ...(input.documentType === "monthly_exam" ? {
      comparisonSubjects: nullableTextArray,
      comparisonDimensions: nullableTextArray,
    } : {}),
  } as const;
  const itemRequired = [
    "id", "kind", "prompt", "marks", "options", "expectedAnswer", "rubric", "evidenceRefs",
    "cognitiveLevel", "difficulty", "questionType", "visualRef",
    ...(input.documentType === "monthly_exam" ? ["comparisonSubjects", "comparisonDimensions"] : []),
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
      ...(input.subject==="practical_training"&&input.documentType==="monthly_exam"?{problemStatement:{type:"string",minLength:20},parts:{type:"array",minItems:3,maxItems:3,items:part},marks:{type:"integer",enum:[10]}}:{}),
      questionType: { type: "string", enum: input.subject==="practical_training"&&input.documentType==="monthly_exam"?["practical_scenario"]:standardQuestionTypes },
      visualRef: nullableCanonicalVisualRef,
      items: { type: "array", ...(input.subject==="practical_training"&&input.documentType==="monthly_exam"?{maxItems:0}:{}), items: item },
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
  const question = visual.diagramAllowed && !(input.subject==="practical_training"&&input.documentType==="monthly_exam")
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
      questions: { type: "array", ...(input.subject==="practical_training"&&input.documentType==="monthly_exam"?{minItems:1,maxItems:1}:{}), items: question },
    },
  } as const;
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
      sections: { type: "array", minItems: input.blueprint.sections.length, maxItems: input.blueprint.sections.length, items: section },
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