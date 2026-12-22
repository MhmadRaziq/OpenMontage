import type { AssessmentBlueprint, GradeBandId } from "../../assessment-style/index.ts";
import { buildEvidenceCatalog, evidenceKindOf, lessonIdsOf, normalizeArabicText, type GroundingSet } from "../evidence-refs.ts";
import type { GeneratedAssessmentResponse, QualityFinding } from "./qualityTypes.ts";
import { collectAssessableNodes, expectedAnswerOf, finding, jaccard, normalizeKey, normalizeRubric, tokenSet } from "./normalize.ts";

const openResponseTypes = new Set([
  "short_answer", "definition", "explanation", "comparison", "calculation", "word_problem",
  "multi_step_calculation", "representation", "proof", "experiment", "procedure", "sequencing",
  "table", "image", "diagram_interpretation", "extended_response", "reading_comprehension",
  "vocabulary", "grammar", "extraction", "parsing", "spelling", "rhetoric", "expression",
  "reference", "writing", "text_interpretation", "practical_scenario", "diagnosis", "safety_scenario",
]);

const subjectDisallowed: Record<string, string[]> = {
  science: ["parsing", "rhetoric", "reading_comprehension"],
  mathematics: ["reading_comprehension", "parsing", "rhetoric", "vocabulary", "extraction"],
  arabic: ["calculation", "multi_step_calculation", "proof", "diagram_interpretation", "map_interpretation"],
  english: ["parsing", "calculation", "multi_step_calculation", "proof"],
  islamic: ["calculation", "multi_step_calculation", "diagram_interpretation"],
  social_studies: ["proof", "multi_step_calculation", "parsing"],
  technology: ["parsing", "rhetoric", "proof"],
  vocational: ["parsing", "rhetoric", "proof"],
  practical_training: ["parsing", "rhetoric", "proof", "reading_comprehension", "vocabulary", "grammar", "spelling"],
};

const gradeDisallowed: Record<GradeBandId, string[]> = {
  "grades-1-4": ["extended_response", "proof", "multi_step_calculation", "diagnosis"],
  "grades-5-7": ["proof", "diagnosis"],
  "grades-8-10": [],
  "grades-11-12": [],
};

const trueAnswerKeys = new Set(["صحيح", "صحيح", "true", "صح"]);
const falseAnswerKeys = new Set(["خطا", "خطأ", "false", "خطأ"]);

function majorQuestionPath(path: string): string {
  const match = /^sections\[\d+\]\.questions\[\d+\]/u.exec(path);
  return match ? match[0] : path;
}

function trueFalseAnswerKind(answer: string): "true" | "false" | undefined {
  const key = normalizeKey(answer);
  if (trueAnswerKeys.has(key)) return "true";
  if (falseAnswerKeys.has(key)) return "false";
  return undefined;
}

/** The cited source can group named alternatives even when the stem names only their category. */
function worksheetOptionsInCitedList(prompt: string, options: string[], refs: string[], catalog: ReturnType<typeof buildEvidenceCatalog>) {
  if (options.length !== 4 || options.some(option => !/^[\p{L}]+$/u.test(option))) return false;
  return refs.some(ref => {
    const entry = catalog.get(ref);
    if (entry?.kind !== "concept") return false;
    const category = normalizeKey(entry.text.split(".")[0]);
    if (!category || !normalizeKey(prompt).includes(category)) return false;
    const suffix = /(?:^|\s)(?:منها|من أمثلتها)\s+([^.!؟؛\n]+)/u.exec(entry.text)?.[1];
    if (!suffix) return false;
    const list = suffix.split(/،\s*(?:كما|بينما|لكن|أما|ثم)\s/u)[0]
      .split(/\s*[،,]\s*|\s+و(?=\S)/u)
      .map(value => normalizeKey(value).replace(/^و(?=ال)/u, ""));
    return options.every(option => list.includes(option));
  });
}

export function validateQuestionQuality(options: {
  response: GeneratedAssessmentResponse;
  blueprint: AssessmentBlueprint;
  groundingPack: GroundingSet;
  subject: string;
  strictRubric: boolean;
  strictDistractors?: boolean;
}): QualityFinding[] {
  const { response, blueprint, groundingPack, subject, strictRubric, strictDistractors = true } = options;
  const findings: QualityFinding[] = [];
  const nodes = collectAssessableNodes(response);
  const catalog = buildEvidenceCatalog(groundingPack);
  const allowed = new Set(catalog.keys());
  const allowedLessonIds = lessonIdsOf(groundingPack);
  const correctPositions: number[] = [];
  const tfHits = new Map<string, number>();

  for (const node of nodes) {
    const prompt = node.prompt.trim();
    if (!prompt || prompt.length < 8) {
      findings.push(finding("FAIL", "questionQuality", "unclear_prompt", "Question prompt is missing or too short to be answerable.", node.path));
    } else if (prompt.length > 320) {
      findings.push(finding("WARNING", "questionQuality", "overlong_prompt", "Question prompt is unusually long; shorten it without removing evidence.", node.path));
    }
    if (/lorem|todo|placeholder|اكتب سؤال|نص تجريبي/iu.test(prompt)) {
      findings.push(finding("FAIL", "questionQuality", "placeholder_prompt", "Question prompt still contains placeholder text.", node.path));
    }

    if (!node.evidenceRefs.length) {
      findings.push(finding("FAIL", "grounding", "missing_evidence_refs", "Assessable item has no internal evidence references.", node.path));
    }
    for (const ref of node.evidenceRefs) {
      if (!allowed.has(ref)) {
        findings.push(finding("FAIL", "grounding", "unsupported_evidence_ref", `Unsupported evidence reference: ${ref}.`, node.path));
      }
      if (!allowedLessonIds.some((lessonId) => ref.startsWith(`${lessonId}:`))) {
        findings.push(finding("FAIL", "grounding", "evidence_wrong_lesson", `Evidence reference belongs to another lesson: ${ref}.`, node.path));
      }
      tfHits.set(ref, (tfHits.get(ref) ?? 0) + 1);
    }
    // Strict lesson ownership: a question, part or item supports exactly one
    // sourceLessonId, so all of its refs must come from the same lesson.
    // Cross-lesson comparisons must be split into per-lesson questions.
    const refLessons = new Set(
      node.evidenceRefs
        .map((ref) => allowedLessonIds.find((lessonId) => ref.startsWith(`${lessonId}:`)))
        .filter((lessonId): lessonId is string => lessonId !== undefined),
    );
    if (refLessons.size > 1) {
      findings.push(finding("FAIL", "grounding", "cross_lesson_evidence",
        "Question cites evidence from more than one lesson; split it into one question per lesson.", node.path));
    }

    const answer = expectedAnswerOf(node);
    if (!answer || !answer.trim()) {
      findings.push(finding("FAIL", "questionQuality", "missing_expected_answer", "Assessable item is missing expectedAnswer.", node.path));
    }

    if (node.kind === "mcq") {
      const options = node.options;
      if (options.length < 3) {
        findings.push(finding("FAIL", "questionQuality", "too_few_options", "MCQ must offer at least three options.", node.path));
      } else if (options.length > 4) {
        findings.push(finding("WARNING", "questionQuality", "too_many_options", "MCQ offers more than four options.", node.path));
      }
      const normalizedOptions = options.map(normalizeKey);
      if (new Set(normalizedOptions).size !== normalizedOptions.length) {
        findings.push(finding("FAIL", "questionQuality", "duplicate_options", "MCQ contains duplicated options.", node.path));
      }
      if (answer) {
        const normalizedAnswer = normalizeKey(answer);
        const correctIndexes = normalizedOptions.flatMap((option, index) => option === normalizedAnswer ? [index] : []);
        if (!correctIndexes.length) {
          findings.push(finding("FAIL", "questionQuality", "correct_answer_not_in_options", "MCQ expectedAnswer does not match any option.", node.path));
        } else {
          if (correctIndexes.length > 1) {
            findings.push(finding("FAIL", "questionQuality", "ambiguous_mcq", "MCQ has more than one intended correct option.", node.path));
          }
          correctPositions.push(correctIndexes[0]!);
        }
        const domainText = [
          prompt,
          answer,
          ...node.evidenceRefs.map((ref) => catalog.get(ref)?.text ?? ""),
        ].join(" ");
        const domainTokens = tokenSet(domainText);
        const citedList = blueprint.documentType === "worksheet" &&
          worksheetOptionsInCitedList(prompt, normalizedOptions, node.evidenceRefs, catalog);
        for (const [index, option] of options.entries()) {
          if (normalizeKey(option) === normalizedAnswer) continue;
          const optionTokens = tokenSet(option);
          const sharesDomain = [...optionTokens].some((token) => domainTokens.has(token));
          if (!sharesDomain && !citedList) {
            findings.push(finding(
              strictDistractors ? "FAIL" : "WARNING",
              "questionQuality",
              "absurd_distractor",
              `MCQ distractor ${index + 1} is outside the grounded conceptual domain.`,
              node.path,
            ));
          }
        }
      }
    }

    if (node.kind === "true_false") {
      const answerKind = answer ? trueFalseAnswerKind(answer) : undefined;
      if (!answerKind) {
        findings.push(finding("FAIL", "questionQuality", "invalid_true_false_answer", "True/False answer must be صحيح or خطأ.", node.path));
      } else if (answerKind === "true") {
        const normalizedPrompt = normalizeArabicText(prompt);
        const verbatimRef = node.evidenceRefs.find((ref) => {
          const kind = evidenceKindOf(ref);
          if (kind !== "fact" && kind !== "concept") return false;
          return normalizeArabicText(catalog.get(ref)?.text ?? "") === normalizedPrompt;
        });
        if (verbatimRef && (tfHits.get(verbatimRef) ?? 0) > 1) {
          findings.push(finding("WARNING", "questionQuality", "trivial_true_false", "True/False item repeats a textbook sentence already tested elsewhere.", node.path));
        }
      }
    }

    if (openResponseTypes.has(node.kind)) {
      if (!node.rubric || (Array.isArray(node.rubric) && node.rubric.length === 0)) {
        findings.push(finding("FAIL", "markingQuality", "missing_rubric", "Open-response item requires marking points.", node.path));
      } else if (strictRubric && typeof node.rubric === "string") {
        findings.push(finding("FAIL", "markingQuality", "rubric_not_structured", "Open-response item requires an array of marking points.", node.path));
      } else if (Array.isArray(node.rubric)) {
        const rubric = normalizeRubric(node.rubric);
        if (rubric.total !== node.marks) {
          findings.push(finding("FAIL", "markingQuality", "rubric_mark_mismatch", `Rubric total ${rubric.total} does not reconcile with ${node.marks} marks.`, node.path));
        }
        for (const point of node.rubric) {
          if (!point.point || point.point.length < 3 || point.marks < 1) {
            findings.push(finding("FAIL", "markingQuality", "invalid_rubric_point", "Each rubric point needs text and positive marks.", node.path));
          }
        }
      }
    }

    if ((subjectDisallowed[subject] ?? []).includes(node.kind)) {
      findings.push(finding("FAIL", "subjectFit", "inappropriate_question_type", `${node.kind} is not appropriate for ${subject}.`, node.path));
    }
    if (gradeDisallowed[blueprint.gradeBand].includes(node.kind)) {
      findings.push(finding("FAIL", "gradeFit", "inappropriate_grade_type", `${node.kind} is not appropriate for ${blueprint.gradeBand}.`, node.path));
    }
  }

  const distinctKinds = new Set(nodes.map((node) => node.kind));
  const diversityTarget = Math.min(3, blueprint.questionTypeTargets.length);
  if (nodes.length >= 4 && distinctKinds.size < diversityTarget) {
    findings.push(finding("WARNING", "diversity", "limited_type_diversity", `Only ${distinctKinds.size} question type(s) are used; target is ${diversityTarget}.`));
  }

  for (let index = 0; index < nodes.length; index += 1) {
    for (let other = index + 1; other < nodes.length; other += 1) {
      const left = nodes[index]!;
      const right = nodes[other]!;
      // Practical scenarios intentionally repeat the same three-stage shape.
      // Only guard against duplicates inside one major question.
      if (subject === "practical_training" && majorQuestionPath(left.path) !== majorQuestionPath(right.path)) continue;
      const sameText = normalizeKey(left.prompt) === normalizeKey(right.prompt);
      const sameEvidence = left.evidenceRefs.some((ref) => right.evidenceRefs.includes(ref));
      if (sameText || (sameEvidence && jaccard(tokenSet(left.prompt), tokenSet(right.prompt)) >= 0.88)) {
        findings.push(finding("FAIL", "questionQuality", "duplicate_question", "Two assessable items test the same prompt or near-identical claim.", right.path));
      }
    }
  }

  if (correctPositions.length >= 3 && correctPositions.every((position) => position === correctPositions[0])) {
    findings.push(finding("WARNING", "questionQuality", "patterned_correct_positions", "Correct MCQ option positions are excessively patterned."));
  }

  const difficulties = new Set(nodes.map((node) => node.difficulty).filter(Boolean));
  if (nodes.length >= 4 && difficulties.size === 1) {
    const only = [...difficulties][0];
    const severity = blueprint.difficultyTarget.level === "challenging" && only === "easy" ? "FAIL" : "WARNING";
    findings.push(finding(severity, "questionQuality", "difficulty_unbalanced", `All items use difficulty ${String(only)}.`));
  }
  return findings;
}
