import {lessonReadinessStatuses} from './generation-readiness.ts';
import type {GenerationReadiness} from './generation-readiness.ts';
import type { CurriculumCoordinates, CurriculumSnapshot, TeacherTree } from "./teacher-curriculum.ts";
import type { Artifact, Config, Task } from "../types.ts";
import { GenerationError, type GenerationInput } from "../lib/generation-contract.ts";

export type GroundingReview = "AUTO_EXTRACTED" | "HUMAN_REVIEWED" | "REJECTED" | "NEEDS_REVIEW";
export type PilotLesson = {
  id: string; unitId: string; titleAr: string; status: GroundingReview;
  startPdfPage: number; endPdfPage: number; startPrintedPage: number; endPrintedPage: number;
  confidence: "HIGH" | "MEDIUM"; needsReview: boolean; textReviewFlags?: string[]; aliasesAr?: string[];
};
export type PilotUnit = { id: string; titleAr: string; status: "AUTO_EXTRACTED"; startPdfPage: number; endPdfPage: number; reviewStartPdfPage: number };
export type PilotIndex = { assignmentId: string; bookEditionId: string; visualPilot?: boolean; units: (PilotUnit & { lessonCount: number })[]; lessons: PilotLesson[] };
type TextProvenance = { sourceTextHash: string; lessonSourceHash: string; normalizationVersion: string; reviewVersion: string | null; reconstructionVersion?: string; fontMapVersion?: string; reviewRevision?: string | null };
export type TextbookSource = Partial<TextProvenance> & {
  lessonId: string; unitId: string; startPage: number; endPage: number; pages: number[];
  fileSha256: string; printedStartPage: number; printedEndPage: number; visualDependency?: boolean;
};
export type GroundedSnapshot = CurriculumSnapshot & Partial<TextProvenance> & {
  fileSha256: string; unitId: string; lessonId: string; startPage: number; endPage: number; lessonIds?: string[]; pdfPages?: number[]; sources: TextbookSource[];
};
export type TextbookGenerationRequest = { task: Task; selection: CurriculumCoordinates; config: Config; documentType?: GenerationInput["documentType"] };

export function withPilotIndex(tree: TeacherTree, index: PilotIndex): TeacherTree {
  const book = tree.books[index.bookEditionId];
  if (!book || tree.assignments[index.assignmentId]?.bookEditionId !== book.id) return tree;
  return { ...tree, books: { ...tree.books, [book.id]: { ...book, units: index.units.map((unit) => ({
    id: unit.id, title: unit.titleAr, review: unit.status,
    completeSourceCoverage: index.lessons.filter((lesson) => lesson.unitId === unit.id).length === unit.lessonCount,
    lessons: index.lessons.filter((lesson) => lesson.unitId === unit.id).map((lesson) => ({
      id: lesson.id, title: lesson.titleAr, aliasesAr: lesson.aliasesAr,
      review: lesson.status === "HUMAN_REVIEWED" ? "HUMAN_REVIEWED" : "AUTO_EXTRACTED",
      pageStart: lesson.startPrintedPage, pageEnd: lesson.endPrintedPage, hasSource: true,
    })),
  })) } } };
}

export async function generateFromTextbook(request: TextbookGenerationRequest, school: string, send: typeof fetch,
  generationRequestId: string = crypto.randomUUID()): Promise<Artifact> {
  let response: Response;
  try {
    response = await send("/api/grounding/generate", {
      method: "POST", headers: { "Content-Type": "application/json", "X-Generation-Request-Id": generationRequestId },
      body: JSON.stringify(request),
      signal: AbortSignal.timeout(720_000),
    });
  } catch {
    throw new GenerationError("network_error");
  }
  const result = await response.json().catch(() => null);
  if (!response.ok) throw new GenerationError(result?.error ?? "backend_unavailable");
  if (!result?.curriculumSnapshot?.fileSha256 || result.type !== request.task) throw new GenerationError("invalid_output");
  return { ...result, schoolName: school };
}

export async function listVisualArtifacts(send: typeof fetch, signal: AbortSignal): Promise<Artifact[]> {
  const response = await send("/api/grounding/artifacts", { signal });
  if (!response.ok) throw new GenerationError("backend_unavailable");
  return response.json();
}

export async function saveVisualArtifact(artifact: Artifact, send: typeof fetch) {
  const response = await send("/api/grounding/artifacts/" + encodeURIComponent(artifact.id), {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(artifact),
  });
  if (!response.ok) throw new GenerationError("backend_unavailable");
}

/** Metadata-only preflight; never invokes a generation provider. */
export async function readGenerationReadiness(request:TextbookGenerationRequest,send:typeof fetch,signal?:AbortSignal):Promise<GenerationReadiness>{
 const response=await send('/api/grounding/readiness',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(request),signal});
 const result=await response.json().catch(()=>null);
 if(!response.ok)throw new GenerationError(result?.error??'backend_unavailable');
 if(!result||typeof result.ready!=='boolean'||!Array.isArray(result.lessons)||result.lessons.length!==request.config.lessonIds.length||
   !request.config.lessonIds.every(id=>result.lessons.filter((l:{lessonId:string})=>l.lessonId===id).length===1)||
   !result.lessons.every((l:{status:unknown;lessonTitle:unknown;unitTitle:unknown;pages:unknown})=>lessonReadinessStatuses.includes(l.status as never)&&typeof l.lessonTitle==='string'&&typeof l.unitTitle==='string'&&Array.isArray(l.pages)&&l.pages.every(p=>Number.isInteger(p)&&p>0))||
   (result.canPrepare!==undefined&&typeof result.canPrepare!=='boolean')||
   (result.canPrepare===true&&!result.lessons.every((l:{status:string})=>['READY','MISSING_GROUNDING_PACK'].includes(l.status)))||
   result.ready!==result.lessons.every((l:{status:string})=>l.status==='READY'))throw new GenerationError('invalid_output');
 return result;
}
