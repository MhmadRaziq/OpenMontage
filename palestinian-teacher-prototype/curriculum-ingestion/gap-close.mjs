import { existsSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { id, json, load, officialHost, subjectId } from "./catalog.mjs";
import { download, extract, inspect, privatePath, reuseParsedExtraction, sleep } from "./pdf.mjs";

const directory = "curriculum-certification/gap-closure/";
const filePath = "curriculum-ingestion/.state/files.json";
const registryPath = directory + "verified-scopes.json";
const labels = {
  industrial: "الصناعي", hospitality: "الفندقي", "home-economics": "الاقتصاد المنزلي", agricultural: "الزراعي",
};
const exists = (path) => Boolean(path && existsSync(privatePath(path)));

export const gapScopes = () => load(registryPath, []);
export const gapEvidence = () => {
  const groups = new Map();
  for (const row of gapScopes()) {
    const sourcePage = row.official_page;
    const page = groups.get(sourcePage) ?? {
      job: { source:"moe", kind:"scoped_textbook_register", url:sourcePage + "#gap-closure" },
      finalUrl: sourcePage, status: 200, seenAt: row.verifiedAt, books: [],
    };
    page.books.push({
      grade: Number(row.grade), track: row.branch, trackLabel: labels[row.branch],
      subjectLabel: row.subject, title: row.book_title, scope: row.semester,
      kind: "textbook", resourceType: "student_textbook", url: row.official_pdf_url,
      scopeAssignment: {
        id: row.requirement_id, grade: Number(row.grade), branch:row.branch,
        specialization: row.specialization || null, semester:row.semester,
        subject:row.subject, resourceType: row.resource_type, sourcePage,
        canonicalUrl:row.official_pdf_url, productionStatus:row.productionStatus, isCurrent:row.isCurrent,
      },
    });
    groups.set(sourcePage, page);
  }
  return [...groups.values()];
};

async function closeGaps() {
  const plan = load(directory + "baseline.json", null);
  if (plan?.download.length !== 61) throw Error("Expected the 61-row certification handoff");
  const files = load(filePath, {});
  const results = new Map(load(directory + "download-results.json", []).map((row) => [row.requirement_id,row]));
  const registry = new Map(gapScopes().map((row) => [row.requirement_id,row]));
  const checkpoint = () => {
    json(filePath, files);
    json(registryPath, plan.download.flatMap(({requirement_id}) => registry.has(requirement_id) ? [registry.get(requirement_id)] : []));
    json(directory + "download-results.json", plan.download.flatMap(({requirement_id}) => results.has(requirement_id) ? [results.get(requirement_id)] : []));
  };
  const shared = new Map(Object.values(files).filter((file) => file.checksum && exists(file.pagePath))
    .map((file) => [file.checksum, file]));
  const byUrl = new Map();
  for (const row of plan.download) {
    if (Number(row.grade) !== 11 || !labels[row.branch] || !["1","2","both"].includes(row.semester) ||
      row.official_page !== "https://elearn.edu.ps/11m/" || !officialHost(row.official_pdf_url,row.official_page)) {
      throw Error("Scope lacks an explicit official mapping " + row.requirement_id);
    }
    const group = byUrl.get(row.official_pdf_url) ?? [];
    group.push(row);
    byUrl.set(row.official_pdf_url, group);
  }
  const queue = [...byUrl.entries()];
  async function worker() {
    while (queue.length) {
      const [url, rows] = queue.shift();
      const row = rows[0];
      const previous = files[url];
      const observedId = id("ps-book", JSON.stringify(["official-file",url]));
      let file = previous;
      try {
        if (!file?.checksum || !exists(file.path)) {
          file = await download({
            title:row.book_title, grade:11, trackIds:[row.branch], semesterScope:row.semester,
            observedId, subjectId:subjectId(row.subject),
          }, { url, from:row.official_page, official:true, canonical:true }, files);
        }
        if (file.checksum) {
          if (!exists(file.pagePath) || !["parsed","needs_ocr"].includes(file.textStatus)) {
            const checked = await inspect(privatePath(file.path));
            if (checked.checksum !== file.checksum) throw Error("Local checksum mismatch");
            const equivalent = shared.get(file.checksum);
            file = equivalent ? reuseParsedExtraction(file,equivalent) : extract(file);
            shared.set(file.checksum,file);
          }
        }
      } catch (error) {
        file = { ...file, url, status:"manual_review", textStatus:"failed", error:String(error) };
      }
      for (const entry of rows) {
        const valid = Boolean(file.checksum && exists(file.path) && exists(file.pagePath) && file.textStatus === "parsed");
        if (valid) {
          registry.set(entry.requirement_id,{
            ...entry, verifiedAt:file.verifiedAt, sha256:file.checksum, page_count:file.pageCount,
            productionStatus:"current_unconfirmed", isCurrent:false,
          });
        } else registry.delete(entry.requirement_id);
        results.set(entry.requirement_id,{
          requirement_id:entry.requirement_id, official_pdf_url:url, grade:Number(entry.grade), branch:entry.branch,
          specialization:entry.specialization, semester:entry.semester, subject:entry.subject, result:valid ? "ingested" : file.status,
          text_status:file.textStatus, sha256:file.checksum, page_count:file.pageCount, error:file.error,
        });
      }
      if (file.checksum && file.metadataPath) {
        file = { ...file, scopedProvenance:rows.filter((entry) => registry.has(entry.requirement_id)).map((entry) => ({
          requirementId:entry.requirement_id, grade:11, branch:entry.branch, specialization:entry.specialization || null,
          semester:entry.semester, subject:entry.subject, resourceType:entry.resource_type,
          officialPage:entry.official_page, canonicalUrl:url, productionStatus:"current_unconfirmed",
        })) };
        json(file.metadataPath,file);
      }
      files[url] = file;
      checkpoint();
      console.log(row.branch, row.book_title, file.status, file.pageCount ?? file.error);
      await sleep(550);
    }
  }
  await Promise.all([worker(), worker()]);
  console.log(`${registry.size} scoped records retained from ${plan.download.length} targeted requirements`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) await closeGaps();
