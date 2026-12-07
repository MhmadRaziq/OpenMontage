import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { createReadStream, constants } from "node:fs";
import { copyFile, lstat, mkdir, readFile, readdir, readlink, rename, rm, stat, symlink, writeFile } from "node:fs/promises";
import { basename, dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { selectWorkingCopy, describeWorkingCopy, workingCopyChange, sourceRanks } from "./curriculum-storage-policy.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const original = join(root, "curriculum-storage");
const stage = join(root, "curriculum-data-v2");
const canonical = join(root, "curriculum-data");
const manifestPath = "MANIFEST.json";
const semesters = { semester_1: "semester-1", semester_2: "semester-2", annual: "annual", full_year: "annual", unknown: "semester-unknown" };
const branchAliases = { "automotive-electrical": "automotive-electricity", "vehicle-body-paint": "vehicle-body-repair-paint" };
const gradeKey = (grade) => String(grade).padStart(2, "0");
const slug = (value) => {
  if (typeof value !== "string" || !value || /[\\/\x00-\x1f]/.test(value) || value === "." || value === "..") throw Error(`Invalid storage key: ${value}`);
  return value;
};
const shaFile = async (filename) => {
  const hash = createHash("sha256");
  for await (const data of createReadStream(filename)) hash.update(data);
  return hash.digest("hex");
};
const exists = async (filename) => !!await lstat(filename).catch((error) => {
  if (error.code !== "ENOENT") throw error;
});
const readJson = async (filename, whenMissing) => {
  try { return JSON.parse(await readFile(filename, "utf8")); }
  catch (error) { if (error.code === "ENOENT" && whenMissing !== undefined) return whenMissing; throw error; }
};

async function writeJson(filename, value) {
  await mkdir(dirname(filename), { recursive: true });
  const contents = JSON.stringify(value, null, 2) + "\n";
  if (await exists(filename) && await readFile(filename, "utf8") === contents) return;
  const temp = `${filename}.migration-${process.pid}`;
  try { await writeFile(temp, contents, { mode: 0o600, flag: "wx" }); await rename(temp, filename); }
  finally { await rm(temp, { force: true }); }
}

async function writeReference(filename, target) {
  await mkdir(dirname(filename), { recursive: true });
  const link = relative(dirname(filename), target);
  if (await exists(filename)) {
    if (!(await lstat(filename)).isSymbolicLink()) throw Error(`Refusing to replace non-link ${filename}`);
    if (await readlink(filename) === link) return;
  }
  const temp = `${filename}.migration-${process.pid}`;
  try { await symlink(link, temp); await rename(temp, filename); }
  finally { await rm(temp, { force: true }); }
}

async function keepFile(source, target, expectedHash) {
  await mkdir(dirname(target), { recursive: true });
  if (!await exists(target)) {
    const temp = `${target}.migration-${process.pid}`;
    try {
      await copyFile(source, temp, constants.COPYFILE_EXCL | constants.COPYFILE_FICLONE);
      if (expectedHash && await shaFile(temp) !== expectedHash) throw Error(`Copy checksum mismatch: ${source}`);
      await rename(temp, target);
    } finally { await rm(temp, { force: true }); }
  }
}

async function* walk(folder, links = false) {
  for (const item of (await readdir(folder, { withFileTypes: true })).sort((a, b) => a.name.localeCompare(b.name))) {
    const path = join(folder, item.name);
    if (item.isDirectory()) yield* walk(path, links);
    else if (links ? item.isSymbolicLink() : item.isFile() && item.name.endsWith(".pdf")) yield path;
  }
}

// The input exports are RFC 4180 CSV, including quoted commas/newlines and an optional BOM.
async function csv(path) {
  const input = (await readFile(join(root, path), "utf8")).replace(/^\uFEFF/, "");
  const rows = [];
  let row = [], field = "", quoted = false;
  for (let i = 0; i < input.length; i++) {
    const char = input[i];
    if (char === '"' && quoted && input[i + 1] === '"') { field += '"'; i++; }
    else if (char === '"') quoted = !quoted;
    else if (!quoted && (char === "," || char === "\n")) {
      row.push(field); field = "";
      if (char === "\n") { rows.push(row); row = []; }
    } else if (quoted || char !== "\r") field += char;
  }
  if (quoted) throw Error(`Unclosed CSV field in ${path}`);
  if (row.length || field) rows.push([...row, field]);
  const keys = rows.shift();
  return rows.map((values) => {
    if (values.length !== keys.length) throw Error(`Invalid CSV row in ${path}`);
    return Object.fromEntries(keys.map((key, index) => [key, values[index]]));
  });
}

const group = (items, key) => {
  const index = new Map();
  for (const item of items) {
    const id = key(item);
    const bucket = index.get(id) ?? [];
    bucket.push(item);
    index.set(id, bucket);
  }
  return index;
};

const mirrorFiles = {
  "sharia-wepal-existing": "wepal-arabic11-s2.pdf",
};
const regionalScopes = {
  "gaza-agriculture-plant": [12, "agricultural", "plant-production"],
  "gaza-agriculture-animal": [12, "agricultural", "animal-production"],
  "gaza-01": [12, "industrial", "graphic-design"],
  "gaza-02": [12, "industrial", "renewable-energy"],
  "gaza-03": [12, "industrial", "industrial-electronics"],
  "gaza-04": [12, "industrial", "woodworking"],
  "gaza-05": [12, "industrial", "mobile-applications"],
  "gaza-06": [12, "industrial", "web-design"],
  "gaza-07": [12, "industrial", "computer-maintenance"],
  "gaza-08": [12, "industrial", "automotive-mechanics"],
  "gaza-09": [12, "industrial", "electrical-installations"],
  "gaza-10": [12, "industrial", "automotive-electrical"],
  "gaza-11": [12, "home-economics", "vocational-drawing"],
  "gaza-12": [12, "home-economics", "clothing-design"],
  "gaza-13": [12, "home-economics", "beauty"],
};
const shariaId = "official-ac75066b3d5d76c9b0";

// Supplements are indexed by evidence keys. They are not new assignments or editions.
const extraTitles = {
  51: "mechanics-family-drawing", 60: "woodworking-family-drawing", 63: "building-drawing",
  66: "electronics-family-drawing", 70: "vocational-drawing", 72: "chemistry",
};
const manualScopes = [
  ["industrial", "automotive-mechanics", "ميكانيكا السيارات"],
  ["industrial", "web-design", "تصميم صفحات الويب"],
  ["hospitality", "hotel-management-reception", "التدبير الفندقي والاستقبال", "examps-8"],
  ["hospitality", "food-production-services", "إنتاج الطعام وخدماته", "examps-10"],
  ["hospitality", "hotel-accounting", "المحاسبة الفندقية"],
  ["hospitality", "tourism", "السياحة", "examps-9"],
];

async function migrate() {
  await mkdir(stage, { recursive: true, mode: 0o700 });
  for (const part of ["grades", "catalog", "evidence", "recovery", "archive", "reports"]) await mkdir(join(stage, part), { recursive: true });
  for (const part of ["drive", "wepal", "telegram", "other-mirrors"]) await mkdir(join(stage, "recovery", part), { recursive: true });
  const [audit, overlay, master, state, published, regionalRows, mirrorRows, procurement, crosswalk, social, knownAwards, fileChecks, archiveDocs, sharia] = await Promise.all([
    readJson(join(root, "curriculum-final/ALL-KNOWN-CURRICULUM-TREE.json")),
    readJson(join(root, "expanded-recovery/APPLICABILITY-OVERLAY.json")),
    readJson(join(root, "curriculum-ingestion/curriculum-master.json")),
    readJson(join(root, "curriculum-ingestion/.state/files.json")),
    readJson(join(root, "curriculum-final/TEACHER-LIBRARY-TREE.json")),
    csv("expanded-recovery/REGIONAL-OFFICIAL-FILE-CANDIDATES.csv"),
    csv("evidence-escalation/MIRROR-FORENSIC-MATCHES.csv"),
    csv("evidence-escalation/PROCUREMENT-DELIVERY-EVIDENCE.csv"),
    csv("expanded-recovery/PROCUREMENT-CATALOG-CROSSWALK.csv"),
    csv("expanded-recovery/SOCIAL-VOCATIONAL-CROSSWALK.csv"),
    csv("expanded-recovery/GRADE-12-RECENT-AWARDS.csv"),
    readJson(join(root, "evidence-escalation/PRIVATE-FILE-FINGERPRINTS.json")),
    csv("expanded-recovery/GOVERNMENT-PROCUREMENT-DOCUMENTS.csv"),
    readJson(join(root, "expanded-recovery/SHARIA-CONTENT-FINGERPRINT.json")),
  ]);
  const records = { ...master.books, ...Object.fromEntries(audit.candidateBookEditions.map((edition) => [edition.id, edition])) };
  const officialFilesByPath = group(Object.values(state).filter((file) => file.path), (r) => r.path);
  const officialPathByHash = new Map();
  const byUrl = new Map();
  const byEdition = new Map();
  const documents = new Map(archiveDocs.map((row) => [`${row.document_id}.pdf`, row]));
  const files = new Map();
  const mirrorsById = new Map();
  const regionalByScope = new Map();
  const regionalByHash = new Map(regionalRows.map((row) => [row.sha256, row]));
  const mirrorByFilename = new Map(mirrorRows.map((row) => [mirrorFiles[row.file_id] ?? `${row.file_id}.pdf`, row]));
  const pdfCount = (filename) => {
    const result = execFileSync("pdfinfo", [filename], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
    const count = Number(result.match(/^Pages:\s+(\d+)/m)?.[1]);
    if (!(count > 0)) throw Error(`Unreadable PDF: ${filename}`);
    return count;
  };
  let scanned = 0;
  for await (const source of walk(original)) {
    scanned++;
    const legacyPath = relative(root, source);
    const filename = basename(source);
    const mirrors = mirrorByFilename.get(filename);
    const official = officialFilesByPath.get(legacyPath) ?? [];
    const sidecar = filename === "book.pdf" ? await readJson(join(dirname(source), "metadata.json"), null) : null;
    const sha256 = await shaFile(source);
    const pageCount = files.get(sha256)?.pageCount ?? pdfCount(source);
    const regional = regionalByHash.get(sha256);
    const procurementDocument = source.includes(`${sep}procurement${sep}`);
    const kind = sidecar || official.length ? "official" : mirrors ? "recovered" : regional ? "regional" : procurementDocument ? "procurement" : "unclassified";
    const procurementMeta = documents.get(filename);
    const expected = [...official, ...(sidecar ? [sidecar] : []), ...(mirrors ? [mirrors] : []),
      ...(regional ? [regional] : []), ...(procurementMeta ? [procurementMeta] : [])];
    for (const row of expected) {
      const declared = row.checksum ?? row.sha256;
      if (declared && declared !== sha256) throw Error(`Invalid source checksum: ${legacyPath}`);
      if ((row.pageCount ?? row.pages) && Number(row.pageCount ?? row.pages) !== pageCount) throw Error(`Invalid source page count: ${legacyPath}`);
    }
    const path = `catalog/files/sha256/${sha256.slice(0, 2)}/${sha256}.pdf`;
    await keepFile(source, join(stage, path), sha256);
    const editionId = kind === "official" ? basename(dirname(source)) : null;
    const origins = [...new Set([sidecar?.url ?? sidecar?.sourceUrl, ...official.map((row) => row.url), mirrors?.source_url, regional?.official_url, procurementMeta?.url].filter(Boolean))];
    const asset = { sha256, pageCount, path, kind, legacyPath, editionId, originalFilename: mirrors?.title ?? sidecar?.originalFilename ?? official[0]?.originalFilename ?? filename, sourceUrls: origins };
    if (!files.has(sha256)) files.set(sha256, { sha256, pageCount, path, sizeBytes: (await stat(source)).size, origins: [] });
    files.get(sha256).origins.push(asset);
    if (kind === "official") {
      for (const row of official) byUrl.set(row.url, asset);
      if (sidecar?.url && !byUrl.has(sidecar.url)) byUrl.set(sidecar.url, asset);
      officialPathByHash.set(sha256, asset);
      byEdition.set(editionId, asset);
    }
    if (kind === "recovered") {
      mirrorsById.set(mirrors.file_id, asset);
      const hostname = new URL(mirrors.source_url).hostname;
      const channel = hostname.endsWith("google.com") ? "drive" : hostname.includes("wepal") ? "wepal" : hostname === "t.me" ? "telegram" : "other-mirrors";
      const base = join(stage, "recovery", channel, slug(mirrors.file_id));
      await writeReference(join(base, "original.pdf"), join(stage, path));
      await writeJson(join(base, "metadata.json"), { ...asset, evidence: mirrors });
    }
    if (kind === "regional" && regionalScopes[basename(filename, ".pdf")]) {
      const key = regionalScopes[basename(filename, ".pdf")].join("/");
      regionalByScope.set(key, { ...asset, evidence: regional });
    }
    if (procurementDocument) {
      await writeReference(join(stage, "evidence", "procurement", filename), join(stage, path));
      await writeJson(join(stage, "evidence", "procurement", `${basename(filename, ".pdf")}.json`), { ...asset, evidence: procurementMeta });
    }
  }

  const outlineByEdition = audit.editionOutlines;
  const archive = [];
  const pathsPerEdition = new Map();
  for (const [id, asset] of byEdition) {
    const meta = records[id] ?? { id };
    const sourceDir = dirname(join(root, asset.legacyPath));
    const grade = meta.grade ?? Number(asset.legacyPath.match(/grade-(\d{2})/)?.[1]);
    const academicYear = slug(meta.academicYearId ?? "unknown");
    const cache = join(stage, "catalog", "editions", slug(id), "extracted");
    const pages = join(sourceDir, "pages.jsonl");
    if (await exists(pages)) await keepFile(pages, join(cache, "pages.jsonl"));
    const units = outlineByEdition[id] ?? meta.file?.units ?? [];
    await writeJson(join(cache, "toc.json"), units.map(({ title, pageStart, order }) => ({ title, pageStart, order })));
    await writeJson(join(cache, "units.json"), units);
    await writeJson(join(cache, "lessons.json"), units.flatMap((unit) => unit.lessons ?? []));
    await writeJson(join(cache, "spans.json"), []); // Existing outlines do not establish approved source spans.
    pathsPerEdition.set(id, cache);
    const current = overlay.assignments.some((a) => a.book_edition_id === id && a.is_teacher_selectable);
    if (current) continue;
    const dir = join(stage, "archive", academicYear, gradeKey(grade), slug(id));
    await writeReference(join(dir, "textbook.pdf"), join(stage, asset.path));
    await writeJson(join(dir, "metadata.json"), { ...asset, academicYear: meta.academicYearId ?? null });
    archive.push({ bookEditionId: id, path: relative(stage, dir) });
  }

  const procurementById = new Map(procurement.map((row) => [row.tender_item, row]));
  const procurementByAssignment = group(crosswalk.filter((row) => row.assignment_id), (row) => row.assignment_id);
  const mirrorsByItem = group(mirrorRows.filter((row) => row.tender_item), (row) => row.tender_item);
  const normalizedScopes = new Map(audit.specializationScopes.map((s) => [s.id, s]));
  const options = overlay.assignments.map((a) => ({ ...a, assignmentId: a.id }));
  const expectedFor = new Map([
    [shariaId, 120], ["official-be8f2fa8e5db3da4fe", 144], ["official-70b014a3bdebfbd5d9", 176], ["official-691a5e57673e805a81", 200],
  ]);
  const supplements = [];
  for (const row of knownAwards) {
    const number = Number(row.tender_item.split(":").at(-1));
    const keyed = audit.specializations.find((s) => s.label_ar === row.specialization)?.id?.replace(/^specialization-/, "");
    const specialization = keyed ?? null;
    const subject = specialization ?? extraTitles[number];
    if (!subject) throw Error(`No documented scope for ${row.tender_item}`);
    const match = options.find((a) => a.grade === 12 && a.branch === row.branch &&
      normalizedScopes.get(a.specialization_scope_id)?.canonical_id === `specialization-${specialization}`);
    if (match && specialization) {
      match.procurementItems = [...(match.procurementItems ?? []), row.tender_item];
      continue;
    }
    supplements.push({ assignmentId: null, evidenceScopeId: row.tender_item, grade: 12, branch: row.branch,
      specialization, subject_id: subject, title: row.title, semester_scope: number === 64 ? "annual" : row.semester_scope,
      semesterScopeBasis: number === 64 ? "Temporary annual filing. Award does not establish 2026/27 term." : null,
      current_applicability: "CURRENT_UNCONFIRMED", procurementItems: [row.tender_item], expectedPageCount: Number(row.tender_pages),
      notes: "Recovery scope from the 2025/26 award. National 2026/27 assignment remains unconfirmed." });
  }
  for (const [branch, specialization, title, mirrorId] of manualScopes) {
    supplements.push({ assignmentId: null, evidenceScopeId: `grade-12/${branch}/${specialization}`, grade: 12, branch, specialization,
      subject_id: specialization, title, semester_scope: "unknown", current_applicability: "CURRENT_UNCONFIRMED",
      extraMirrorIds: mirrorId ? [mirrorId] : [], notes: "Documented recovery scope; full current edition unverified." });
  }

  function scope(a) {
    const specId = normalizedScopes.get(a.specialization_scope_id)?.canonical_id ??
      (a.assignmentId ? null : audit.specializations.find((s) => s.id === `specialization-${a.specialization}`)?.id);
    const originalSpec = specId?.replace(/^specialization-/, "") ?? (!a.assignmentId ? a.specialization : null);
    const specialization = branchAliases[originalSpec] ?? originalSpec;
    const branch = a.branch ?? (a.grade <= 9 ? "general" : "_unscoped");
    const subject = a.id === shariaId ? "arabic-reading-grammar" : specialization ?? slug(a.subject_id);
    const semester = semesters[a.semester_scope] ?? semesters.unknown;
    const prefix = ["grades", gradeKey(a.grade), slug(branch)];
    const parts = a.grade >= 11 ? [...prefix, slug(specialization ?? "_common"), semester, slug(subject)]
      : [...prefix, semester, "subjects", slug(subject)];
    return { parts, branch, specialization, subject, originalSpec, specId };
  }

  const allRows = [...options, ...supplements];
  const collision = group(allRows, (a) => scope(a).parts.join("/"));
  const locations = [];
  for (const a of allRows) {
    const { parts, branch, specialization, subject, originalSpec, specId } = scope(a);
    const siblings = collision.get(parts.join("/"));
    if (siblings.length > 1) parts.push(slug(a.assignmentId ?? a.evidenceScopeId.replaceAll("/", "-")));
    const directory = join(stage, ...parts);
    const metadataPath = `${parts.join("/")}/metadata.json`;
    const term = a.semester_scope;
    const byScopeAward = knownAwards.filter((row) => a.grade === 12 && row.branch === branch && row.specialization &&
      row.specialization === audit.specializations.find((s) => s.id === specId)?.label_ar);
    const items = [...new Set([...(a.procurementItems ?? []), ...(procurementByAssignment.get(a.id) ?? []).map((r) => r.tender_item), ...byScopeAward.map((r) => r.tender_item)])];
    const evidence = items.map((id) => procurementById.get(id)).filter(Boolean);
    const archival = byEdition.get(a.book_edition_id) ??
      (a.book_edition_id ? byUrl.get(a.official_pdf_url) ?? officialPathByHash.get(records[a.book_edition_id]?.checksum) : null);
    const expectedPageCount = expectedFor.get(a.id) ?? a.expectedPageCount ??
      (!a.is_teacher_selectable && byScopeAward.length === 1 ? Number(byScopeAward[0].tender_pages) : null);
    const mismatch = !!(archival && expectedPageCount && archival.pageCount !== expectedPageCount);
    const itemMirrors = items.flatMap((id) => mirrorsByItem.get(id) ?? []);
    const mirrors = [...new Map([...itemMirrors, ...mirrorRows.filter((r) => a.extraMirrorIds?.includes(r.file_id))].map((r) => [r.file_id, r])).values()];
    const regional = a.grade === 12 ? regionalByScope.get([a.grade, branch, originalSpec ?? subject].join("/")) : null;
    const candidate = archival ? [{
      ...archival, sourceUrl: archival.sourceUrls.includes(a.official_pdf_url) ? a.official_pdf_url : archival.sourceUrls[0], officialSourceVerified: true,
      status: a.is_teacher_selectable || (a.file_verified && a.assignment_verified && a.current_applicability === "CURRENT_CONFIRMED") ? "OFFICIAL_CURRENT" :
        a.grade === 12 && a.current_applicability === "CURRENT_PROBABLE" ? "OFFICIAL_RECENT" : "OFFICIAL_HISTORICAL",
      eligible: !mismatch && !!(a.is_teacher_selectable ||
        (a.file_verified && a.assignment_verified && ["CURRENT_CONFIRMED", "CURRENT_PROBABLE"].includes(a.current_applicability))),
    }] : [];
    for (const row of mirrors) {
      const asset = mirrorsById.get(row.file_id);
      if (!asset) throw Error(`Missing mirror ${row.file_id}`);
      const scopedSharia = a.id === shariaId && row.file_id === "sharia-wepal-existing";
      if (row.file_id === "sharia-wepal-existing" && !scopedSharia) continue;
      const strongMirror = ["2025-109:50", "2025-109:55", "2025-109:64"].includes(row.tender_item) &&
        row.classification === "LIKELY_SAME_EDITION" && row.full_length_candidate === "True" && asset.pageCount === expectedPageCount;
      candidate.push({ ...asset, sourceUrl: row.source_url, status: scopedSharia ? "CONTENT_MATCHED_TO_OFFICIAL" :
        row.full_length_candidate === "True" ? "RECOVERED_MIRROR" : "PARTIAL_RESOURCE",
        officialSourceVerified: false, contentMatchedToOfficial: scopedSharia,
        contentMatchConfidence: scopedSharia ? "HIGH" : strongMirror ? "PROBABLE_SAME_EDITION" : null,
        eligible: scopedSharia || strongMirror });
    }
    const selected = selectWorkingCopy(candidate);
    const prior = await readJson(join(stage, metadataPath), null);
    const flags = describeWorkingCopy(selected, a, expectedPageCount);
    const workingPdf = join(directory, "current", "textbook.pdf");
    if (selected) await writeReference(workingPdf, join(stage, selected.path));
    else if (await exists(workingPdf)) {
      if (!(await lstat(workingPdf)).isSymbolicLink()) throw Error(`Unmanaged working file: ${workingPdf}`);
      await rm(workingPdf);
    }
    if (archival) {
      await writeReference(join(directory, "official", "textbook.pdf"), join(stage, archival.path));
      const extracted = pathsPerEdition.get(archival.editionId);
      if (extracted) await writeReference(join(directory, selected?.sha256 === archival.sha256 ? "extracted" : join("official", "extracted")), extracted);
    }
    if (flags.temporaryWorkingCopy) {
      const extracted = join(stage, "catalog", "recovered-editions", selected.sha256, "extracted");
      const pages = join(extracted, "pages.jsonl");
      await mkdir(extracted, { recursive: true });
      if (!await exists(pages)) {
        const raw = execFileSync("pdftotext", ["-layout", join(stage, selected.path), "-"], {
          encoding: "utf8", maxBuffer: 32 * 1024 * 1024, stdio: ["ignore", "pipe", "ignore"],
        });
        const split = raw.split("\f");
        if (split.at(-1) === "") split.pop();
        if (split.length !== selected.pageCount) throw Error(`Invalid recovered extraction: ${selected.path}`);
        await writeFile(pages, split.map((value, index) =>
          JSON.stringify({ page: index + 1, text: value.trim() })).join("\n") + "\n", { mode: 0o600 });
      }
      for (const name of ["toc", "units", "lessons", "spans"]) await writeJson(join(extracted, `${name}.json`), []);
      await writeReference(join(directory, "extracted"), extracted);
    }
    if (regional) await writeReference(join(directory, "regional-guidance", "gaza-guidance.pdf"), join(stage, regional.path));
    for (const file of candidate.filter((c) => c.kind === "recovered")) {
      const match = mirrorByFilename.get(basename(file.legacyPath));
      await writeReference(join(directory, "recovered", `${slug(match.file_id)}.pdf`), join(stage, file.path));
    }
    const alternatives = a.official_pdf_url ? (master.books[a.book_edition_id]?.sources ?? [])
      .map((row) => byUrl.get(row.url)).filter((asset) => asset && asset.sha256 !== archival?.sha256) : [];
    for (const file of new Map(alternatives.map((r) => [r.sha256, r])).values())
      await writeReference(join(directory, "alternatives", `${file.sha256}.pdf`), join(stage, file.path));
    if (a.evidence?.length) await writeJson(join(directory, "evidence", "official.json"), a.evidence);
    if (evidence.length) await writeJson(join(directory, "evidence", "procurement.json"), evidence);
    if (mirrors.length) await writeJson(join(directory, "evidence", "mirrors.json"), mirrors);
    const posts = social.filter((r) => originalSpec && r.specialization === audit.specializations.find((s) => s.id === specId)?.label_ar && (!r.grade || Number(r.grade) === a.grade));
    if (posts.length) await writeJson(join(directory, "evidence", "social.json"), posts);
    const comparisons = fileChecks.comparisons.filter((r) => mirrors.some((mirror) => mirror.file_id === r.candidate));
    if (a.id === shariaId) comparisons.push(sharia);
    if (comparisons.length) await writeJson(join(directory, "audit", "comparison.json"), comparisons);
    await writeJson(join(directory, "audit", "sha256.json"), candidate.map(({ sha256, path, sourceUrls }) => ({ sha256, path, sourceUrls })));
    await writeJson(join(directory, "audit", "page-count.json"), { expected: expectedPageCount, current: selected?.pageCount ?? null, official: archival?.pageCount ?? null, editionMismatch: mismatch });
    if (mirrors.length) {
      const ids = new Set(mirrors.map((r) => r.file_id));
      const matching = fileChecks.files.filter((file) => ids.has(file.id));
      const fingerprints = { files: matching, table: "evidence/PRIVATE-FILE-PAGE-FINGERPRINTS.csv" };
      if (matching.length) {
        await writeJson(join(directory, "audit", "text-fingerprint.json"), fingerprints);
        await writeJson(join(directory, "audit", "image-fingerprint.json"), fingerprints);
      }
    }
    const history = await readJson(join(directory, "audit", "working-copy-history.json"), []);
    const change = workingCopyChange(prior, flags, selected?.path ?? null);
    if (change && JSON.stringify(history.at(-1)) !== JSON.stringify(change)) history.push(change);
    if (history.length) await writeJson(join(directory, "audit", "working-copy-history.json"), history);
    const fullBookAvailable = !mismatch && !!archival && a.resource_type !== "reference_table" ||
      candidate.some((copy) => copy.kind === "recovered" && (copy.eligible || (copy.status === "RECOVERED_MIRROR" && !expectedPageCount)));
    const metadata = { academicYear: overlay.academicYear, grade: a.grade, branch, branchId: a.branch_id ??
        audit.branches.find((row) => row.grade === a.grade && row.branch_key === branch)?.id ?? null,
      specialization, specializationId: specId ?? null, specializationScopeId: a.specialization_scope_id ?? null,
      semesterScope: term, semesterScopeBasis: a.semesterScopeBasis ?? null, subject, subjectId: a.assignmentId ? a.subject_id : null,
      title: a.title, assignmentId: a.assignmentId, evidenceScopeId: a.evidenceScopeId ?? null,
      bookEditionId: a.book_edition_id ?? null, currentApplicability: a.current_applicability,
      ...flags, officialEndpointStatus: a.id === shariaId ? "BROKEN" : null,
      brokenOfficialUrls: a.id === shariaId ? [sharia.official_original_url, "https://elearnps.blob.core.windows.net/public/Books/c11/11re/ar11-re1p2.pdf"] : [],
      editionMismatch: mismatch, actualPageCount: selected?.pageCount ?? archival?.pageCount ?? null,
      fullBookAvailable, physicalFile: selected?.path ?? null, workingCopyPath: selected ? `${parts.join("/")}/current/textbook.pdf` : null,
      archivedOfficialFile: archival?.path ?? null, regionalGuidanceFile: regional?.path ?? null,
      extractionStatus: selected && selected.sha256 === archival?.sha256 ? "AUTO_EXTRACTED" : "NEEDS_REVIEW",
      notes: a.notes ?? "", metadataPath };
    await writeJson(join(stage, metadataPath), metadata);
    locations.push(metadata);
  }

  const copyEvidence = [
    ["evidence-escalation/PRIVATE-FILE-PAGE-FINGERPRINTS.csv", "PRIVATE-FILE-PAGE-FINGERPRINTS.csv"],
    ["expanded-recovery/SHARIA-PAGE-FINGERPRINTS.csv", "SHARIA-PAGE-FINGERPRINTS.csv"],
    ["evidence-escalation/FILE-ENDPOINT-CHECKS.jsonl", "FILE-ENDPOINT-CHECKS.jsonl"],
  ];
  for (const [source, destination] of copyEvidence) await keepFile(join(root, source), join(stage, "evidence", destination));
  for (let grade = 1; grade <= 12; grade++) {
    const branches = grade <= 9 ? ["general"] : grade === 10 ? ["academic", "vocational"] : audit.branches.filter((r) => r.grade === grade && r.branch_key).map((r) => r.branch_key);
    for (const branch of branches) await mkdir(join(stage, "grades", gradeKey(grade), slug(branch), ...(grade >= 11 ? ["_common"] : [])), { recursive: true });
  }
  const bookOutput = Object.fromEntries(Object.entries(records).map(([id, book]) => {
    const { file, ...edition } = book;
    const match = byEdition.get(id) ?? (file?.checksum ? officialPathByHash.get(file.checksum) : null);
    return [id, { ...edition, file: match ? { sha256: match.sha256, path: match.path, pageCount: match.pageCount } : null,
      extracted: match && pathsPerEdition.has(match.editionId) ? relative(stage, pathsPerEdition.get(match.editionId)) : null }];
  }));
  for (const [key, value] of Object.entries({ books: bookOutput, assignments: locations.filter((r) => r.assignmentId),
    "recovery-scopes": locations.filter((r) => !r.assignmentId), subjects: audit.subjects, specializations: audit.specializations,
    branches: audit.branches, files: Object.fromEntries(files), "archive-index": archive }))
    await writeJson(join(stage, "catalog", `${key}.json`), value);

  const countKind = (kind) => [...files.values()].filter((file) => file.origins.some((origin) => origin.kind === kind)).length;
  const scoped = locations.filter((r) => r.assignmentId);
  const manifest = { grades: 12, branches: audit.branches.length, specializations: audit.specializations.length,
    assignments: scoped.length, recoveryScopes: locations.length - scoped.length, bookEditions: Object.keys(records).length,
    oldPhysicalFiles: scanned, physicalPdfs: files.size, officialPdfs: countKind("official"), recoveredPdfs: countKind("recovered"),
    regionalFiles: countKind("regional"), procurementPdfs: countKind("procurement"), unclassifiedPdfs: countKind("unclassified"),
    duplicatesRemoved: scanned - files.size, missingFiles: scoped.filter((r) => !r.workingCopyPath).length,
    assignmentsWithWorkingCopy: scoped.filter((r) => r.workingCopyPath).length,
    assignmentsWithoutFullBook: scoped.filter((r) => !r.fullBookAvailable).length,
    recoveryScopesWithoutFullBook: locations.filter((r) => !r.assignmentId && !r.fullBookAvailable).length,
    temporaryWorkingCopies: locations.filter((r) => r.temporaryWorkingCopy).length,
    teacherSelectableAssignments: scoped.filter((r) => r.teacherSelectable).length,
    replacementNeeded: locations.filter((r) => r.replacementNeeded).length, brokenReferences: 0,
    legacyZipRetained: "curriculum-storage/palestine.zip" };
  await validate(locations, Object.fromEntries(files), bookOutput, published);
  await writeJson(join(stage, manifestPath), manifest);
  const report = `# Curriculum storage migration\n\nValidated stage \`curriculum-data-v2/\`. The canonical path \`curriculum-data/\` points to the validated stage after promotion. Legacy PDFs and the existing ZIP remain intact. Physical PDFs are copied to SHA-256 storage using copy-on-write where available. Logical links are relative and stay inside this store. Procurement files are included in the physical PDF total. Provenance counts can overlap when a mirror and a regional source have identical bytes.\n\n| Measure | Count |\n|---|---:|\n${Object.entries(manifest).filter(([, value]) => typeof value === "number").map(([key, value]) => `| ${key} | ${value} |`).join("\n")}\n\nGrade 12 Mobile Applications is a 224-page temporary mirror under \`grades/12/industrial/mobile-applications/annual/mobile-applications/\`. Page count and title support a probable edition match. Official file identity remains unverified. Sharia Arabic S2 uses the 120-page content-matched mirror. Both official URLs remain in its metadata. Grade 11 Body Repair S1 retains the 128-page archive against the 144-page requirement. Grade 12 Body Repair has no working PDF for the 240-page requirement. \`availabilityStatus\` carries \`MISSING_FULL_EDITION\` so \`workingCopyStatus\` retains its source-only enum. Agricultural guidance stays outside the working copy.\n\nCanonical assignment and edition IDs come from the normalized exports. Award-only or mirror-only scopes use existing evidence keys and null canonical IDs until normalized records exist. The teacher export was checked against the migrated selection flags. Recovered files are available only to an explicit developer opt-in; generation remains disconnected from this store. Existing automatic extraction is carried forward with empty spans until scope review.\n\nFor replacement, add the verified official edition in the normalized inputs for the same scope, then rerun this migration. Exact official candidates outrank recovered copies. Working links are updated in place, with the source checksum/page comparison in \`audit/working-copy-history.json\`. The original mirror remains in the recovery store.\n`;
  await writeFile(join(stage, "MIGRATION-REPORT.md"), report);
  await writeFile(join(stage, "reports", "MIGRATION-REPORT.md"), report);
  console.log(JSON.stringify(manifest, null, 2));
}

async function validate(locations, files, books, published) {
  for (const asset of Object.values(files)) {
    if (await shaFile(join(stage, asset.path)) !== asset.sha256) throw Error(`Invalid stored checksum: ${asset.path}`);
  }
  const seen = new Set();
  const source = await readJson(join(root, "curriculum-final/ALL-KNOWN-CURRICULUM-TREE.json"));
  const originalAssignments = new Map(source.assignments.map((assignment) => [assignment.id, assignment]));
  for (const metadata of locations) {
    if (seen.has(metadata.metadataPath)) throw Error(`Duplicate metadata path: ${metadata.metadataPath}`);
    seen.add(metadata.metadataPath);
    if (!Object.hasOwn(sourceRanks, metadata.workingCopyStatus)) throw Error(`Unknown source status: ${metadata.workingCopyStatus}`);
    if (metadata.assignmentId) {
      const original = originalAssignments.get(metadata.assignmentId);
      if (!original || original.book_edition_id !== metadata.bookEditionId || original.subject_id !== metadata.subjectId ||
          (original.branch_id ?? null) !== metadata.branchId ||
          (original.specialization_scope_id ?? null) !== metadata.specializationScopeId)
        throw Error(`Assignment identity changed: ${metadata.assignmentId}`);
      originalAssignments.delete(metadata.assignmentId);
    }
    if (metadata.bookEditionId && !books[metadata.bookEditionId]) throw Error(`Unknown edition: ${metadata.bookEditionId}`);
    for (const path of [metadata.physicalFile, metadata.archivedOfficialFile, metadata.regionalGuidanceFile].filter(Boolean)) {
      if (!(await stat(join(stage, path))).isFile()) throw Error(`Dangling file: ${path}`);
    }
    if (metadata.workingCopyPath) {
      if (resolve(dirname(join(stage, metadata.workingCopyPath)), await readlink(join(stage, metadata.workingCopyPath))) !== join(stage, metadata.physicalFile))
        throw Error(`Working link mismatch: ${metadata.metadataPath}`);
      const file = files[metadata.sha256];
      if (!file || file.pageCount !== metadata.pageCount || file.path !== metadata.physicalFile || !metadata.sourceUrl ||
          (metadata.temporaryWorkingCopy && metadata.officialSourceVerified)) throw Error(`Working metadata mismatch: ${metadata.metadataPath}`);
      if (metadata.temporaryWorkingCopy) {
        const pages = await readFile(join(stage, "catalog", "recovered-editions", metadata.sha256, "extracted", "pages.jsonl"), "utf8");
        if (pages.trimEnd().split("\n").length !== metadata.pageCount) throw Error(`Invalid extracted pages: ${metadata.metadataPath}`);
      }
    }
  }
  if (originalAssignments.size) throw Error("Normalized assignments missing from the stage");
  for await (const link of walk(stage, true)) {
    const target = resolve(dirname(link), await readlink(link));
    if (!target.startsWith(stage + sep) || !await exists(target)) throw Error(`Invalid logical reference: ${link}`);
  }
  for (const [id, book] of Object.entries(books)) {
    if (book.file && files[book.file.sha256]?.path !== book.file.path) throw Error(`Unknown book file: ${id}`);
  }
  const ids = locations.filter((r) => r.teacherSelectable).map((r) => r.assignmentId).sort();
  if (JSON.stringify(ids) !== JSON.stringify(Object.keys(published.assignments).sort())) throw Error("Teacher selection changed");
}

if (process.argv.includes("--promote") || process.argv.includes("--validate")) {
  const read = (name) => readJson(join(stage, "catalog", `${name}.json`));
  const [assignments, supplements, files, books, published] = await Promise.all([
    read("assignments"), read("recovery-scopes"), read("files"), read("books"),
    readJson(join(root, "curriculum-final/TEACHER-LIBRARY-TREE.json")),
  ]);
  for (const row of [...assignments, ...supplements]) {
    if (JSON.stringify(row) !== JSON.stringify(await readJson(join(stage, row.metadataPath)))) throw Error(`Metadata mismatch: ${row.metadataPath}`);
  }
  await validate([...assignments, ...supplements], files, books, published);
  if (process.argv.includes("--promote")) {
    if (await exists(canonical)) {
      if (!(await lstat(canonical)).isSymbolicLink() || await readlink(canonical) !== "curriculum-data-v2")
        throw Error("Canonical root already exists and does not point to this stage");
    } else await symlink("curriculum-data-v2", canonical);
  }
  console.log(process.argv.includes("--promote") ? "Validated and promoted curriculum-data" : "Curriculum storage validated");
} else await migrate();
