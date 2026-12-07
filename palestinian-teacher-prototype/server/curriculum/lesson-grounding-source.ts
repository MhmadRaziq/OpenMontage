import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync, renameSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { GenerationError } from "../../src/lib/generation-contract.ts";
import { cacheKey, PILOT_EDITION, PILOT_SHA, validateBundle, type GroundingSourceBundle } from "./grounding-source.ts";

const CACHE_DIR = ".ai-cache/nuqta-grounding-source";
const BUNDLE = `${CACHE_DIR}/bundle.json`;
const BALANCED = `${CACHE_DIR}/provider-ready-balanced.json`;
const ESTIMATES = `${CACHE_DIR}/optimization-estimates.json`;
const EXPECTED_PAGES = [8, 9, 10, 11, 12, 13, 14];
const PROFILE = "balanced-1536";
const EXPECTED_TOKENS = 42954;
const sha = (value: string | Uint8Array) => createHash("sha256").update(value).digest("hex");
const fail = () => new GenerationError("source_unreviewed");

export type GroundingSourceDescriptor = {
  schemaVersion: 1;
  sourceId: string;
  lessonId: string;
  assignmentId: string;
  bookEditionId: string;
  pdfSha256: string;
  pageStart: number;
  pageEnd: number;
  physicalPages: number[];
  authority: "rendered_pdf_page";
  ocr: { engine: "nuqta"; mode: "markdown"; role: "supporting_only"; cacheDirectory: string; transcriptionCount: number };
  providerImages: { payloadPath: string; profile: string; imageCount: number };
  estimatedInputTokens: number;
  rightsStatus: string;
  references: { bundleSha256: string; balancedPayloadSha256: string; estimateSha256: string };
  pages: { physicalPage: number; renderedImagePath: string; renderedImageSha256: string; ocrCachePath: string;
    ocrTextSha256: string; balancedImageSha256: string }[];
};

type Identity = { assignmentId: string; bookEditionId: string; fileSha256: string };
type Lesson = { id: string; startPdfPage: number; endPdfPage: number };

function readJson(path: string) { return JSON.parse(readFileSync(path, "utf8")) as Record<string, any>; }

/** Build a metadata-only registration. OCR text and image bytes stay in their private cache files. */
export function buildGroundingSourceDescriptor(identity: Identity, lesson: Lesson, projectRoot = "."): GroundingSourceDescriptor {
  try {
    if (lesson.id !== "lesson-01-01" || identity.bookEditionId !== PILOT_EDITION || identity.fileSha256 !== PILOT_SHA ||
        lesson.startPdfPage !== EXPECTED_PAGES[0] || lesson.endPdfPage !== EXPECTED_PAGES.at(-1)) throw fail();
    const bundlePath = resolve(projectRoot, BUNDLE);
    const balancedPath = resolve(projectRoot, BALANCED);
    const estimatesPath = resolve(projectRoot, ESTIMATES);
    const bundle = readJson(bundlePath) as unknown as GroundingSourceBundle;
    const balanced = readJson(balancedPath);
    const estimates = readJson(estimatesPath);
    validateBundle(bundle);
    if (bundle.rightsStatus !== "unverified_for_commercial_ai_use" || bundle.ocr.engine !== "nuqta" || bundle.ocr.mode !== "markdown" ||
        JSON.stringify(bundle.pages.map((page) => page.physicalPage)) !== JSON.stringify(EXPECTED_PAGES) ||
        JSON.stringify(balanced.pages?.map((page: any) => page.physicalPage)) !== JSON.stringify(EXPECTED_PAGES)) throw fail();
    const estimate = estimates["1536"];
    if (estimate?.estimate?.total !== EXPECTED_TOKENS || estimate.images?.length !== EXPECTED_PAGES.length) throw fail();
    const cacheDir = resolve(projectRoot, `${CACHE_DIR}/ocr-cache`);
    const cacheEntries = readdirSync(cacheDir).filter((name) => name.endsWith(".json")).map((name) => ({
      name, data: readJson(join(cacheDir, name)),
    }));
    const pages = bundle.pages.map((page, index) => {
      const imagePath = resolve(projectRoot, page.image.pathOrAssetRef);
      if (!imagePath.startsWith(resolve(projectRoot, CACHE_DIR) + "/") || !existsSync(imagePath) || sha(readFileSync(imagePath)) !== page.image.sha256 ||
          page.ocr.status !== "supporting_transcription_not_authoritative" || !page.ocr.text.trim() || page.ocr.engine !== "nuqta" ||
          page.ocr.mode !== "markdown" || page.ocr.model !== bundle.ocr.model) throw fail();
      const balancedPage = balanced.pages[index];
      if (balancedPage.physicalPage !== page.physicalPage || balancedPage.supportingTranscription !== page.ocr.text ||
          balancedPage.image?.mimeType !== "image/webp" || typeof balancedPage.image?.data !== "string") throw fail();
      const balancedBytes = Buffer.from(balancedPage.image.data, "base64");
      const balancedHash = sha(balancedBytes);
      if (!balancedBytes.length || balancedHash !== estimate.images[index].sha256) throw fail();
      const cacheEntry = cacheEntries.find(({ name, data }) => data.key?.physicalPage === page.physicalPage && data.key?.pdfSha256 === identity.fileSha256 &&
          data.key?.imageSha256 === page.image.sha256 && data.key?.engine === "nuqta" && data.key?.mode === "markdown" &&
          data.key?.model === bundle.ocr.model && data.text === page.ocr.text && typeof data.raw === "string" &&
          name === `${cacheKey(data.key)}.json`);
      if (!cacheEntry) throw fail();
      return { physicalPage: page.physicalPage, renderedImagePath: page.image.pathOrAssetRef,
        renderedImageSha256: page.image.sha256, ocrCachePath: `${CACHE_DIR}/ocr-cache/${cacheEntry.name}`,
        ocrTextSha256: sha(page.ocr.text), balancedImageSha256: balancedHash };
    });
    return { schemaVersion: 1, sourceId: `nuqta-balanced:${lesson.id}:${identity.fileSha256.slice(0, 16)}`,
      lessonId: lesson.id, assignmentId: identity.assignmentId, bookEditionId: identity.bookEditionId, pdfSha256: identity.fileSha256,
      pageStart: lesson.startPdfPage, pageEnd: lesson.endPdfPage, physicalPages: EXPECTED_PAGES,
      authority: "rendered_pdf_page", ocr: { engine: "nuqta", mode: "markdown", role: "supporting_only",
        cacheDirectory: `${CACHE_DIR}/ocr-cache`, transcriptionCount: pages.length },
      providerImages: { payloadPath: BALANCED, profile: PROFILE, imageCount: pages.length }, estimatedInputTokens: EXPECTED_TOKENS,
      rightsStatus: bundle.rightsStatus,
      references: { bundleSha256: sha(readFileSync(bundlePath)), balancedPayloadSha256: sha(readFileSync(balancedPath)), estimateSha256: sha(readFileSync(estimatesPath)) },
      pages };
  } catch (error) {
    if (error instanceof GenerationError) throw error;
    throw fail();
  }
}

export function registerGroundingSource(identity: Identity, lesson: Lesson, lessonSourceRoot: string, projectRoot = ".") {
  const descriptor = buildGroundingSourceDescriptor(identity, lesson, projectRoot);
  const path = join(lessonSourceRoot, `${lesson.id}.grounding-source.json`);
  const temp = `${path}.tmp`;
  writeFileSync(temp, JSON.stringify(descriptor, null, 2) + "\n", { mode: 0o600 });
  renameSync(temp, path);
  return descriptor;
}

export function resolveRegisteredGroundingSource(identity: Identity, lesson: Lesson, lessonSourceRoot: string, projectRoot = ".") {
  const path = join(lessonSourceRoot, `${lesson.id}.grounding-source.json`);
  if (!existsSync(path)) throw fail();
  const registered = readJson(path) as unknown as GroundingSourceDescriptor;
  const current = buildGroundingSourceDescriptor(identity, lesson, projectRoot);
  if (JSON.stringify(registered) !== JSON.stringify(current)) throw fail();
  return current;
}

export function groundingSourcePath(lessonSourceRoot: string, lessonId: string) {
  return join(lessonSourceRoot, `${lessonId}.grounding-source.json`);
}

