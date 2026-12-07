import { createHash } from "node:crypto";
import { createReadStream, createWriteStream, existsSync, mkdirSync, renameSync, rmSync, statSync, statfsSync } from "node:fs";
import { basename, dirname, join, relative, resolve, sep } from "node:path";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import { spawnSync } from "node:child_process";
import { id, json, normalize, officialHost, resourceType, rights, scope, write } from "./catalog.mjs";

const privateRoot = resolve("curriculum-storage/palestine");
const maxBytes = 300 * 1024 * 1024;
const reserveBytes = 2 * 1024 * 1024 * 1024;
export const sleep = (ms) => new Promise((resolveDelay) => setTimeout(resolveDelay, ms));
export function privatePath(path) {
  const absolute = resolve(path);
  if (!absolute.startsWith(privateRoot + sep)) throw Error("Path must stay in private curriculum storage");
  return absolute;
}
function poppler(program, args) {
  const result = spawnSync(program, args, { encoding: "utf8", maxBuffer: 40 * 1024 * 1024, env: { ...process.env, LC_ALL: "C" } });
  if (result.error || result.status !== 0) throw Error(result.error?.message ?? result.stderr.trim() ?? program);
  return result.stdout;
}

export async function inspect(path) {
  const meta = statSync(path);
  if (meta.size < 1024) throw Error("File is too short");
  let prefix = Buffer.alloc(0);
  const hash = createHash("sha256");
  for await (const chunk of createReadStream(path)) {
    if (prefix.length < 1024) prefix = Buffer.concat([prefix, chunk]).subarray(0, 1024);
    hash.update(chunk);
  }
  if (!prefix.toString("latin1").startsWith("%PDF-")) throw Error("Missing PDF signature");
  const pageCount = Number(poppler("pdfinfo", [path]).match(/^Pages:\s+(\d+)/m)?.[1]);
  if (!Number.isInteger(pageCount) || pageCount < 1) throw Error("PDF has no readable page count");
  return { checksum: hash.digest("hex"), pageCount, bytes: meta.size };
}

export async function download(book, source, existing, { byteLimit = maxBytes } = {}) {
  if (!Number.isSafeInteger(byteLimit) || byteLimit < 1024 || byteLimit > maxBytes) throw Error("Invalid PDF byte limit");
  let url = source.url;
  const output = { url, verifiedAt: new Date().toISOString(), rights, status: "broken" };
  const temp = join(privateRoot, ".tmp", id("transfer", source.url) + ".part");
  try {
    if (!source.official || !source.canonical || !officialHost(url, source.from))
      throw Error("A directly exposed canonical government PDF is required");
    mkdirSync(dirname(temp), { recursive: true, mode: 0o700 });
    const space = statfsSync(dirname(temp));
    if (space.bavail * space.bsize < reserveBytes + 2 * byteLimit) {
      return { ...output, status: "manual_review", error: "pending_local_storage_capacity", verifiedAt: null };
    }
    let response;
    for (let redirect = 0; redirect <= 3; redirect++) {
      if (!officialHost(url, source.from)) throw Error("Redirect left the official domains");
      for (let retry = 0; retry < 3; retry++) {
        try {
          response = await fetch(url, { redirect: "manual", headers: { "Accept-Encoding": "identity" }, signal: AbortSignal.timeout(90_000) });
          if (![429, 500, 502, 503, 504].includes(response.status) || retry === 2) break;
          const retryAfter = Number(response.headers.get("retry-after") ?? 0);
          await response.body?.cancel();
          await sleep(Math.min(20_000, Math.max(650 * 2 ** retry, retryAfter * 1000)));
        } catch (error) {
          if (retry === 2) throw error;
          await sleep(650 * 2 ** retry);
        }
      }
      if (response.status < 300 || response.status >= 400) break;
      const next = response.headers.get("location");
      await response.body?.cancel();
      if (!next || redirect === 3) throw Error("Invalid redirect chain");
      url = new URL(next, url).href;
    }
    output.httpStatus = response.status;
    output.finalUrl = url;
    output.contentType = response.headers.get("content-type")?.split(";")[0] ?? null;
    if (!response.ok || !response.body || !["application/pdf", "application/octet-stream", "binary/octet-stream"].includes(output.contentType)) {
      await response.body?.cancel();
      throw Error(`Unexpected HTTP status or content type: ${output.httpStatus}, ${output.contentType}`);
    }
    let size = 0;
    await pipeline(Readable.fromWeb(response.body), new Transform({
      transform(chunk, encoding, done) {
        size += chunk.length;
        done(size > byteLimit ? Error("File exceeded the local size limit") : null, chunk);
      },
    }), createWriteStream(temp, { mode: 0o600 }));
    const checked = await inspect(temp);
    const firstCopy = Object.values(existing).find((file) => file.checksum === checked.checksum && existsSync(privatePath(file.path)));
    const editionId = id("ps-edition", book.observedId, checked.checksum);
    const track = book.trackIds.length === 1 ? book.trackIds[0] : "general";
    const storage = join(privateRoot, "unknown", `grade-${String(book.grade).padStart(2, "0")}`,
      track, `semester-${book.semesterScope === "1" || book.semesterScope === "2" ? "0" : ""}${book.semesterScope}`,
      book.subjectId, editionId);
    const path = firstCopy?.path ?? relative(process.cwd(), privatePath(join(storage, "book.pdf")));
    mkdirSync(storage, { recursive: true, mode: 0o700 });
    if (!firstCopy) renameSync(temp, privatePath(path));
    const header = response.headers.get("content-disposition") ?? "";
    const encodedName = header.match(/filename\*=UTF-8''([^;]+)/i)?.[1];
    let originalFilename = header.match(/filename="?([^";]+)"?/i)?.[1] ?? basename(new URL(url).pathname);
    try { originalFilename = decodeURIComponent(encodedName ?? originalFilename); } catch { /* Preserve the original spelling. */ }
    const file = { ...output, ...checked, status: "validated", textStatus: "pending", path, originalFilename,
      metadataPath: relative(process.cwd(), join(storage, "metadata.json")) };
    json(file.metadataPath, file);
    existing[source.url] = file;
    return file;
  } catch (error) {
    return { ...output, error: `broken_download: ${error.cause?.code ?? error.message}` };
  } finally {
    if (existsSync(temp)) rmSync(temp);
  }
}

const arabicNumber = (value) => Number(value.replace(/[٠-٩۰-۹]/g, (digit) => String(digit.charCodeAt(0) & 15)));
const displayText = (text) => text.replace(/[\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069\ufffd]/g, "").trim();
const orderedHeading = /^(?:الوحدة|وحدة|الدرس|درس|الفصل)(?:\s|[:：-])/u;
const standalonePart = /^الفصل (?:الدراسي|الدر[اا]سي)/u;

export function parseOutline(entries, pageCount, extraction = "pdf_outline") {
  const units = [];
  let current;
  for (const entry of entries) {
    const title = displayText(String(entry.title ?? ""));
    const page = Number(entry.page);
    if (!orderedHeading.test(title) || standalonePart.test(normalize(title)) ||
        !Number.isSafeInteger(page) || page < 1 || page > pageCount) continue;
    const base = { title, pageStart: page, pageEnd: null, extraction, review: "auto_extracted" };
    if (/^(?:الوحدة|وحدة)/.test(title)) {
      if (units.some((unit) => unit.title === title && unit.pageStart === page)) continue;
      current = { ...base, order: units.length + 1, lessons: [] };
      units.push(current);
    } else if (current && !current.lessons.some((lesson) => lesson.title === title && lesson.pageStart === page)) {
      current.lessons.push({ ...base, order: current.lessons.length + 1 });
    }
  }
  return units;
}

function printedEntries(pages) {
  return pages.slice(0, 14).filter((page) =>
    /(?:^|\n)\s*(?:المحتويات|الفهرس|فهرس المحتويات|جدول المحتويات)\s*(?:$|\n)/m.test(displayText(page.text))
  ).flatMap((page) => page.text.split("\n").flatMap((line) => {
    const cells = displayText(line).split(/\s{2,}/).map(displayText);
    if (cells.length < 2 || cells.length > 3) return [];
    const numberIndex = cells.findIndex((cell) => /^[٠-٩۰-۹\d]+$/u.test(cell));
    if (numberIndex < 0) return [];
    const pair = cells.filter((_, index) => index !== numberIndex);
    const heading = pair.find((cell) => orderedHeading.test(cell));
    if (!heading || standalonePart.test(normalize(heading))) return [];
    return [{ page: arabicNumber(cells[numberIndex]), title: [heading, ...pair.filter((cell) => cell !== heading)].join(": ") }];
  })).sort((a, b) => a.page - b.page);
}

function folios(page) {
  const lines = displayText(page?.text ?? "").split("\n").map((line) => line.trim()).filter(Boolean);
  return [...new Set([...lines.slice(0, 2), ...lines.slice(-2)]
    .filter((line) => /^[٠-٩۰-۹\d]{1,3}$/u.test(line)).map(arabicNumber))];
}

function pageOffset(units, pages) {
  const votes = new Map();
  let numbered = 0;
  for (const page of pages.slice(5)) {
    const labels = folios(page);
    if (labels.length !== 1) continue;
    numbered++;
    const offset = page.page - labels[0];
    if (offset >= -2 && offset <= 14) votes.set(offset, (votes.get(offset) ?? 0) + 1);
  }
  const rankedFolios = [...votes].sort((a, b) => b[1] - a[1]);
  if (rankedFolios[0]?.[1] >= 10 && rankedFolios[0][1] >= numbered * .7 &&
      rankedFolios[0][1] > (rankedFolios[1]?.[1] ?? 0)) return rankedFolios[0][0];
  const offsets = new Map();
  const entries = units.flatMap((unit) => [unit, ...unit.lessons]);
  for (const entry of entries) {
    const title = normalize(entry.title.split(": ").at(-1));
    if (title.length < 6 || title === normalize(entry.title) || !entry.pageStart) continue;
    const candidates = [];
    for (let offset = -2; offset <= 14; offset++) {
      const page = pages[entry.pageStart - 1 + offset];
      const firstLines = normalize(displayText(page?.text ?? "").split("\n").slice(0, 7).join(" "));
      if (firstLines.includes(title)) candidates.push(offset);
    }
    if (candidates.length === 1) offsets.set(candidates[0], (offsets.get(candidates[0]) ?? 0) + 1);
  }
  const ranking = [...offsets].sort((a, b) => b[1] - a[1]);
  return ranking[0]?.[1] >= 3 && ranking[0][1] > (ranking[1]?.[1] ?? 0) ? ranking[0][0] : null;
}

function checkedSpans(units, pages, offset, file) {
  const sections = units.flatMap((unit) => [unit, ...unit.lessons]);
  for (const entry of sections) {
    const original = entry.pageStart;
    const mapped = offset === null ? null : original + offset;
    if (entry.extraction === "printed_toc") entry.printedPageStart = original;
    const correctFolio = entry.extraction !== "printed_toc" || folios(pages[mapped - 1]).includes(original);
    entry.pageStart = mapped > 0 && mapped <= file.pageCount && correctFolio ? mapped : null;
    entry.pageEnd = null;
  }
  for (const [index, unit] of units.entries()) {
    const nextStart = units[index + 1]?.pageStart;
    if (nextStart != null && unit.pageStart != null && nextStart > unit.pageStart) unit.pageEnd = nextStart - 1;
  }
  for (const [index, entry] of sections.entries()) {
    if (!units.some((unit) => unit.lessons.includes(entry))) continue;
    const next = sections[index + 1];
    if (!entry.pageStart || !next?.pageStart || next.pageStart <= entry.pageStart || next.pageStart - entry.pageStart > 40) continue;
    if (sections.some((item) => item !== entry && item.pageStart === entry.pageStart && units.some((unit) => unit.lessons.includes(item)))) continue;
    entry.pageEnd = next.pageStart - 1;
    const span = pages.slice(entry.pageStart - 1, entry.pageEnd).map((page) => page.text);
    if (!span.some(Boolean)) continue;
    const body = span.join("\n\f\n");
    const checksum = createHash("sha256").update(body).digest("hex");
    const path = join(dirname(file.path), "spans", checksum + ".txt");
    write(path, body);
    entry.source = { path, checksum };
  }
  return units;
}

export function reuseParsedExtraction(downloaded, parsed) {
  const { pagePath, readablePages, needsOcr, textStatus, status, units, semesterScope, editionLabel, resourceType } = parsed;
  return { ...downloaded, pagePath, readablePages, needsOcr, textStatus, status, units, semesterScope, editionLabel, resourceType };
}

export function extract(file) {
  const path = privatePath(file.path);
  const text = poppler("pdftotext", ["-enc", "UTF-8", "-layout", path, "-"]);
  const split = text.split("\f");
  if (!split.at(-1)?.trim()) split.pop();
  if (split.length !== file.pageCount) throw Error("Extracted page count does not match PDF");
  const pages = split.map((value, index) => ({ page: index + 1, text: value.trim() }));
  const pagePath = join(dirname(file.path), "pages.jsonl");
  write(pagePath, pages.map((page) => JSON.stringify(page)).join("\n") + "\n");
  const readable = pages.filter((page) => (page.text.match(/[\p{L}\p{N}]/gu)?.length ?? 0) >= 36).length;
  const needsOcr = readable < Math.max(1, Math.ceil(pages.length * .3));
  const result = { ...file, pagePath, readablePages: readable, needsOcr, textStatus: needsOcr ? "needs_ocr" : "parsed", status: needsOcr ? "manual_review" : "parsed" };
  if (!needsOcr) {
    let bookmarks = [];
    const binary = "curriculum-ingestion/.state/pdf-outline";
    if (existsSync(binary)) {
      const outline = spawnSync(binary, [path], { encoding: "utf8", timeout: 15_000 });
      if (outline.status === 0) try { bookmarks = JSON.parse(outline.stdout); } catch { /* Use text TOC. */ }
    }
    const sections = parseOutline(bookmarks, file.pageCount);
    if (sections.length) result.units = checkedSpans(sections, pages, 0, file);
    else {
      const headings = parseOutline(printedEntries(pages), file.pageCount, "printed_toc");
      result.units = checkedSpans(headings, pages, pageOffset(headings, pages), file);
    }
    const cover = pages.slice(0, 2).flatMap((page) => displayText(page.text).split("\n"))
      .map((line) => line.trim()).filter((line) => line.length >= 5 && line.length <= 55).join("\n");
    const coverKind = resourceType(cover);
    if (coverKind !== "student_textbook") result.resourceType = coverKind;
    const front = pages.slice(0, 5).map((page) => displayText(page.text)).join("\n");
    const edition = front.match(/^\s*(الطبعة\s+[^\s()،؛:]+)\s*$/m)?.[1];
    if (edition) result.editionLabel = edition;
    const cleanFront = normalize(front).replace(/ا{2,}/g, "ا");
    const bothInIntro = /اشتمل الفصل (?:الاول|الول)/.test(cleanFront) && /(?:اشتمل|يشتمل) (?:علي )?(?:اما )?الفصل (?:الثاني|الثاين)|الفصل (?:الثاني|الثاين) فقد اشتمل/.test(cleanFront);
    if (scope(front) === "both" || bothInIntro) result.semesterScope = "both";
  }
  json(result.metadataPath, result);
  return result;
}
