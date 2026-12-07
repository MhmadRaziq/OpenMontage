import type { AssessmentVisualResource, RenderableVisualAsset } from "./types.ts";

/**
 * Only same-origin, local assets may be rendered. Canonical visualRef strings
 * are evidence pointers; they never become image URLs on their own.
 */
const canonicalVisualRef = /^[A-Za-z0-9_-]+:(?:figure|table):\d+$/u;

type VisualCandidate = {
  visualAsset?: RenderableVisualAsset | { src?: string; alt?: string; caption?: string };
  image?: { src?: string; alt?: string; caption?: string };
  visualRef?: string;
  visualCaption?: string;
  requiresVisualContext?: boolean;
};

export function isSafeLocalVisualAssetSrc(src: string | undefined): src is string {
  if (!src) return false;
  const value = src.trim();
  if (!value || value.includes("\\") || value.includes("..")) return false;
  if (/^[a-z][a-z0-9+.-]*:/iu.test(value)) return false;
  if (value.startsWith("//")) return false;
  return value.startsWith("/") || value.startsWith("./") || /^[A-Za-z0-9._-]+(?:\/[A-Za-z0-9._-]+)*$/u.test(value);
}

/**
 * Maps a canonical artifact question to the smallest document-model visual
 * resource that the renderer can display honestly. Description-backed refs
 * stay textual; unsupported refs never become a pretend image.
 */
export function resolveAssessmentVisualResource(input: VisualCandidate): AssessmentVisualResource | undefined {
  const candidate = input.visualAsset?.src ? input.visualAsset : input.image?.src ? input.image : undefined;
  if (candidate) {
    if (!isSafeLocalVisualAssetSrc(candidate.src)) {
      return { status: "unsupported", description: input.visualCaption };
    }
    return {
      status: "asset",
      asset: {
        src: candidate.src.trim(),
        alt: candidate.alt || input.visualCaption || "رسم توضيحي",
        caption: candidate.caption || input.visualCaption,
      },
      description: input.visualCaption,
    };
  }
  if (input.visualRef) {
    if (!canonicalVisualRef.test(input.visualRef)) {
      return { status: "unsupported", description: input.visualCaption };
    }
    return { status: "description_only", description: input.visualCaption };
  }
  if (input.requiresVisualContext) {
    return { status: "description_only", description: input.visualCaption };
  }
  return undefined;
}
