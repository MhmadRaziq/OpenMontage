/**
 * Grounding Authority — single canonical authority for grounding readiness and pack lifecycle.
 * 
 * Unifies:
 * - inspectGenerationReadiness (read-only inspection)
 * - cachedLessonPackKeys (cache lookup)
 * - on-demand pack preparation
 * - pack validation and identity checks
 */
import { validatePack, type LessonGroundingPack } from "./grounding-pack.ts";
import type { GenerationReadiness } from "../../src/data/generation-readiness.ts";
import { developmentPackKeys } from "../local/development-generation.ts";
import { openAIPilotStore } from "../local/openai-ledger.ts";
import { inspectGenerationReadiness } from "./generation-readiness.ts";

export const groundingAuthorityVersion = "grounding-authority-v1" as const;

export type ReadinessStatus = 
  | "READY" 
  | "MISSING_GROUNDING_PACK" 
  | "INVALID_PACK" 
  | "SOURCE_UNREVIEWED" 
  | "BOOK_UNCONFIRMED" 
  | "DEV_OVERRIDE" 
  | "SOURCE_MISSING";

export interface GroundingAuthorityResult {
  readonly status: ReadinessStatus;
  readonly canPrepare: boolean;
  readonly lessons: LessonReadiness[];
  readonly sourceReviewed: boolean;
  readonly packIdentityValid: boolean;
  readonly devOverride: boolean;
}

export interface LessonReadiness {
  readonly lessonId: string;
  readonly status: ReadinessStatus;
  readonly lessonTitle?: string;
  readonly unitTitle?: string;
  readonly pages?: number[];
  readonly packKey?: string;
  readonly missingReason?: string;
  readonly canPrepare: boolean;
}

export interface GroundingAuthorityOptions {
  readonly dbPath: string;
  readonly teacherId: string;
  readonly requestId: string;
  readonly devOverride: boolean;
  readonly showProgress: boolean;
}

export class GroundingAuthority {
  private readonly store: ReturnType<typeof openAIPilotStore>;

  constructor(_options: GroundingAuthorityOptions) {
    this.store = openAIPilotStore("");
  }

  /**
   * Canonical readiness check — single source of truth for grounding readiness.
   * Used by both the dispatcher and the readiness endpoint.
   */
  async checkReadiness(scope: {
    readonly lessonIds: readonly string[];
    readonly assignmentId?: string;
    readonly bookEditionId?: string;
    readonly devOverride?: boolean;
  }): Promise<GenerationReadiness> {
    const { lessonIds, assignmentId, bookEditionId, devOverride = false } = scope;

    if (devOverride) {
      return {
        ready: true,
        canPrepare: true,
        lessons: lessonIds.map(lessonId => ({
          lessonId,
          lessonTitle: "",
          unitTitle: "",
          pages: [],
          status: "DEV_OVERRIDE" as const,
          canPrepare: true,
        })),
      } as unknown as GenerationReadiness;
    }

    // Check each lesson's grounding pack
    const lessons = await Promise.all(
      scope.lessonIds.map(async (lessonId) => {
        const packKey = await this.getPackKey(lessonId, assignmentId, bookEditionId);
        if (!packKey) {
          return { lessonId, lessonTitle: "", unitTitle: "", pages: [], status: "MISSING_GROUNDING_PACK" as const, canPrepare: true };
        }

        const pack = await this.getPack(packKey);
        if (!pack) {
          return { lessonId, lessonTitle: "", unitTitle: "", pages: [], status: "MISSING_GROUNDING_PACK" as const, canPrepare: true };
        }

        // Validate pack identity and validity
        const validation = this.validatePackIdentity(pack, assignmentId, bookEditionId);
        if (!validation.valid) {
          return { lessonId, lessonTitle: "", unitTitle: "", pages: [], status: "INVALID_PACK" as const, canPrepare: false, missingReason: validation.reason };
        }

        return { lessonId, lessonTitle: "", unitTitle: "", pages: [], status: "READY" as const, packKey, canPrepare: false };
      })
    );

    const allReady = lessons.every(l => l.status === "READY");
    const anyMissing = lessons.some(l => l.status === "MISSING_GROUNDING_PACK");
    const anyInvalid = lessons.some(l => l.status === "INVALID_PACK");
    const anyUnreviewed = lessons.some(l => (l.status as ReadinessStatus) === "SOURCE_UNREVIEWED");
    const anyBookUnconfirmed = lessons.some(l => (l.status as ReadinessStatus) === "BOOK_UNCONFIRMED");

    let status: ReadinessStatus = "READY";
    if (!allReady) {
      if (anyInvalid) status = "INVALID_PACK";
      else if (anyMissing) status = "MISSING_GROUNDING_PACK";
      else if (anyUnreviewed) status = "SOURCE_UNREVIEWED";
      else if (anyBookUnconfirmed) status = "BOOK_UNCONFIRMED";
    }

    return {
      ready: allReady,
      status,
      canPrepare: anyMissing || anyUnreviewed,
      lessons,
    } as GenerationReadiness;
  }

  /**
   * Get pack key for a lesson, checking both runtime cache and persistent store.
   */
  async getPackKey(lessonId: string, assignmentId?: string, bookEditionId?: string): Promise<string | null> {
    // First check runtime cache (developmentPackKeys)
    try {
      const keys = developmentPackKeys({ lessonIds: [lessonId] } as any, "");
      if (keys[lessonId]) return keys[lessonId];
    } catch {}

    // Check teacher's local store - generate cache key
    const cacheKey = `grounding:${lessonId}:${assignmentId ?? "default"}:${bookEditionId ?? "default"}`;
    const row = this.store.read(cacheKey);
    if (row?.status === "VALID" && row.payload) {
      return cacheKey;
    }

    return null;
  }

  /**
   * Get pack from store by key.
   */
  async getPack(packKey: string): Promise<LessonGroundingPack | null> {
    const row = this.store.read(packKey);
    if (row?.status === "VALID" && row.payload) {
      try {
        const stored = JSON.parse(row.payload);
        const validated = validatePack(stored, stored.physicalPages);
        return { ...stored, ...validated } as LessonGroundingPack;
      } catch {
        return null;
      }
    }
    return null;
  }

  /**
   * Validate pack identity against assignment and book edition.
   */
  private validatePackIdentity(pack: LessonGroundingPack, assignmentId?: string, bookEditionId?: string): { valid: boolean; reason?: string } {
    if (assignmentId && pack.assignmentId !== assignmentId) {
      return { valid: false, reason: `Assignment mismatch: expected ${assignmentId}, got ${pack.assignmentId}` };
    }
    if (bookEditionId && pack.bookEditionId !== bookEditionId) {
      return { valid: false, reason: `Book edition mismatch: expected ${bookEditionId}, got ${pack.bookEditionId}` };
    }
    return { valid: true };
  }
}

/**
 * Grounding failure code for books.ts integration.
 */
export function groundingFailureCode(authority: { state?: string }): string {
  if (authority.state === "SOURCE_UNREVIEWED" || authority.state === "BOOK_UNCONFIRMED") return "source_unreviewed";
  if (authority.state === "INVALID_PACK") return "invalid_grounding_pack";
  return "cached_grounding_pack_missing";
}

/**
 * Inspects grounding readiness for books.ts integration.
 * Compatible with books.ts call signature: inspectGroundingAuthority(scope, dbPath, options)
 */
export function inspectGroundingAuthority(
  scope: any,
  dbPath: string,
  options?: { developmentOverride?: boolean; reviewed?: (id: string) => boolean | { lessonGroundingReady: boolean } }
): { ready: boolean; state: string; lessons: Array<{ lessonId: string; status: string; canPrepare: boolean; lessonTitle: string; unitId?: string; unitTitle: string; pages: number[] }>; sourceReviewStatus: string; devOverride: boolean; keys: Record<string, string> } {
  const inspection = inspectGenerationReadiness(scope, dbPath, {
    developmentOverride: options?.developmentOverride,
    reviewed: id => {
      const result = options?.reviewed?.(id);
      return typeof result === "boolean" ? result : result?.lessonGroundingReady === true;
    },
  });
  const state = (["INVALID_PACK", "SOURCE_UNREVIEWED", "BOOK_UNCONFIRMED", "MISSING_GROUNDING_PACK"] as const)
    .find(status => inspection.lessons.some(lesson => lesson.status === status)) ?? "READY";
  return {
    ready: inspection.ready,
    state,
    lessons: inspection.lessons.map(lesson => ({ ...lesson, canPrepare: lesson.status === "MISSING_GROUNDING_PACK" })),
    sourceReviewStatus: options?.developmentOverride || inspection.lessons.some(lesson => lesson.status === "SOURCE_UNREVIEWED" || lesson.status === "BOOK_UNCONFIRMED") ? "UNREVIEWED" : "REVIEWED",
    devOverride: !!options?.developmentOverride,
    keys: inspection.keys,
  };
}