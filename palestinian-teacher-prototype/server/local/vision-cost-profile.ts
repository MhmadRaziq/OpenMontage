/** Application-side budgeting assumptions, not a provider billing guarantee. */
export const visionCostProfiles = {
  "gpt-6.1-terra": { version: "1", detail: "high", patchSizePx: 32, maxPatchCountPerImage: 30_000,
    conservativeTokenMultiplier: 3, sourceCheckedAt: "2026-11-26",
    sourceUrl: "https://developers.openai.com/api/docs/guides/images-vision" },
} as const;

export function imagePatchUpperBound(width: number, height: number) {
  if (!Number.isSafeInteger(width) || !Number.isSafeInteger(height) || width < 1 || height < 1)
    throw Error("PILOT_IMAGE_COST_ESTIMATE_UNAVAILABLE");
  const profile = visionCostProfiles["gpt-6.1-terra"];
  const patchCount = Math.ceil(width / profile.patchSizePx) * Math.ceil(height / profile.patchSizePx);
  if (!Number.isSafeInteger(patchCount) || patchCount > profile.maxPatchCountPerImage)
    throw Error("IMAGE_EXCEEDS_SAFE_PATCH_LIMIT");
  return { width, height, patchCount, tokenUpperBound: patchCount * profile.conservativeTokenMultiplier };
}
import { execFile } from "node:child_process";
import { readFile } from "node:fs/promises";
import { promisify } from "node:util";


const run = promisify(execFile);
export const REQUEST_OVERHEAD_TOKEN_ALLOWANCE = 1024;
const unavailable = (): never => { throw Error("PILOT_IMAGE_COST_ESTIMATE_UNAVAILABLE"); };

export async function readLocalImageDimensions(path: string) {
  try {
    const { stdout } = await run("webpinfo", ["-bitstream_info", path], { timeout: 10000, maxBuffer: 65536 });
    const width = Number(stdout.match(/Width\s*:\s*(\d+)/i)?.[1]);
    const height = Number(stdout.match(/Height\s*:\s*(\d+)/i)?.[1]);
    if (!Number.isSafeInteger(width) || !Number.isSafeInteger(height) || width < 1 || height < 1) return unavailable();
    return { width, height };
  } catch { return unavailable(); }
}

function costMicro(tokens: number, price: number) {
  if (!Number.isSafeInteger(tokens) || tokens < 0 || !Number.isFinite(price) || price < 0) return unavailable();
  const value = String(price);
  if (!/^\d+(?:\.\d+)?$/.test(value)) return unavailable();
  const [whole, fraction = ""] = value.split(".");
  const denominator = 10n ** BigInt(fraction.length);
  const numerator = BigInt(tokens) * BigInt(whole + fraction);
  const rounded = (numerator + denominator - 1n) / denominator;
  if (rounded > BigInt(Number.MAX_SAFE_INTEGER)) return unavailable();
  return Number(rounded);
}

export async function estimateVisionRequestMaxCost(options: { model: string; imagePaths: string[];
  textTokenUpperBound: number; maxOutputTokens: number; requestOverheadTokenAllowance?: number }) {
  const { model, imagePaths, textTokenUpperBound, maxOutputTokens } = options;
  const overhead = options.requestOverheadTokenAllowance ?? REQUEST_OVERHEAD_TOKEN_ALLOWANCE;
  if (model !== "gpt-6.1-terra" || !imagePaths.length || !Number.isSafeInteger(textTokenUpperBound) || textTokenUpperBound < 0 ||
      !Number.isSafeInteger(maxOutputTokens) || maxOutputTokens < 1 || !Number.isSafeInteger(overhead) || overhead < 0) return unavailable();
  const pricing = JSON.parse(await readFile(new URL("../../ai-generation/pricing/openai-pricing.json", import.meta.url), "utf8")) as {
    models: Record<string, { inputPerMillion: number; outputPerMillion: number }>;
  };
  const price = Object.hasOwn(pricing.models, model) ? pricing.models[model] : undefined;
  if (!price) return unavailable();
  const images = await Promise.all(imagePaths.map(async (path, imageIndex) => ({ imageIndex,
    ...imagePatchUpperBound(...Object.values(await readLocalImageDimensions(path)) as [number, number]) })));
  const imageTokenUpperBound = images.reduce((sum, image) => sum + image.tokenUpperBound, 0);
  const inputTokenUpperBound = imageTokenUpperBound + textTokenUpperBound + overhead;
  const inputCostMicroUsd = costMicro(inputTokenUpperBound, price.inputPerMillion);
  const outputCostMicroUsd = costMicro(maxOutputTokens, price.outputPerMillion);
  const estimatedMaxCostMicroUsd = inputCostMicroUsd + outputCostMicroUsd;
  if (!Number.isSafeInteger(estimatedMaxCostMicroUsd) || estimatedMaxCostMicroUsd <= 0) return unavailable();
  return { estimatorVersion: "1", model, detail: "high" as const, images, imageTokenUpperBound, textTokenUpperBound,
    requestOverheadTokenAllowance: overhead, inputTokenUpperBound, maxOutputTokens, inputCostMicroUsd, outputCostMicroUsd, estimatedMaxCostMicroUsd };
}
