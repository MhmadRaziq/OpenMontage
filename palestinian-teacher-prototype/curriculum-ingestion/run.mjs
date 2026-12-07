import { chromium } from "playwright";
import { existsSync, readFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { spawnSync } from "node:child_process";
import discover from "./discover.playwright.mjs";
import outline from "./outline.playwright.mjs";
import { compile, csv, json, load, officialHost, root, semesters, subjectId, trackId } from "./catalog.mjs";
import { download, extract, inspect, privatePath, reuseParsedExtraction, sleep } from "./pdf.mjs";
import { report, sqlSeed } from "./report.mjs";
import { reconcile, reports } from "../official-recovery/reconcile.mjs";
import { gapEvidence } from "./gap-close.mjs";

const [stage, ...args] = process.argv.slice(2);
const { values: options } = parseArgs({ args, options: {
  "dry-run": { type: "boolean" }, source: { type: "string" }, grade: { type: "string" },
  semester: { type: "string" }, track: { type: "string" }, retry: { type: "boolean" }, final: { type: "boolean" }, "grade-range": { type: "string" },
} });
if (options.source && !["moe", "eschool", "ibnsina", "nerd"].includes(options.source)) throw Error("Unknown source");
if (options.grade && (!/^\d+$/.test(options.grade) || +options.grade < 1 || +options.grade > 12)) throw Error("Use grade 1–12");
if (options.semester && !["1", "2"].includes(options.semester)) throw Error("Use semester 1 or 2");

const evidencePath = root + "/discovery-evidence.json";
const filePath = root + "/.state/files.json";
const runsPath = root + "/.state/runs.json";
const evidence = () => [...load(evidencePath, []), ...load(root + "/official-evidence.json", []),
  ...load("official-recovery/portal-evidence.json", []), ...load("official-recovery/supplemental-evidence.json", []),
  ...gapEvidence()];
const latest = (pages) => [...new Map(pages.map((item) => [item.job.url, item])).values()];
const pages = () => latest(evidence());
const files = load(filePath, {});
const outlinePath = root + "/outline-evidence.json";
const toc = load(outlinePath, {});
const portalEvidence = () => load("official-recovery/portal-evidence.json", []).map((page) => ({
  ...page,
  programs: (page.tabs ?? []).filter(() => page.job.grade && (page.job.grade < 10 || page.trackLabel)).map((tab) => ({
    grade: page.job.grade, track: page.trackLabel ? trackId(page.trackLabel) : null,
    subject: subjectId(tab.subject), semester: tab.semester, label: tab.subject, sourceUrl: tab.href,
  })),
}));
function make(includeOutlines = true) {
  const data = compile(pages(), files, includeOutlines ? toc : {});
  const recovery = reconcile(data, portalEvidence());
  data.matrix = data.matrix.map((row, i) => ({
    ...row, expected: recovery.coverage[i].expected, recovery_status: recovery.coverage[i].status,
    recovery_confidence: recovery.coverage[i].confidence, preferred_canonical_url: recovery.coverage[i].canonical_url,
  }));
  return { ...data, recovery };
}
function updateRecovery() {
  const data = make();
  report(data, pages(), files, runs());
  return reports(data, data.recovery.coverage, files, portalEvidence(), gradeRange);
}

function mcpRuns() {
  const observations = pages();
  return ["moe", "eschool", "ibnsina", "nerd"].flatMap((source) => {
    const sourcePages = observations.filter((page) => page.job.source === source);
    if (!sourcePages.length) return [];
    const timestamps = sourcePages.map((page) => page.seenAt).sort();
    const errors = sourcePages.filter((page) => page.error).map((page) => ({ url: page.job.url, error: page.error }));
    return [{
      id: "observed-" + source + "-" + timestamps[0], source, startedAt: timestamps[0], finishedAt: timestamps.at(-1),
      status: errors.length ? "partial" : "finished", pagesVisited: sourcePages.length,
      booksDiscovered: sourcePages.reduce((n, page) => n + (page.books?.length ?? 0), 0),
      booksDownloaded: source === "moe" ? Object.values(files).filter((file) => file.checksum).length : 0,
      errors,
    }];
  });
}
const runs = () => [...mcpRuns(), ...load(runsPath, [])];
const expectedPath = root + "/master-expected-catalog.json";
const gradeRange = options["grade-range"]?.match(/^(\d+)-(\d+)$/)?.slice(1).map(Number);
if (options["grade-range"] && (!gradeRange || gradeRange[0] < 1 || gradeRange[1] > 12 || gradeRange[0] > gradeRange[1]))
  throw Error("Use an ascending grade range within 1–12");
const matches = (book) => (!options.grade || +options.grade === book.grade) &&
  (!gradeRange || (book.grade >= gradeRange[0] && book.grade <= gradeRange[1])) &&
  (!options.semester || semesters(book.semesterScope).includes(+options.semester)) &&
  (!options.track || book.trackIds.includes(options.track)) &&
  (!options.source || book.sources.some((source) => source.type.endsWith(options.source) || source.type.startsWith(options.source + "_")));

function inventory() {
  const data = compile(pages());
  if (!data.rows.length) throw Error("No discovery evidence available");
  const keys = Object.keys(data.rows[0]);
  json(expectedPath, data.rows);
  csv(root + "/master-expected-catalog.csv", data.rows, keys);
  return data;
}

async function crawl() {
  const seed = JSON.parse(readFileSync(root + "/sources.json", "utf8"));
  const found = new Map(pages().map((item) => [item.job.url, item]));
  const queue = [...seed, ...[...found.values()].flatMap((item) => item.children ?? [])];
  if (options.retry) queue.push(...[...found.values()].filter((item) => item.error).map((item) => item.job));
  const run = { id: "crawl-" + new Date().toISOString(), source: options.source ?? "all", startedAt: new Date().toISOString(), finishedAt: null,
    pagesVisited: 0, booksDiscovered: 0, booksDownloaded: 0, status: "running", errors: [] };
  const prior = load(runsPath, []);
  const checkpoint = () => json(runsPath, [...prior, run]);
  checkpoint();
  const visited = new Set();
  let browser;
  try {
    while (queue.length) {
      const job = queue.shift();
      if (new URL(job.url).hash || visited.has(job.url) || options.source && job.source !== options.source ||
          options.grade && job.grade && job.grade !== +options.grade ||
          options.track && job.track && job.track !== options.track) continue;
      visited.add(job.url);
      const seen = found.get(job.url);
      if (seen && !(options.retry && seen.error)) continue;
      browser ??= await chromium.launch({ headless: false, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE || undefined });
      const page = browser.contexts()[0]?.pages()[0] ?? await browser.newPage();
      const [row] = await discover(page, [job]);
      found.set(job.url, row);
      queue.push(...(row.children ?? []));
      run.pagesVisited++;
      run.booksDiscovered += row.books?.length ?? 0;
      if (row.error) run.errors.push({ url: job.url, error: row.error });
      json(evidencePath, [...found.values()]);
      checkpoint();
    }
    run.status = run.errors.length ? "partial" : "finished";
  } catch (error) {
    run.status = "partial";
    throw error;
  } finally {
    await browser?.close();
    run.finishedAt = new Date().toISOString();
    checkpoint();
  }
  const data = inventory();
  const subset = data.rows.filter((row) => (!options.grade || row.grade === +options.grade) &&
    (!options.semester || semesters(row.semester).includes(+options.semester)) && (!options.track || row.track_id === options.track) &&
    (!options.source || row.source.startsWith(options.source) || row.source.endsWith(options.source)));
  console.log(`Expected inventory contains ${data.rows.length} evidence rows (${subset.length} match the requested filters). PDFs downloaded: 0.`);
}

async function collectOutlines() {
  const queue = make().books.filter(matches).filter((book) => book.bookId && book.tocUrl &&
    (!toc[book.bookId] || options.retry && toc[book.bookId].error));
  if (!queue.length) {
    console.log("No index outlines pending.");
    return;
  }
  const browser = await chromium.launch({ headless: false, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE || undefined });
  const page = await browser.newPage();
  try {
    for (const book of queue) {
      if (new URL(book.tocUrl).hostname !== "ibnsina.ps") continue;
      Object.assign(toc, await outline(page, [{ bookId: book.bookId, toc: book.tocUrl }]));
      json(outlinePath, toc);
    }
  } finally {
    await browser.close();
  }
}

async function downloadAll() {
  if (!existsSync(expectedPath)) throw Error("Run curriculum:discover -- --dry-run before download");
  const queue = make().books.filter(matches).flatMap((book) => {
    const sources = book.sources.filter((source) => source.canonical && officialHost(source.url, source.from));
    return sources.map((source) => ({ book, source }));
  });
  const byUrl = [...new Map(queue.map((job) => [job.source.url, job])).values()];
  const pending = byUrl.filter(({ source }) => !files[source.url] || options.retry && (files[source.url].status === "broken" || files[source.url].error === "pending_local_storage_capacity") ||
    files[source.url].path && !existsSync(privatePath(files[source.url].path)));
  console.log(`${pending.length} official downloads pending, ${byUrl.length} known direct URLs`);
  async function worker() {
    while (pending.length) {
      const { book, source } = pending.shift();
      const result = await download(book, source, files);
      files[source.url] = result;
      json(filePath, files);
      const matrix = make(false).matrix;
      csv(root + "/completeness-matrix.csv", matrix, Object.keys(matrix[0]));
      console.log(result.status, book.title, result.error ?? result.bytes);
      await sleep(400);
    }
  }
  await Promise.all([worker(), worker()]);
}

async function processFiles(parse) {
  const matching = make().books.filter(matches);
  const urls = new Set(matching.flatMap((book) => book.sources.filter((source) => source.canonical).map((source) => source.url)));
  const shared = new Map();
  for (const [url, file] of Object.entries(files)) {
    if (!urls.has(url) || !file.path) continue;
    const previous = shared.get(file.checksum);
    try {
      if (parse && !options.retry && ["parsed", "needs_ocr"].includes(file.textStatus) && file.pagePath && existsSync(privatePath(file.pagePath))) continue;
      const checked = await inspect(privatePath(file.path));
      if (checked.checksum !== file.checksum) throw Error("Checksum mismatch");
      if (parse) {
        files[url] = previous ? reuseParsedExtraction(file, previous) : extract(file);
        shared.set(file.checksum, files[url]);
        json(files[url].metadataPath, files[url]);
      }
      console.log(parse ? files[url].textStatus : "validated", file.originalFilename);
    } catch (error) {
      files[url] = { ...file, status: "manual_review", textStatus: "failed", error: String(error) };
      console.log("manual_review", file.originalFilename, String(error));
    }
    json(filePath, files);
  }
}

switch (stage) {
  case "discover": await crawl(); break;
  case "inventory": {
    const data = inventory();
    console.log(`Expected inventory contains ${data.rows.length} evidence rows. PDFs downloaded: 0.`);
    break;
  }
  case "outline": await collectOutlines(); break;
  case "download": await downloadAll(); break;
  case "validate": await processFiles(false); break;
  case "parse": await processFiles(true); break;
  case "report": updateRecovery(); break;
  case "ingest": {
    const connection = process.env.CURRICULUM_DATABASE_URL;
    if (!connection) throw Error("Set CURRICULUM_DATABASE_URL for the migrated database");
    const input = sqlSeed(make(), pages(), files, runs(), { includeFinalCurriculum: options.final });
    const result = spawnSync("psql", ["-X", "-q", "-v", "ON_ERROR_STOP=1"], {
      input, stdio: ["pipe", "inherit", "inherit"], env: { ...process.env, PGDATABASE: connection },
    });
    if (result.error || result.status !== 0) throw Error("Database import failed");
    break;
  }
  default: throw Error("Use discover | inventory | outline | download | validate | parse | report | ingest");
}
