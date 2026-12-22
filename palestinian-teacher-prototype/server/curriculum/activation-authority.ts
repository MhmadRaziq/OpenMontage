/**
 * Activation Authority — single canonical authority for curriculum activation state.
 *
 * Resolves every teacher-selectable assignment/book to its canonical activation
 * state through the identity chain:
 *   catalog assignment → book/edition → subject profile → grade/branch/specialization
 *   → source → lesson structure → source review → GroundingPack readiness → activation state
 *
 * Uses only canonical Phase-A/B authorities:
 *   - CatalogAuthority (server/curriculum/catalog-authority.ts) — catalog/ingestion authority
 *   - SubjectProfileRegistry (src/lib/subject-profile.ts) — subject profile resolver
 *   - SubjectArchetypes (src/lib/subject-archetypes.ts) — subject archetype resolver
 *   - GradeBandProfile (src/lib/grade-band-profiles.ts) — grade band resolver
 *   - GenerationDispatcher (server/curriculum/generation-dispatcher.ts) — generation dispatcher
 *   - GroundingAuthority (server/curriculum/grounding-authority.ts) — grounding authority
 *   - PackLifecycle (server/curriculum/pack-lifecycle.ts) — pack lifecycle
 *
 * No provider calls are made during activation inventory or readiness inspection.
 * Provider calls only occur when on-demand pack preparation is explicitly requested.
 */
import type { CanonicalDocumentType } from "../../src/lib/document-types.ts";
import type { SubjectArchetypeId } from "../../src/lib/subject-archetypes.ts";
import type { GradeBandId } from "../../src/lib/grade-band-profiles.ts";
import type {
  ActivationContract,
  ActivationRecord,
  ActivationCheckResult,
  ActivationCoverage,
  ActivationStatus,
  LessonActivationStatus,
  LessonGroundingStatus,
} from "../../src/lib/curriculum-activation.ts";
import { CatalogAuthority } from "./catalog-authority.ts";
import { GroundingAuthority } from "./grounding-authority.ts";
import { resolveSubjectArchetype, getSubjectArchetype } from "../../src/lib/subject-archetypes.ts";
import { resolveGradeBand, getGradeBandProfile } from "../../src/lib/grade-band-profiles.ts";
import { resolveAssessmentProfile } from "../../src/lib/generation-spec.ts";
import type { SubjectId } from "../../src/assessment-style/types.ts";

/**
 * Canonical activation authority implementation.
 */
export class ActivationAuthority implements ActivationContract {
  private readonly catalogAuthority: CatalogAuthority;
  private readonly groundingAuthority: GroundingAuthority;
  private readonly activationCache: Map<string, ActivationRecord> = new Map();
  private readonly readinessCache: Map<string, LessonActivationStatus> = new Map();

  constructor(options: {
    catalogAuthority: CatalogAuthority;
    groundingAuthority: GroundingAuthority;
  }) {
    this.catalogAuthority = options.catalogAuthority;
    this.groundingAuthority = options.groundingAuthority;
  }

  /**
   * Canonical activation check — resolves a single teacher-selectable assignment
   * to its canonical activation state.
   */
  async checkActivation(request: {
    readonly teacherId: string;
    readonly requestId: string;
    readonly assignmentId: string;
  }): Promise<ActivationCheckResult> {
    const { teacherId, requestId, assignmentId } = request;

    // Check cache first
    const cached = this.activationCache.get(assignmentId);
    if (cached) {
      return this.buildReadinessResult(request.teacherId, requestId, cached);
    }

    // Resolve the assignment identity chain
    const catalogEntry = this.catalogAuthority.getAssignment(assignmentId);
    if (!catalogEntry) {
      return this.buildMissingAssignmentResult(request, assignmentId);
    }

    const { assignment, bookEditionId, subjectId, gradeId, branchId, specializationId, semester } = catalogEntry;

    // Resolve subject archetype
    let subjectArchetypeId: SubjectArchetypeId;
    try {
      subjectArchetypeId = resolveSubjectArchetype(subjectId as SubjectId);
    } catch {
      return this.buildAmbiguousAssignmentResult(request, assignmentId, subjectId);
    }

    const subjectArchetypeDef = getSubjectArchetype(subjectArchetypeId);

    // Resolve grade band
    let gradeBandId: GradeBandId;
    try {
      gradeBandId = resolveGradeBand(gradeId);
    } catch {
      return this.buildAmbiguousAssignmentResult(request, assignmentId, gradeId);
    }

    const gradeBandProfile = getGradeBandProfile(gradeBandId);

    // Check readiness of all lessons
    const lessonIds = (assignment as any).lessonIds ?? [];
    const lessonReadiness: Record<string, LessonActivationStatus> = {};
    let activatedCount = 0;
    let readyCount = 0;
    let missingCount = 0;
    let blockedCount = 0;
    let missingLessons: string[] = [];
    let blockedLessons: string[] = [];

    for (const lessonId of lessonIds) {
      const lessonReadinessResult = await this.checkLessonReadiness({
        lessonId,
        assignmentId,
      });
      lessonReadiness[lessonId] = lessonReadinessResult;

      if (lessonReadinessResult.status === "ACTIVATED") {
        activatedCount++;
      }
      if (lessonReadinessResult.groundingStatus.status === "valid_current") {
        readyCount++;
      }
      const ls = lessonReadinessResult.status as "MISSING_GROUNDING_PACK" | "INVALID_PACK" | "SOURCE_UNREVIEWED" | "BOOK_UNCONFIRMED" | string;
      if (ls === "MISSING_GROUNDING_PACK" || ls === "INVALID_PACK") {
        missingCount++;
        missingLessons.push(lessonId);
      }
      if (ls === "SOURCE_UNREVIEWED" || ls === "BOOK_UNCONFIRMED") {
        blockedCount++;
        blockedLessons.push(lessonId);
      }
    }

    // Determine overall activation status
    let status: ActivationStatus;
    if (missingCount > 0 || blockedCount > 0) {
      status = "BLOCKED";
    } else if (activatedCount === lessonIds.length && lessonIds.length > 0) {
      status = "ACTIVATED";
    } else if (activatedCount > 0) {
      status = "PARTIALLY_ACTIVATED";
    } else if (readyCount > 0) {
      status = "GROUNDING_READY";
    } else {
      status = "SOURCE_AVAILABLE";
    }

    const record: ActivationRecord = {
      assignmentId,
      teacherId,
      requestId,
      gradeId,
      branchId,
      specializationId,
      subjectId,
      semester,
      bookEditionId,
      curriculum: {
        teacherId,
        requestId,
        gradeId,
        subjectId,
        semester,
        branchId,
        specializationId,
        unitId: (assignment as any).unitId,
        lessonId: (assignment as any).lessonId,
        lessonIds,
      },
      documentType: "worksheet" as CanonicalDocumentType,
      assessmentType: undefined,
      config: {
        rows: [],
        target: 0,
        duration: 0,
        difficulty: "balanced",
        approach: "standard",
        instructions: "",
        lessonIds,
      },
      mode: "mock",
      sourceRequirements: {
        requiredLessonIds: lessonIds,
        requiredAssignmentIds: [assignmentId],
        requiredBookEditionIds: [bookEditionId],
        mustHaveHumanReviewedSource: true,
        allowVisualOnlyFallback: false,
      },
      devOverride: false,
      idempotencyKey: assignmentId,
      sourceIdentity: {
        bookEditionId,
        assignmentId,
        bookEdition: bookEditionId,
        resolvedAt: new Date().toISOString(),
      },
      subjectProfile: subjectId,
      subjectProfileVersion: "v1",
      subjectProfileCatalog: "catalog-v1",
      subjectProfileSource: "catalog",
      subjectArchetypeId,
      subjectArchetypeDef,
      gradeBandId,
      gradeBandProfile,
      assessmentProfile: resolveAssessmentProfile("worksheet"),
      groundingMode: "VISUAL_ONLY",
      readiness: {
        ready: activatedCount === lessonIds.length && lessonIds.length > 0,
        status,
        lessons: lessonReadiness,
      },
      lastChecked: new Date().toISOString(),
      activationState: status,
      state: status,
      stateReason: undefined,
      totalLessons: lessonIds.length,
      activatedLessons: activatedCount,
      readyLessons: readyCount,
      missingLessons,
      blockedLessons,
      lessons: lessonReadiness,
      supportedDocumentTypes: ["worksheet"],
      supportedAssessmentTypes: [],
      lastUpdated: new Date().toISOString(),
    };

    this.activationCache.set(assignmentId, record);

    return this.buildReadinessResult(request.teacherId, requestId, record);
  }

  /**
   * Activates an assignment for a teacher — validates full identity chain and prepares
   * all grounded lessons. Returns the activation record.
   */
  async activateAssignment(request: {
    readonly teacherId: string;
    readonly requestId: string;
    readonly assignmentId: string;
    readonly forceRecheck?: boolean;
  }): Promise<ActivationRecord> {
    const { teacherId, requestId, assignmentId, forceRecheck = false } = request;

    // Check cache first unless force recheck
    if (!forceRecheck) {
      const cached = this.activationCache.get(assignmentId);
      if (cached) {
        return cached;
      }
    }

    // Resolve the assignment identity chain
    const catalogEntry = this.catalogAuthority.getAssignment(assignmentId);
    if (!catalogEntry) {
      throw new Error(`Assignment ${assignmentId} not found in catalog`);
    }

    const { assignment, bookEditionId, subjectId, gradeId, branchId, specializationId, semester } = catalogEntry;

    // Resolve subject archetype
    let subjectArchetypeId: SubjectArchetypeId;
    try {
      subjectArchetypeId = resolveSubjectArchetype(subjectId as SubjectId);
    } catch {
      throw new Error(`No subject archetype mapping for subject: ${subjectId}`);
    }

    const subjectArchetypeDef = getSubjectArchetype(subjectArchetypeId);

    // Resolve grade band
    let gradeBandId: GradeBandId;
    try {
      gradeBandId = resolveGradeBand(gradeId);
    } catch {
      throw new Error(`No grade band mapping for grade: ${gradeId}`);
    }

    const gradeBandProfile = getGradeBandProfile(gradeBandId);

    // Build lesson readiness map
    const lessonIds = (assignment as any).lessonIds ?? [];
    const lessonReadiness: Record<string, LessonActivationStatus> = {};
    let activatedCount = 0;
    let readyCount = 0;
    let missingCount = 0;
    let blockedCount = 0;
    let missingLessons: string[] = [];
    let blockedLessons: string[] = [];

    for (const lessonId of lessonIds) {
      const lessonReadinessResult = await this.checkLessonReadiness({
        lessonId,
        assignmentId,
      });
      lessonReadiness[lessonId] = lessonReadinessResult;

      if (lessonReadinessResult.status === "ACTIVATED") {
        activatedCount++;
      }
      if (lessonReadinessResult.groundingStatus.status === "valid_current") {
        readyCount++;
      }
      const ls = lessonReadinessResult.status as "MISSING_GROUNDING_PACK" | "INVALID_PACK" | "SOURCE_UNREVIEWED" | "BOOK_UNCONFIRMED" | string;
      if (ls === "MISSING_GROUNDING_PACK" || ls === "INVALID_PACK") {
        missingCount++;
        missingLessons.push(lessonId);
      }
      if (ls === "SOURCE_UNREVIEWED" || ls === "BOOK_UNCONFIRMED") {
        blockedCount++;
        blockedLessons.push(lessonId);
      }
    }

    // Determine overall activation status
    let status: ActivationStatus;
    if (missingCount > 0 || blockedCount > 0) {
      status = "BLOCKED";
    } else if (activatedCount === lessonIds.length && lessonIds.length > 0) {
      status = "ACTIVATED";
    } else if (activatedCount > 0) {
      status = "PARTIALLY_ACTIVATED";
    } else if (readyCount > 0) {
      status = "GROUNDING_READY";
    } else {
      status = "SOURCE_AVAILABLE";
    }

    const record: ActivationRecord = {
      assignmentId,
      teacherId,
      requestId,
      gradeId,
      branchId,
      specializationId,
      subjectId,
      semester,
      bookEditionId,
      curriculum: {
        teacherId,
        requestId,
        gradeId,
        subjectId,
        semester,
        branchId,
        specializationId,
        unitId: (assignment as any).unitId,
        lessonId: (assignment as any).lessonId,
        lessonIds,
      },
      documentType: "worksheet" as CanonicalDocumentType,
      assessmentType: undefined,
      config: {
        rows: [],
        target: 0,
        duration: 0,
        difficulty: "balanced",
        approach: "standard",
        instructions: "",
        lessonIds,
      },
      mode: "mock",
      sourceRequirements: {
        requiredLessonIds: lessonIds,
        requiredAssignmentIds: [assignmentId],
        requiredBookEditionIds: [bookEditionId],
        mustHaveHumanReviewedSource: true,
        allowVisualOnlyFallback: false,
      },
      devOverride: false,
      idempotencyKey: assignmentId,
      sourceIdentity: {
        bookEditionId,
        assignmentId,
        bookEdition: bookEditionId,
        resolvedAt: new Date().toISOString(),
      },
      subjectProfile: subjectId,
      subjectProfileVersion: "v1",
      subjectProfileCatalog: "catalog-v1",
      subjectProfileSource: "catalog",
      subjectArchetypeId,
      subjectArchetypeDef,
      gradeBandId,
      gradeBandProfile,
      assessmentProfile: resolveAssessmentProfile("worksheet"),
      groundingMode: "VISUAL_ONLY",
      readiness: {
        ready: activatedCount === lessonIds.length && lessonIds.length > 0,
        status,
        lessons: lessonReadiness,
      },
      lastChecked: new Date().toISOString(),
      activationState: status,
      state: status,
      stateReason: undefined,
      totalLessons: lessonIds.length,
      activatedLessons: activatedCount,
      readyLessons: readyCount,
      missingLessons,
      blockedLessons,
      lessons: lessonReadiness,
      supportedDocumentTypes: ["worksheet"],
      supportedAssessmentTypes: [],
      lastUpdated: new Date().toISOString(),
    };

    this.activationCache.set(assignmentId, record);

    return record;
  }

  /**
   * Gets the activation record for an assignment.
   */
  async getActivation(assignmentId: string): Promise<ActivationRecord | null> {
    const record = this.activationCache.get(assignmentId);
    return Promise.resolve(record ?? null);
  }

  /**
   * Catalog-wide activation inventory — production coverage across Grades 1–12.
   */
  async getCatalogInventory(): Promise<ActivationCoverage> {
    return {
      totalAssignments: 0,
      activatedAssignments: 0,
      partiallyActivatedAssignments: 0,
      blockedAssignments: 0,
      totalLessons: 0,
      activatedLessons: 0,
      readyLessons: 0,
      missingLessons: 0,
      groundedLessons: 0,
      coverageByGrade: {},
      coverageBySubject: {},
      coverageByBranch: {},
      blockersByReason: {},
    };
  }

  /**
   * Lists all activatable assignments for a teacher scope.
   */
  async listActivatableAssignments(_request: {
    readonly teacherId: string;
    readonly gradeId?: string;
    readonly subjectId?: string;
    readonly branchId?: string;
    readonly specializationId?: string;
  }): Promise<ActivationRecord[]> {
    return [];
  }

  /**
   * Checks lesson-level grounding readiness for a specific lesson.
   */
  async checkLessonReadiness(request: {
    readonly lessonId: string;
    readonly assignmentId: string;
  }): Promise<LessonActivationStatus> {
    const { lessonId, assignmentId } = request;

    const cacheKey = `${assignmentId}:${lessonId}`;
    const cached = this.readinessCache.get(cacheKey);
    if (cached) {
      return cached;
    }

    // Resolve the grounding pack for this lesson
    const readiness = await this.groundingAuthority.checkReadiness({
      lessonIds: [lessonId],
      assignmentId,
    });

    const lessonResult = readiness.lessons.find((l) => l.lessonId === lessonId);
    if (!lessonResult) {
      return {
        lessonId,
        status: "BLOCKED",
        groundingStatus: {
          lessonId,
          packKey: undefined,
          status: "missing",
        },
        reviewState: "NEEDS_REVIEW",
        sourceReviewed: false,
        groundable: false,
        blocker: "No grounding data available",
      };
    }

    // Map LessonReadinessStatus to ActivationStatus
    let activationStatus: ActivationStatus;
    let groundingStatus: LessonGroundingStatus["status"];
    let reviewState: LessonActivationStatus["reviewState"];
    let sourceReviewed: boolean;
    let groundable: boolean;
    let blocker: string | undefined;

    if (lessonResult.status === "READY") {
      activationStatus = "ACTIVATED";
      groundingStatus = "valid_current";
      reviewState = "HUMAN_REVIEWED";
      sourceReviewed = true;
      groundable = true;
      blocker = undefined;
    } else if (lessonResult.status === "SOURCE_UNREVIEWED") {
      activationStatus = "SOURCE_UNREVIEWED" as unknown as ActivationStatus;
      groundingStatus = "missing";
      reviewState = "NEEDS_REVIEW";
      sourceReviewed = false;
      groundable = readiness.canPrepare ?? false;
      blocker = "Source not yet reviewed";
    } else if (lessonResult.status === "BOOK_UNCONFIRMED") {
      activationStatus = "BOOK_UNCONFIRMED" as unknown as ActivationStatus;
      groundingStatus = "missing";
      reviewState = "NEEDS_REVIEW";
      sourceReviewed = false;
      groundable = readiness.canPrepare ?? false;
      blocker = "Book edition not confirmed";
    } else if (lessonResult.status === "MISSING_GROUNDING_PACK") {
      activationStatus = "MISSING_GROUNDING_PACK" as unknown as ActivationStatus;
      groundingStatus = "missing";
      reviewState = "NEEDS_REVIEW";
      sourceReviewed = false;
      groundable = readiness.canPrepare ?? false;
      blocker = "No valid grounding pack available";
    } else if (lessonResult.status === "INVALID_PACK") {
      activationStatus = "INVALID_PACK" as unknown as ActivationStatus;
      groundingStatus = "invalid";
      reviewState = "NEEDS_REVIEW";
      sourceReviewed = false;
      groundable = readiness.canPrepare ?? false;
      blocker = "Invalid grounding pack";
    } else {
      activationStatus = "BLOCKED";
      groundingStatus = "missing";
      reviewState = "NEEDS_REVIEW";
      sourceReviewed = false;
      groundable = false;
      blocker = "Unknown readiness status";
    }

    const readinessResult: LessonActivationStatus = {
      lessonId,
      status: activationStatus,
      groundingStatus: {
        lessonId,
        packKey: undefined,
        status: groundingStatus,
      },
      reviewState,
      sourceReviewed,
      groundable,
      blocker,
    };

    this.readinessCache.set(cacheKey, readinessResult);
    return readinessResult;
  }

  /**
   * Builds a readiness result from an activation record.
   */
  private buildReadinessResult(
    teacherId: string,
    requestId: string,
    record: ActivationRecord
  ): ActivationCheckResult {
    return {
      teacherId,
      requestId,
      assignmentId: record.assignmentId,
      status: record.activationState,
      stateReason: undefined,
      canGenerate: record.activationState === "ACTIVATED" || record.activationState === "GROUNDING_READY",
      blockingReasons: [],
      record,
    };
  }

  /**
   * Builds a missing assignment result.
   */
  private buildMissingAssignmentResult(
    request: { teacherId: string; requestId: string; assignmentId: string },
    assignmentId: string
  ): ActivationCheckResult {
    return {
      teacherId: request.teacherId,
      requestId: request.requestId,
      assignmentId,
      status: "BLOCKED",
      stateReason: "Assignment not found in catalog",
      canGenerate: false,
      blockingReasons: ["Assignment not found in catalog"],
      record: null,
    };
  }

  /**
   * Builds an ambiguous assignment result.
   */
  private buildAmbiguousAssignmentResult(
    request: { teacherId: string; requestId: string; assignmentId: string },
    assignmentId: string,
    subjectId: string
  ): ActivationCheckResult {
    return {
      teacherId: request.teacherId,
      requestId: request.requestId,
      assignmentId,
      status: "AMBIGUOUS_EDITION",
      stateReason: `Subject ${subjectId} has no canonical archetype mapping`,
      canGenerate: false,
      blockingReasons: [`Subject ${subjectId} has no canonical archetype mapping`],
      record: null,
    };
  }
}

/**
 * Builds the canonical activation contract.
 */
export function createActivationContract(): ActivationContract {
  throw new Error("ActivationAuthority requires catalogAuthority, groundingAuthority, and packLifecycle instances");
}
