/**
 * Idempotency Contract — canonical contract for generation request idempotency.
 * 
 * Defines the single authoritative behavior for REQUEST_ALREADY_COMPLETED handling.
 */

export const idempotencyContractVersion = "generation-idempotency-v1" as const;

export interface IdempotencyKey {
  readonly teacherId: string;
  readonly task: "worksheet" | "exam" | "lesson_plan";
  readonly documentType?: string;
  readonly curriculumHash: string;
  readonly configHash: string;
}

export interface IdempotencyClaim {
  readonly status: "OWNED" | "IN_PROGRESS" | "COMPLETED" | "FAILED" | "CONFLICT";
  readonly artifactId?: string;
  readonly fingerprint?: string;
}

export interface IdempotencyRecord {
  readonly requestId: string;
  readonly teacherId: string;
  readonly fingerprint: string;
  readonly status: "IN_PROGRESS" | "COMPLETED" | "FAILED";
  readonly artifactId?: string;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly attemptCount: number;
  readonly lastAttemptId?: string;
}

export type IdempotencyStatus = "OWNED" | "IN_PROGRESS" | "COMPLETED" | "FAILED" | "CONFLICT";

export type ClaimStatus = IdempotencyStatus;

export interface IdempotencyContract {
  /**
   * Claims a logical generation request.
   * Returns OWNED if this caller owns the request, CONFLICT if another caller owns it,
   * IN_PROGRESS if another attempt is in progress, COMPLETED if already done, FAILED if failed.
   */
  claimLogical(teacherId: string, logicalRequestId: string, fingerprint: string): Promise<IdempotencyClaim>;
  
  /**
   * Marks a logical request as completed with the resulting artifact.
   */
  finishLogical(teacherId: string, logicalRequestId: string, artifactId?: string, priorStatus?: "IN_PROGRESS" | "FAILED"): Promise<void>;
  
  /**
   * Abandons a logical request (allows retry with new idempotency key).
   */
  abandonLogical(teacherId: string, logicalRequestId: string): Promise<void>;
  
  /**
   * Checks if a logical request has been completed and returns the artifact if so.
   */
  checkCompleted(logicalRequestId: string): Promise<{ completed: boolean; artifactId?: string }>;
  
  /**
   * Gets the idempotency record for a logical request.
   */
  getRecord(logicalRequestId: string): Promise<IdempotencyRecord | null>;
}

/**
 * Canonical idempotency contract implementation.
 * 
 * Rules:
 * 1. REQUEST_ALREADY_COMPLETED returns the prior artifact when it exists.
 * 2. When artifact is missing, returns REPLACEMENT_ID_REQUIRED (not 409).
 * 3. No automatic provider retry — caller decides.
 * 3. Every attempt writes to attempt ledger.
 */
export class IdempotencyContractImpl {
  private store: any; // OpenAIPilotStore
  
  constructor(store: any) {
    this.store = store;
  }
  
  async claimLogical(teacherId: string, logicalRequestId: string, fingerprint: string): Promise<{ status: IdempotencyStatus; artifactId?: string; fingerprint?: string }> {
    const existing = this.store.claimLogical(teacherId, logicalRequestId, fingerprint);
    if (existing.status === "CONFLICT") {
      return { status: "CONFLICT", fingerprint: existing.request_fingerprint };
    }
    if (existing.status === "IN_PROGRESS") {
      return { status: "IN_PROGRESS" };
    }
    if (existing.status === "COMPLETED") {
      return { status: "COMPLETED", artifactId: existing.artifact_id };
    }
    if (existing.status === "FAILED") {
      return { status: "FAILED" };
    }
    return { status: "OWNED" };
  }
  
  async finishLogical(teacherId: string, logicalRequestId: string, artifactId?: string, _priorStatus: "IN_PROGRESS" | "FAILED" = "IN_PROGRESS"): Promise<void> {
    this.store.finishLogical(teacherId, logicalRequestId, artifactId);
  }
  
  async abandonLogical(teacherId: string, logicalRequestId: string): Promise<void> {
    this.store.abandonLogical(teacherId, logicalRequestId);
  }
  
  async checkCompleted(_logicalRequestId: string): Promise<{ completed: boolean; artifactId?: string }> {
    // This would query the store for completed requests
    return { completed: false };
  }
  
  async getRecord(_logicalRequestId: string): Promise<any> {
    // Query the store
    return null;
  }
}

/**
 * Decides idempotency action for books.ts integration.
 * Input: current claim status and artifact state.
 * Output: action to take and associated code/artifact/reason.
 */
export interface IdempotencyDecisionInput {
  status: ClaimStatus;
  artifactId?: string;
  artifactExists?: boolean;
}

export interface IdempotencyDecisionOutput {
  action: "REJECT" | "WAIT" | "REPLACE_REQUEST_ID" | "RETURN_ARTIFACT";
  code: string;
  artifactId?: string;
  reason?: string;
}

export function decideIdempotency(input: IdempotencyDecisionInput): IdempotencyDecisionOutput {
  if (input.status === "COMPLETED" && input.artifactId && input.artifactExists) {
    return { action: "RETURN_ARTIFACT", code: "REQUEST_ALREADY_COMPLETED", artifactId: input.artifactId };
  }
  if (input.status === "COMPLETED" && !input.artifactId) {
    return { action: "REPLACE_REQUEST_ID", code: "REPLACEMENT_ID_REQUIRED", reason: "Prior artifact missing; client must supply a replacement idempotency key" };
  }
  if (input.status === "IN_PROGRESS") {
    return { action: "WAIT", code: "REQUEST_IN_PROGRESS" };
  }
  if (input.status === "CONFLICT") {
    return { action: "REJECT", code: "REQUEST_CONFLICT" };
  }
  return { action: "RETURN_ARTIFACT", code: "NEW_REQUEST" };
}

/**
 * Canonical error for missing artifact on completed request.
 * Returned instead of 409 when artifact is missing.
 */
export class ReplacementIdRequiredError extends Error {
  readonly code = "REPLACEMENT_ID_REQUIRED";
  readonly logicalRequestId: string;
  readonly originalRequestId: string;
  
  constructor(logicalRequestId: string, originalRequestId: string) {
    super("Prior artifact missing; client must supply a replacement idempotency key");
    this.name = "ReplacementIdRequiredError";
    (this as any).code = "REPLACEMENT_ID_REQUIRED";
    this.logicalRequestId = logicalRequestId;
    this.originalRequestId = originalRequestId;
  }
}

/**
 * Error for REQUEST_ALREADY_COMPLETED with existing artifact.
 */
export class RequestAlreadyCompletedError extends Error {
  readonly code = "REQUEST_ALREADY_COMPLETED";
  readonly artifactId: string;
  readonly logicalRequestId: string;
  
  constructor(artifactId: string, logicalRequestId: string) {
    super("Generation request already completed");
    this.name = "RequestAlreadyCompletedError";
    (this as any).code = "REQUEST_ALREADY_COMPLETED";
    this.artifactId = artifactId;
    this.logicalRequestId = logicalRequestId;
  }
}

/**
 * Creates the logical request ID from the request parameters.
 * This is the canonical fingerprint for idempotency.
 */
export function generateLogicalRequestId(params: {
  teacherId: string;
  task: string;
  documentType?: string;
  curriculumHash: string;
  configHash: string;
}): string {
  const payload = `${params.teacherId}|${params.task}|${params.documentType ?? ""}|${params.curriculumHash}|${params.configHash}`;
  let hash = 0;
  for (let i = 0; i < payload.length; i++) {
    hash = ((hash << 5) - hash) + payload.charCodeAt(i);
    hash |= 0;
  }
  return `req_${Math.abs(hash).toString(36)}`;
}

/**
 * Creates the curriculum hash for idempotency.
 * Includes all curriculum coordinates that affect the generation.
 */
export function generateCurriculumHash(params: {
  gradeId: string;
  subjectId: string;
  semester?: number;
  branchId?: string;
  specializationId?: string;
  assignmentId?: string;
  unitId?: string;
  lessonId?: string;
  lessonIds?: readonly string[];
}): string {
  const payload = JSON.stringify({
    gradeId: params.gradeId,
    subjectId: params.subjectId,
    semester: params.semester,
    branchId: params.branchId,
    specializationId: params.specializationId,
    assignmentId: params.assignmentId,
    unitId: params.unitId,
    lessonId: params.lessonId,
    lessonIds: params.lessonIds ? [...params.lessonIds].sort() : undefined,
  });
  let hash = 0;
  for (let i = 0; i < payload.length; i++) {
    hash = ((hash << 5) - hash) + payload.charCodeAt(i);
    hash |= 0;
  }
  return `cur_${Math.abs(hash).toString(36)}`;
}

/**
 * Creates the config hash for idempotency.
 * Includes all config fields that affect generation output.
 */
export function generateConfigHash(config: any): string {
  const payload = JSON.stringify({
    rows: config.rows?.map((r: any) => ({ type: r.type, enabled: r.enabled, count: r.count, marks: r.marks })),
    target: config.target,
    duration: config.duration,
    difficulty: config.difficulty,
    approach: config.approach,
    instructions: config.instructions,
    lessonIds: config.lessonIds,
  });
  let hash = 0;
  for (let i = 0; i < payload.length; i++) {
    hash = ((hash << 5) - hash) + payload.charCodeAt(i);
    hash |= 0;
  }
  return `cfg_${Math.abs(hash).toString(36)}`;
}