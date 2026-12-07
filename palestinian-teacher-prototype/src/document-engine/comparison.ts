import type { AssessmentComparison } from "./types.ts";

/**
 * Converts explicit generated comparison metadata into renderer metadata.
 * It never parses or infers meaning from free-text prompts.
 */
export function structuredComparisonOf(source: unknown): AssessmentComparison | undefined {
  if (!source || typeof source !== "object") return undefined;
  const record = source as Record<string, unknown>;
  const readTexts = (value: unknown): string[] => Array.isArray(value)
    ? value.filter((entry): entry is string => typeof entry === "string").map((entry) => entry.trim()).filter(Boolean)
    : [];
  const subjects = readTexts(record.comparisonSubjects);
  const dimensions = readTexts(record.comparisonDimensions);
  if (subjects.length < 2 || !dimensions.length) return undefined;
  return { comparisonSubjects: subjects, comparisonDimensions: dimensions };
}
