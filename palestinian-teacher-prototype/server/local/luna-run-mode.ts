import { GenerationError } from "../../src/lib/generation-contract.ts";
import { parseGroundingRunMode, dispatchGroundingExecution } from "./grounding-run-mode.ts";
export const lunaLogicalRequestId = "fa81e25fdd28a0ec49d41fa90f1ab93639e2ea4a121651ea4bc30d193c09db8a";
export function parseLunaRunMode(args: string[]) {
  const index = args.indexOf("--attempt");
  const third = index >= 0 && args[index + 1] === "3";
  const mode = third ? { attempt: 3, execute: args.includes("--execute"), preflight: args.includes("--preflight") }
    : parseGroundingRunMode(args);
  const rest = args.filter((_, i) => args[i] !== "--attempt" && args[i - 1] !== "--attempt");
  if (args.filter(x => x === "--attempt").length > 1 || rest.length !== 1 || !["--execute", "--preflight"].includes(rest[0]!))
    throw new GenerationError("EXPLICIT_SINGLE_MODE_REQUIRED");
  return mode;
}
export const dispatchLunaExecution = dispatchGroundingExecution;
export type LunaRetryState = {
  attempt: number; priorStatus?: string; priorReservation?: string; providerUsagePresent: boolean;
  activeReservations: number; validWorksheetExists: boolean; packValid: boolean; attemptAlreadyExists: boolean; secondStatus?: string; secondReservation?: string; secondUsagePresent?: boolean;
};
export function evaluateLunaRetryEligibility(s: LunaRetryState) {
  const firstEligible = s.attempt === 2 && s.priorStatus === "NETWORK_ERROR" && s.priorReservation === "RELEASED" &&
    !s.providerUsagePresent && s.activeReservations === 0 && !s.validWorksheetExists && s.packValid && !s.attemptAlreadyExists;
  const thirdEligible = s.attempt === 3 && s.priorStatus === "NETWORK_ERROR" && s.priorReservation === "RELEASED" && !s.providerUsagePresent &&
    s.secondStatus === "unsupported_evidence" && s.secondReservation === "COMPLETED" && s.secondUsagePresent === true &&
    s.activeReservations === 0 && !s.validWorksheetExists && s.packValid && !s.attemptAlreadyExists;
  const eligible = firstEligible || thirdEligible;
  return { eligible, reason: eligible ? null : ![1, 2, 3].includes(s.attempt) ? "INVALID_ATTEMPT_NUMBER" : "LUNA_RETRY_PRECONDITIONS_FAILED" };
}
