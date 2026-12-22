/**
 * Phase F — Beta CLI Tooling (minimal)
 *
 * Command-line interface for beta curriculum activation management.
 * Read-only inspection commands.
 *
 * Zero provider calls unless explicitly requested.
 */
import type { CatalogAuthority } from "../../server/curriculum/catalog-authority.ts";
import type { ActivationStatus } from "./curriculum-activation.ts";
import { buildActivationInventory } from "./activation-inventory.ts";

export const betaCliVersion = "beta-cli-v1" as const;

export interface CliCommandResult {
  readonly success: boolean;
  readonly output: string;
  readonly data?: any;
}

export class BetaCli {
  private readonly catalogAuthority: CatalogAuthority;
  private readonly getAssignmentStatus: (assignmentId: string) => Promise<{ status: ActivationStatus; blocker?: string }>;

  constructor(options: {
    catalogAuthority: CatalogAuthority;
    getAssignmentStatus: (assignmentId: string) => Promise<{ status: ActivationStatus; blocker?: string }>;
    betaDir?: string;
  }) {
    this.catalogAuthority = options.catalogAuthority;
    this.getAssignmentStatus = options.getAssignmentStatus;
  }

  /**
   * Beta inventory command — builds and displays the beta activation inventory
   * with read-only status.
   */
  async betaInventory(): Promise<CliCommandResult> {
    try {
      const inventory = await buildActivationInventory(
        this.catalogAuthority,
        this.getAssignmentStatus
      );

      const lines: string[] = [];
      lines.push("=== Beta Activation Inventory ===");
      lines.push(`Total Assignments: ${inventory.totalAssignments}`);
      lines.push(`Activated: ${inventory.summary.byStatus.ACTIVATED || 0}`);
      lines.push(`Source Available: ${inventory.summary.byStatus.SOURCE_AVAILABLE || 0}`);
      lines.push(`Structured: ${inventory.summary.byStatus.STRUCTURED || 0}`);
      lines.push(`Review Required: ${inventory.summary.byStatus.REVIEW_REQUIRED || 0}`);
      lines.push(`Partially Reviewed: ${inventory.summary.byStatus.PARTIALLY_REVIEWED || 0}`);
      lines.push(`Blocked: ${inventory.summary.byStatus.BLOCKED || 0}`);
      lines.push(`Ambiguous Edition: ${inventory.summary.byStatus.AMBIGUOUS_EDITION || 0}`);
      lines.push("");
      lines.push("--- By Grade ---");
      for (const [grade, counts] of Object.entries(inventory.summary.byGrade as Record<string, { total: number; activated: number; blocked: number }>)) {
        lines.push(`  ${grade}: ${counts.total} total, ${counts.activated} activated, ${counts.blocked} blocked`);
      }
      lines.push("");
      lines.push("--- Blocked by Reason ---");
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
        output: `Beta inventory failed: ${error instanceof Error ? error.message : String(error)}`,
      };
    }
  }

  /**
   * Beta readiness check — verifies the system is ready for beta teachers.
   */
  async betaReadiness(): Promise<CliCommandResult> {
    try {
      const inventory = await buildActivationInventory(
        this.catalogAuthority,
        this.getAssignmentStatus
      );

      const readyBooks = inventory.summary.byStatus.ACTIVATED || 0;
      const sourceAvailableBooks = inventory.summary.byStatus.SOURCE_AVAILABLE || 0;
      const totalAssignments = inventory.totalAssignments;

      const lines: string[] = [];
      lines.push("=== Beta Readiness Check ===");
      lines.push(`Total Assignments: ${totalAssignments}`);
      lines.push(`Source Available: ${sourceAvailableBooks}`);
      lines.push(`Ready for Beta: ${readyBooks}`);
      lines.push("");
      lines.push(`Ready for beta teachers: ${readyBooks > 0 ? "YES" : "NO"}`);
      lines.push("");
      lines.push(`Ready lessons available for immediate generation.`);
      lines.push(`Remaining assignments need lesson structure extraction and human review.`);

      return {
        success: readyBooks > 0,
        output: lines.join("\n"),
        data: { readyBooks, totalAssignments, sourceAvailableBooks },
      };
    } catch (error) {
      return {
        success: false,
        output: `Beta readiness check failed: ${error instanceof Error ? error.message : String(error)}`,
      };
    }
  }
}
