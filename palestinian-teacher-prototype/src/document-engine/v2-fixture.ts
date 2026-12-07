import { lesson01BlueprintFixtures } from "../assessment-style/fixtures.ts";
import { lesson01GroundingPack, v21Grade8WorksheetResponse } from "../assessment-generation/index.ts";
import type { Artifact } from "../types.ts";
import { adaptArtifactToAssessmentDocument } from "./adapter.ts";
import { demoAssessmentProfile, reviewedWorksheetArtifact } from "./fixtures.ts";
import { adaptGeneratedAssessmentToArtifact, structuredResponseAdapterVersion } from "./structured-adapter.ts";
import type { AssessmentDocument } from "./types.ts";

const adapted = adaptGeneratedAssessmentToArtifact(v21Grade8WorksheetResponse, lesson01GroundingPack, {
  title: v21Grade8WorksheetResponse.metadata?.title ?? "ورقة عمل علوم: المجاهر",
  instructions: reviewedWorksheetArtifact.instructions,
  lessonId: "lesson-01-01",
});

const fixtureTimestamp = "2026-11-29T00:00:00.000Z";

/** Offline V2.1 artifact. It reuses cached data only and makes no provider call. */
export const v21Grade8WorksheetArtifact: Artifact = {
  ...reviewedWorksheetArtifact,
  ...adapted,
  id: "v2.1-grade8-worksheet-offline-fixture",
  createdAt: fixtureTimestamp,
  updatedAt: fixtureTimestamp,
  saved: false,
  schoolName: demoAssessmentProfile.schoolName ?? "",
  duration: reviewedWorksheetArtifact.duration ?? 45,
  target: reviewedWorksheetArtifact.target ?? 13,
  difficulty: "balanced",
  approach: "worksheet",
  generationMeta: {
    mode: "real",
    provider: "offline-fixture",
    model: "no-provider-call",
    generatedAt: fixtureTimestamp,
    sourceLessonIds: ["lesson-01-01"],
    sourceEditionIds: [],
    assessmentEngine: {
      compilerVersion: "offline-fixture",
      qualityValidatorVersion: "offline-fixture",
      responseSchemaVersion: "assessment-response-v2.1",
      adapterVersion: structuredResponseAdapterVersion,
      documentType: "worksheet",
      blueprintSections: lesson01BlueprintFixtures.worksheet.sections.length,
      validationStatus: "WARNING",
      validationStage: "complete",
      warnings: [],
    },
  },
};

/** Offline V2.1 document used by focused tests; it performs no provider work. */
export const v21Grade8WorksheetDocument: AssessmentDocument = adaptArtifactToAssessmentDocument(v21Grade8WorksheetArtifact, {
  template: "worksheet",
  profile: demoAssessmentProfile,
  blueprint: lesson01BlueprintFixtures.worksheet,
});
