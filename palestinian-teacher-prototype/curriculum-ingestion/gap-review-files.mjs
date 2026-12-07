import { existsSync } from "node:fs";
import { id, json, load, officialHost, subjectId } from "./catalog.mjs";
import { download, extract, privatePath, sleep } from "./pdf.mjs";

const folder = "curriculum-certification/gap-closure/";
const checkpoint = "curriculum-ingestion/.state/gap-comparison-files.json";
const plan = load(folder + "baseline.json", {});
const known = load("curriculum-ingestion/.state/files.json", {});
const evidence = load("curriculum-certification/evidence/asset-checks.json", {});
const comparisons = load(checkpoint, {});
const queue = new Map([...plan.conflicts, ...plan.manual].filter((row) => {
  const url = row.official_pdf_url;
  return url && !known[url]?.checksum && evidence[url]?.verifiedPdf && officialHost(url,row.official_page);
}).map((row) => [row.official_pdf_url,row]));
for (const [url, row] of queue) {
  if (comparisons[url]?.pagePath && existsSync(privatePath(comparisons[url].pagePath))) continue;
  const book = {
    grade:Number(row.grade), trackIds:[row.branch], semesterScope:"unknown",
    observedId:id("comparison",url), subjectId:subjectId(row.subject),
  };
  const file = await download(book, { url, from:row.official_page, official:true, canonical:true },
    { ...known, ...comparisons }, { byteLimit:64 * 1024 * 1024 });
  try {
    comparisons[url] = file.checksum ? extract(file) : file;
  } catch (error) {
    comparisons[url] = { ...file, textStatus:"failed", error:String(error) };
  }
  json(checkpoint, comparisons);
  console.log("comparison", file.status, row.subject, file.pageCount ?? file.error);
  await sleep(600);
}
