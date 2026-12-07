import { GenerationError } from "../../src/lib/generation-contract.ts";

export function parseGroundingRunMode(args: string[]) {
  const index = args.indexOf("--attempt");
  const raw = index < 0 ? "1" : args[index + 1];
  if (raw !== "1" && raw !== "2") throw new GenerationError("INVALID_ATTEMPT_NUMBER");
  return { attempt: Number(raw), execute: args.includes("--execute"), preflight: args.includes("--preflight") };
}

/** Only dispatches an eligible explicit execution; preflight always wins. */
export async function dispatchGroundingExecution<T>(mode: ReturnType<typeof parseGroundingRunMode>, eligible: boolean,
  executor: () => Promise<T>) {
  if (!eligible || !mode.execute || mode.preflight) return;
  return executor();
}
