import { lesson01BlueprintFixtures } from "../../assessment-style/fixtures.ts";
import type { GeneratedAssessmentResponse } from "../validators/qualityTypes.ts";
import { realGrade8WorksheetResponse } from "./real-grade8-worksheet-response.ts";

/**
 * Offline V2.1 fixture. It reuses the retained Grade 8 Science response and the
 * cached GroundingPack only: no provider call, page image, URL or new textbook
 * fact is introduced. The visual item is grounded in figure 3's own description.
 */
export const v21Grade8WorksheetResponse: GeneratedAssessmentResponse = (() => {
  const response = structuredClone(realGrade8WorksheetResponse);
  const blueprintSections = lesson01BlueprintFixtures.worksheet.sections;
  response.sections.forEach((section, index) => {
    section.purpose = blueprintSections[index]?.purposeAr ?? null;
    section.marks = blueprintSections[index]?.marks ?? section.marks;
    for (const question of section.questions ?? []) {
      question.visualRef = question.visualRef ?? null;
      question.parts = question.parts ?? [];
      question.items = question.items ?? [];
      question.options = question.options ?? null;
    }
  });

  // Rebalance the two retained sections to the blueprint's declared marks
  // without adding or changing any source fact: q7 becomes one credited step,
  // and q10's existing comparison is split into three explicit credits.
  const calculation = response.sections[1]!.questions![2]!;
  calculation.marks = 1;
  calculation.rubric = [{ point: "يضرب مقدارَي التكبير ويصل إلى ٦٠٠ مرة.", marks: 1 }];
  const comparison = response.sections[2]!.questions![1]!;
  comparison.marks = 3;
  comparison.rubric = [
    { point: "يذكر أن خلايا بشرة الصبار حية.", marks: 1 },
    { point: "يذكر أن خلايا بشرة الصبار تحتوي على أنوية.", marks: 1 },
    { point: "يذكر أن خلايا الفلين التي شاهدها هوك ميتة.", marks: 1 },
  ];

  const visualRef = "lesson-01-01:figure:3";
  const safeSourceDescription = "صور معنونة لكائنات من المياه الراكدة.";
  const expectedAnswer = "البراميسيوم، السبيروجيرا، الدافنيا.";
  const visualQuestion = response.sections[1]!.questions![1]!;
  visualQuestion.kind = "diagram";
  visualQuestion.questionType = "diagram";
  visualQuestion.visualRef = visualRef;
  visualQuestion.prompt = `${safeSourceDescription} سمّ الكائنات الظاهرة.`;
  visualQuestion.expectedAnswer = expectedAnswer;
  visualQuestion.rubric = [{
    point: "يسمّي الكائنات الظاهرة في الصور المعنونة.",
    marks: 1,
  }];
  visualQuestion.evidenceRefs = [visualRef, "lesson-01-01:concept:pond_organisms"];
  visualQuestion.parts = [];
  visualQuestion.items = [{
    id: "q6-visual-label",
    kind: "labeling",
    questionType: "diagram",
    visualRef,
    prompt: "سمّ الكائنات الظاهرة في الصور المعنونة.",
    marks: 1,
    options: null,
    expectedAnswer,
    rubric: visualQuestion.rubric,
    evidenceRefs: [visualRef, "lesson-01-01:concept:pond_organisms"],
    cognitiveLevel: "understanding",
    difficulty: "balanced",
  }];
  return response;
})();
