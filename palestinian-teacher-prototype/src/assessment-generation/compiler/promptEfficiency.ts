import type { CompiledAssessmentPrompt, PromptSizeEstimate } from "./compilerTypes.ts";

export type PromptEfficiencyRow = {
  fixture: string;
  documentType: string;
  characters: number;
  estimatedTokens: number;
  instructionCharacters: number;
  groundingCharacters: number;
  schemaCharacters: number;
  groundingSharePercent: number;
  schemaSharePercent: number;
  duplicationNotes: string[];
};

export type PromptEfficiencyReport = {
  method: "local-character-div-four";
  tokenizerEndpointCalls: 0;
  rows: PromptEfficiencyRow[];
  summaryAr: string;
};

function documentTypeOf(prompt: CompiledAssessmentPrompt): string {
  const root = prompt.responseSchema as { properties?: Record<string, unknown> };
  const metadata = root.properties?.["metadata"] as { properties?: Record<string, unknown> } | undefined;
  const properties = metadata?.properties;
  const documentType = properties?.["documentType"] as { enum?: unknown[] } | undefined;
  return typeof documentType?.enum?.[0] === "string" ? documentType.enum[0] : "unknown";
}

function shares(estimate: PromptSizeEstimate) {
  const groundingSharePercent = estimate.characters ? Math.round((estimate.groundingCharacters / estimate.characters) * 100) : 0;
  const schemaSharePercent = estimate.characters ? Math.round((estimate.schemaCharacters / estimate.characters) * 100) : 0;
  return { groundingSharePercent, schemaSharePercent };
}

/** Offline-only estimate. No tokenizer endpoint, provider SDK or network client is used. */
export function buildPromptEfficiencyReport(
  prompts: Record<string, CompiledAssessmentPrompt>,
): PromptEfficiencyReport {
  const rows = Object.entries(prompts).map(([fixture, prompt]) => {
    const estimate = prompt.estimatedPromptSize;
    return {
      fixture,
      documentType: documentTypeOf(prompt),
      characters: estimate.characters,
      estimatedTokens: estimate.estimatedTokens,
      instructionCharacters: estimate.instructionCharacters,
      groundingCharacters: estimate.groundingCharacters,
      schemaCharacters: estimate.schemaCharacters,
      ...shares(estimate),
      duplicationNotes: estimate.duplicationNotes,
    };
  });
  const totalTokens = rows.reduce((sum, row) => sum + row.estimatedTokens, 0);
  const repeated = rows.filter((row) => row.duplicationNotes.some((note) => note.startsWith("Repeated")));
  return {
    method: "local-character-div-four",
    tokenizerEndpointCalls: 0,
    rows,
    summaryAr: repeated.length
      ? `تكرار واضح في ${repeated.length} من ${rows.length} قوالب.`
      : `لا تكرار واضح في ${rows.length} قوالب. التقدير المحلي ${totalTokens} رمزاً تقريباً (أربعة أحرف لكل رمز).`,
  };
}
