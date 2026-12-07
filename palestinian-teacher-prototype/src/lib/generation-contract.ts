import type { Artifact, Config, Selection, Task } from "../types.ts";

/** Explicit assessment document types accepted by the live generation contract. */
export const liveDocumentTypes = ["worksheet", "monthly_exam", "daily_exam", "daily_exam_2", "final_exam"] as const;
export type LiveDocumentType = (typeof liveDocumentTypes)[number];

export function isLiveDocumentType(value: unknown): value is LiveDocumentType {
  return liveDocumentTypes.some((entry) => entry === value);
}

export type GenerationInput = {
  task: Task;
  selection: Selection;
  config: Config;
  documentType?: LiveDocumentType;
};

/**
 * Maps the live request contract to a document type. An explicit documentType
 * always wins; legacy worksheet requests remain worksheet requests. A bare
 * `exam` task is deliberately left unmapped because it is ambiguous.
 */
export function resolveLiveDocumentType(input: unknown): LiveDocumentType | undefined {
  if (!input || typeof input !== "object") return undefined;
  const value = input as { task?: unknown; documentType?: unknown };
  if (isLiveDocumentType(value.documentType)) return value.documentType;
  return value.task === "worksheet" ? "worksheet" : undefined;
}

export interface GenerationProvider {
  generate(input: GenerationInput, school: string): Promise<Artifact>;
}
export class GenerationError extends Error {
  readonly code: string;
  readonly diagnostic?: { path: string; validator: string; expected: string; actual: string };
  constructor(code: string, diagnostic?: { path: string; validator: string; expected: string; actual: string }) {
    super(code);
    this.code = code;
    this.diagnostic = diagnostic;
  }
}
export const sectionTypes = [
  "objectives",
  "materials",
  "introduction",
  "main_activity",
  "teacher_role",
  "student_role",
  "practice",
  "assessment",
  "homework",
] as const;
export const questionTypes = ["mcq", "true_false", "short", "problem"] as const;
export const timedSections = [
  "introduction",
  "main_activity",
  "practice",
  "assessment",
];
