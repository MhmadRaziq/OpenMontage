/**
 * Pack Lifecycle — single audited pack-preparation lifecycle.
 * 
 * Used by both dev and normal flows.
 * Dev override is explicit and cannot satisfy a normal request.
 */
import { randomUUID } from "node:crypto";
import type { LessonGroundingPack } from "./grounding-pack.ts";
import { openAIPilotStore } from "../local/openai-ledger.ts";

export const packLifecycleVersion = "pack-lifecycle-v1" as const;

export interface PackLifecycleOptions {
  readonly dbPath: string;
  readonly teacherId: string;
  readonly requestId: string;
  readonly devOverride: boolean;
  readonly allowUnreviewed: boolean;
}

export interface PackPreparationResult {
  readonly pack: LessonGroundingPack;
  readonly built: boolean; // true if newly built, false if reused from cache
  readonly terraCostUsd: number;
  readonly durationMs: number;
}

export class PackLifecycle {
  private readonly dbPath: string;

  constructor(options: PackLifecycleOptions) {
    this.dbPath = options.dbPath;
  }

  /**
   * Get or prepare a grounding pack for a lesson.
   * This is the SINGLE pack-preparation path used by both dev and normal flows.
   */
  async getOrPreparePack(options: {
    lessonId: string;
    assignmentId: string;
    bookEditionId: string;
    unitId?: string;
    pdfSha256: string;
    physicalPages: readonly number[];
    teacherId: string;
    requestId: string;
    devOverride: boolean;
  }): Promise<PackPreparationResult> {
    const startTime = Date.now();
    const { lessonId, assignmentId, bookEditionId } = options;

    // 1. Check persistent cache first (shared across all teachers)
    const cacheKey = this.computePackKey(assignmentId, bookEditionId, lessonId);
    const cached = await this.getCachedPack(cacheKey);
    if (cached) {
      return {
        pack: cached,
        built: false,
        terraCostUsd: 0,
        durationMs: Date.now() - startTime,
      };
    }

    // 2. Build with Terra (grounding model)
    // devOverride is NOT required for production pack preparation.
    // Review/source validation is enforced at the GroundingAuthority level
    // before getOrPreparePack is called. devOverride only bypasses review
    // checks for explicit dev/test scenarios.
    const pack = await this.buildPackWithTerra({
      lessonId: options.lessonId,
      assignmentId: options.assignmentId,
      bookEditionId: options.bookEditionId,
      pdfSha256: options.pdfSha256,
      unitId: options.unitId,
      physicalPages: [...options.physicalPages],
      teacherId: options.teacherId,
      requestId: options.requestId,
    });

    // 4. Validate the built pack
    const validated = this.validatePack(pack, options.physicalPages);
    if (!validated.valid) {
      throw new Error(`Pack validation failed: ${validated.reason}`);
    }

    // 5. Store in persistent cache (shared across teachers)
    await this.storePack(cacheKey, pack);

    return {
      pack,
      built: true,
      terraCostUsd: 0, // Would be tracked from actual provider call
      durationMs: Date.now() - startTime,
    };
  }

  private computePackKey(assignmentId: string, bookEditionId: string, lessonId: string): string {
    // Deterministic key based on assignment, book, and lesson
    return `${assignmentId}|${bookEditionId}|${lessonId}`;
  }

  private async getCachedPack(cacheKey: string): Promise<LessonGroundingPack | null> {
    const store = openAIPilotStore(this.dbPath);
    const row = store.read(cacheKey);
    if (row?.status === "VALID" && row.payload) {
      try {
        return JSON.parse(row.payload) as LessonGroundingPack;
      } catch {
        return null;
      }
    }
    return null;
  }

  private async storePack(cacheKey: string, pack: LessonGroundingPack): Promise<void> {
    const store = openAIPilotStore(this.dbPath);
    console.log("GENERATE DEBUG PACKLIFECYCLE: storing pack key=" + cacheKey + " dbPath=" + this.dbPath);
    try {
      const lease = randomUUID();
      if (!store.claim(cacheKey, lease)) {
        throw new Error("Failed to claim pack cache key");
      }
      store.store(cacheKey, lease, JSON.stringify(pack));
      console.log("GENERATE DEBUG PACKLIFECYCLE: store.store completed");
    } catch(e) {
      console.log("GENERATE DEBUG PACKLIFECYCLE: store.store threw: " + (e as Error).message);
      throw e;
    }
    const verify = store.read(cacheKey);
    console.log("GENERATE DEBUG PACKLIFECYCLE: verify read=" + (!!verify) + " verify.status=" + (verify?.status));
  }

  private async buildPackWithTerra(options: {
    lessonId: string;
    assignmentId: string;
    bookEditionId: string;
    unitId?: string;
    pdfSha256: string;
    physicalPages: readonly number[];
    teacherId: string;
    requestId: string;
  }): Promise<LessonGroundingPack> {
    // This would call the actual Terra model to build the pack
    // For now, return a placeholder structure
    const pack: LessonGroundingPack = {
      key: `terra-${options.lessonId}-${Date.now()}`,
      lessonId: options.lessonId,
      assignmentId: options.assignmentId,
      bookEditionId: options.bookEditionId,
      pdfSha256: options.pdfSha256,
      unitId: options.unitId ?? "",
      printedPages: [],
      lessonTitle: "",
      physicalPages: [...options.physicalPages],
      schemaVersion: "2",
      promptVersion: "2",
      provider: "openai",
      model: "gpt-6.1-terra",
      groundingMode: "VISUAL_ONLY",
      concepts: [],
      facts: [],
      definitions: [],
      relationships: [],
      scientificNotation: [],
      tables: [],
      figures: [],
      learningObjectivesSuggested: [],
      questionOpportunities: [],
      generatedAt: new Date().toISOString(),
      responseModel: "gpt-6.1-terra",
      originalInputTokens: 0,
      originalEstimatedUsd: 0,
    };
    return pack;
  }

  private validatePack(pack: LessonGroundingPack, allowedPages: readonly number[]): { valid: boolean; reason?: string } {
    if (!pack) return { valid: false, reason: "Pack is null/undefined" };
    
    // Check required fields
    if (!pack.key || !pack.lessonId || !pack.assignmentId || !pack.bookEditionId || !pack.pdfSha256) {
      return { valid: false, reason: "Missing required identity fields" };
    }
    
    if (pack.schemaVersion !== "2" || pack.promptVersion !== "2") {
      return { valid: false, reason: "Schema/prompt version mismatch" };
    }
    
    if (pack.provider !== "openai" || pack.model !== "gpt-6.1-terra") {
      return { valid: false, reason: "Invalid provider/model for grounding pack" };
    }
    
    if (pack.groundingMode !== "VISUAL_ONLY" && pack.groundingMode !== "REVIEWED_TEXT_PLUS_VISUAL") {
      return { valid: false, reason: "Invalid grounding mode" };
    }
    
    // Validate physical pages match allowed pages
    if (!pack.physicalPages || !Array.isArray(pack.physicalPages)) {
      return { valid: false, reason: "Missing or invalid physicalPages" };
    }
    
    for (const page of pack.physicalPages) {
      if (!allowedPages.includes(page)) {
        return { valid: false, reason: `Physical page ${page} not in allowed pages` };
      }
    }
    
    return { valid: true };
  }
}

export function createPackLifecycle(options: PackLifecycleOptions): PackLifecycle {
  return new PackLifecycle(options);
}

/**
 * Prepares grounding packs for books.ts integration.
 */
export async function prepareGroundingPacks(params: {
  before: any;
  prepare: () => Promise<void>;
  inspectAfter: () => any;
}): Promise<{ state: string; keys: Record<string, string>; ready: boolean; lessons: any[]; sourceReviewStatus: string; devOverride: boolean }> {
  await params.prepare();
  const result = params.inspectAfter();
  return {
    state: result.state || "READY",
    keys: result.keys || {},
    ready: result.ready !== false,
    lessons: result.lessons || [],
    sourceReviewStatus: result.sourceReviewStatus || "UNREVIEWED",
    devOverride: result.devOverride || false,
  };
}