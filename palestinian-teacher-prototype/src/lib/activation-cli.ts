/**
 * Activation CLI Tooling — command-line interface for curriculum activation
 * management. All commands are read-only or on-demand (zero provider calls
 * unless explicitly requested).
 */
import { buildActivationInventory } from "./activation-inventory.ts";
import { evaluateAssignmentReadiness } from "./activation-readiness.ts";
import { generateActivationManifest } from "./activation-manifest.ts";
import type { CatalogAuthority } from "../../server/curriculum/catalog-authority.ts";
import type { ActivationStatus } from "./curriculum-activation.ts";

export const activationCliVersion = "activation-cli-v1" as const;

export interface CliOptions {
  readonly catalogAuthority: CatalogAuthority;
  readonly getAssignmentStatus: (assignmentId: string) => Promise<{ status: ActivationStatus; blocker?: string }>;
}

export interface CliCommandResult {
  readonly success: boolean;
  readonly output: string;
  readonly data?: any;
}

export class ActivationCli {
  private readonly catalogAuthority: CatalogAuthority;
  private readonly getAssignmentStatus: CliOptions["getAssignmentStatus"];

  constructor(options: CliOptions) {
    this.catalogAuthority = options.catalogAuthority;
    this.getAssignmentStatus = options.getAssignmentStatus;
  }

  /**
   * Inventory command — builds and displays the national activation inventory.
   */
  async inventory(): Promise<CliCommandResult> {
    try {
      const inventory = await buildActivationInventory(
        this.catalogAuthority,
        this.getAssignmentStatus
      );

      const lines: string[] = [];
      lines.push(`=== Curriculum Activation Inventory ===`);
      lines.push(`Academic Year: ${inventory.academicYear}`);
      lines.push(`Total Assignments: ${inventory.totalAssignments}`);
      lines.push("");
      lines.push(`--- By Status ---`);
      for (const [status, count] of Object.entries(inventory.summary.byStatus)) {
        if (count > 0) {
          lines.push(`  ${status}: ${count}`);
        }
      }
      lines.push("");
      lines.push(`--- By Grade ---`);
      for (const [grade, counts] of Object.entries(inventory.summary.byGrade)) {
        lines.push(`  ${grade}: ${counts.activated}/${counts.total} activated, ${counts.blocked} blocked`);
      }
      lines.push("");
      lines.push(`--- By Subject ---`);
      for (const [subject, counts] of Object.entries(inventory.summary.bySubject)) {
        lines.push(`  ${subject}: ${counts.activated}/${counts.total} activated, ${counts.blocked} blocked`);
      }
      lines.push("");
      lines.push(`--- Blocked by Reason ---`);
      for (const [reason, count] of Object.entries(inventory.summary.blockedByReason)) {
        lines.push(`  ${reason}: ${count}`);
      }

      return {
        success: true,
        output: lines.join("\n"),
        data: inventory,
      };
    } catch (error) {
      return {
        success: false,
        output: `Inventory failed: ${error instanceof Error ? error.message : String(error)}`,
      };
    }
  }

  /**
   * Manifest command — generates an activation manifest for a scope.
   */
  async manifest(
    scope: "cohort" | "grade" | "subject" | "branch" | "full",
    scopeId: string
  ): Promise<CliCommandResult> {
    try {
      // Build inventory first
      const inventory = await buildActivationInventory(
        this.catalogAuthority,
        this.getAssignmentStatus
      );

      // Filter entries by scope
      let entries = inventory.entries;
      if (scope !== "full") {
        entries = entries.filter(e => {
          switch (scope) {
            case "grade": return e.gradeId === scopeId;
            case "subject": return e.subjectId === scopeId;
            case "branch": return e.branchId === scopeId;
            default: return true;
          }
        });
      }

      const manifestEntries = entries.map(e => ({
        assignmentId: e.assignmentId,
        gradeId: e.gradeId,
        subjectId: e.subjectId,
        branchId: e.branchId,
        specializationId: e.specializationId,
        semester: e.semester,
        bookEditionId: e.bookEditionId,
        activationStatus: e.activationStatus,
        blockedReason: e.blockedReason,
        lastUpdated: new Date().toISOString(),
      }));

      const manifest = generateActivationManifest(
        scope,
        scopeId,
        manifestEntries,
        inventory.summary.blockedByReason
      );

      return {
        success: true,
        output: `Manifest generated: ${manifest.totalAssignments} assignments, ${manifest.activatedAssignments} activated, ${manifest.blockedAssignments} blocked. Checksum: ${manifest.checksum}`,
        data: manifest,
      };
    } catch (error) {
      return {
        success: false,
        output: `Manifest failed: ${error instanceof Error ? error.message : String(error)}`,
      };
    }
  }

  /**
   * Readiness command — checks activation readiness for a specific assignment.
   */
  async readiness(assignmentId: string): Promise<CliCommandResult> {
    try {
      const catalogEntry = this.catalogAuthority.getAssignment(assignmentId);
      if (!catalogEntry) {
        return {
          success: false,
          output: `Assignment ${assignmentId} not found in catalog`,
        };
      }

      const { status } = await this.getAssignmentStatus(assignmentId);

      // We need lesson readiness data; for CLI we use a simplified check
      const result = evaluateAssignmentReadiness(status, []);

      return {
        success: true,
        output: `Assignment ${assignmentId}: ${status}\n` +
          `Readiness: ${result.readiness}\n` +
          `Can Generate: ${result.canGenerate}\n` +
          `Reasons: ${result.reasons.join(", ")}\n` +
          `Blocking: ${result.blockingReasons.join(", ") || "none"}\n` +
          `Required Actions: ${result.requiredActions.join(", ") || "none"}`,
        data: { assignmentId, status, readiness: result },
      };
    } catch (error) {
      return {
        success: false,
        output: `Readiness check failed: ${error instanceof Error ? error.message : String(error)}`,
      };
    }
  }
}
