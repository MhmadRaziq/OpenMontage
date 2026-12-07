import type { LiveDocumentType } from "./generation-contract.ts";
import { isSupportedExamDocumentType, supportedExamDocumentType } from "./exam-types.ts";

/** Creates the bare exam create URL while preserving curriculum query params. */
export function examCreateHref(search = ""): string {
  return "/app/create/exam" + searchWithDocumentType(search, undefined);
}

/** Creates the monthly-exam create URL while preserving curriculum query params. */
export function monthlyExamCreateHref(search = ""): string {
  return "/app/create/exam" + searchWithDocumentType(search, supportedExamDocumentType);
}

/**
 * Reads an explicit supported school assessment type from the create-page URL.
 * A bare exam URL stays bare; unsupported subtypes are ignored rather than
 * silently promoted to a different assessment.
 */
export function documentTypeFromSearch(search: string): LiveDocumentType | undefined {
  const value = new URLSearchParams(search).get("documentType");
  return isSupportedExamDocumentType(value) ? value : undefined;
}

/** Keeps all curriculum query parameters while setting or clearing the subtype. */
export function searchWithDocumentType(search: string, documentType?: LiveDocumentType): string {
  const params = new URLSearchParams(search);
  if (isSupportedExamDocumentType(documentType)) params.set("documentType", documentType);
  else params.delete("documentType");
  const query = params.toString();
  return query ? `?${query}` : "";
}

/** Exam create paths, with or without the `/app` prefix. */
export function isExamCreatePath(pathname: string): boolean {
  return /^\/(?:app\/)?create\/exam\/?$/u.test(pathname);
}
