import { lesson01BlueprintFixtures, type StyleBlueprintFixtureKey } from "../../assessment-style/index.ts";
import { compileAssessmentPrompt } from "../compiler/compileAssessmentPrompt.ts";
import type { AssessmentPromptInput, CompiledAssessmentPrompt } from "../compiler/compilerTypes.ts";
import { lesson01GroundingPack } from "./lesson-01-01-grounding-pack.ts";

export type StylePromptFixtureKey = StyleBlueprintFixtureKey;

const documentTypeByFixture: Record<StylePromptFixtureKey, "worksheet" | "monthly_exam" | "final_exam"> = {
  worksheet: "worksheet",
  monthly_exam: "monthly_exam",
  formal_exam: "final_exam",
};

export function createGrade8SciencePromptInput(fixtureKey: StylePromptFixtureKey): AssessmentPromptInput {
  const blueprint = lesson01BlueprintFixtures[fixtureKey];
  return {
    groundingPack: lesson01GroundingPack,
    blueprint,
    teacherOptions: {
      language: "ar",
      direction: "rtl",
      schoolName: "مدرسة النور الأساسية",
      classSection: "أ",
      academicYear: "٢٠٢٦/٢٠٢٧",
      includeStudentInfo: true,
      includeTeacherAnswerKey: true,
    },
    documentType: documentTypeByFixture[fixtureKey],
    grade: 8,
    subject: "science",
    unit: { id: "unit-01", labelAr: "الخلية والحياة" },
    lessons: [{ id: "lesson-01-01", labelAr: "المجاهر" }],
    requestedMarks: blueprint.totalMarks,
    requestedDuration: blueprint.suggestedDuration,
    difficulty: blueprint.difficultyTarget.level,
    assessmentStyleVersion: blueprint.assessmentStyleVersion,
    subjectProfileVersion: blueprint.subjectProfileVersion,
    documentProfileVersion: blueprint.documentProfileVersion,
  };
}

export const grade8SciencePromptInputs: Record<StylePromptFixtureKey, AssessmentPromptInput> = {
  worksheet: createGrade8SciencePromptInput("worksheet"),
  monthly_exam: createGrade8SciencePromptInput("monthly_exam"),
  formal_exam: createGrade8SciencePromptInput("formal_exam"),
};

export const grade8ScienceCompiledPrompts: Record<StylePromptFixtureKey, CompiledAssessmentPrompt> = {
  worksheet: compileAssessmentPrompt(grade8SciencePromptInputs.worksheet),
  monthly_exam: compileAssessmentPrompt(grade8SciencePromptInputs.monthly_exam),
  formal_exam: compileAssessmentPrompt(grade8SciencePromptInputs.formal_exam),
};
