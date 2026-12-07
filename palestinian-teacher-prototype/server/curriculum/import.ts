import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync, realpathSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import type { CurriculumCatalog, LessonSource, SourceMetadata } from "../../src/data/curriculum-model.ts";
import { validateCurriculum } from "./validation.ts";

type ManifestEntry = Omit<SourceMetadata, "synthetic" | "provenance"> & {
  file: string;
  provenance: Omit<SourceMetadata["provenance"], "checksum">;
  cleanup?: { headers?: string[]; footers?: string[]; pageNumbers?: string[]; joinWrappedProse?: boolean };
};

export function normalizeSource(text: string, cleanup: ManifestEntry["cleanup"] = {}) {
  const paragraphs = text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n")
    .replace(/[\u00AD\u200B]/g, "").split("\f").map((page) => {
      const lines = page.split("\n").map((line) => line.replace(/[\t \u00A0]+/g, " ").trim());
      while (lines[0] === "") lines.shift();
      while (lines.at(-1) === "") lines.pop();
      // Remove only configured exact edge lines, never a matching exercise in the body.
      while (lines.length > 0 && cleanup.headers?.includes(lines[0])) lines.shift();
      while (lines.length > 0 && [...(cleanup.footers ?? []), ...(cleanup.pageNumbers ?? []), ""].includes(lines.at(-1)!)) lines.pop();
      if (!cleanup.joinWrappedProse) return lines.join("\n").trim();
      const prose = /^[\u0621-\u063A\u0641-\u064A][\u0600-\u06FF\s،؛؟.]+$/u;
      const numbered = /^(?:[\d٠-٩۰-۹]+[.)\-:]|[•*-])|[\d٠-٩۰-۹=+×÷/]/u;
      return lines.reduce<string[]>((out, line) => {
        const previous = out.at(-1);
        if (previous && prose.test(previous) && prose.test(line) && !numbered.test(previous) &&
            !numbered.test(line) && !/[.:؛؟!]$/.test(previous)) out[out.length - 1] += " " + line;
        else out.push(line);
        return out;
      }, []).join("\n").trim();
    });
  return paragraphs.filter(Boolean).join("\n\n").replace(/\n{3,}/g, "\n\n");
}

function manifests(path: string): string[] {
  return readdirSync(path, { withFileTypes: true }).flatMap((entry) => {
    const full = join(path, entry.name);
    if (entry.isDirectory()) return manifests(full);
    return entry.isFile() && entry.name === "manifest.json" ? [full] : [];
  }).sort();
}

export function editionFingerprints(catalog: CurriculumCatalog, sources: readonly LessonSource[]) {
  return Object.fromEntries(catalog.bookEditions.map(({ status: _status, ...edition }) => {
    const units = catalog.units.filter((unit) => unit.bookEditionId === edition.id)
      .sort((a, b) => a.order - b.order);
    const unitIds = new Set(units.map((unit) => unit.id));
    const lessons = catalog.lessons.filter((lesson) => unitIds.has(lesson.unitId))
      .sort((a, b) => a.unitId.localeCompare(b.unitId, "en") || a.order - b.order);
    const spans = sources.filter((source) => source.bookEditionId === edition.id)
      .sort((a, b) => a.id.localeCompare(b.id, "en"))
      .map(({ reviewed: _reviewed, ...span }) => span);
    return [edition.id, createHash("sha256").update(JSON.stringify({ edition, units, lessons, spans })).digest("hex")];
  }).sort(([first], [second]) => first.localeCompare(second, "en")));
}

export function importCurriculum(root: string, checkOnly: boolean) {
  const catalog = JSON.parse(readFileSync(join(root, "catalog.json"), "utf8")) as CurriculumCatalog;
  const sources = manifests(root).flatMap((manifest) => {
    const folder = dirname(manifest);
    const entries = JSON.parse(readFileSync(manifest, "utf8")) as ManifestEntry[];
    return entries.map(({ file, cleanup, provenance, ...metadata }): LessonSource => {
      const path = realpathSync(join(folder, file));
      const span = relative(realpathSync(join(folder, "sources")), path);
      if (!span.endsWith(".txt") || span.startsWith("../") || span === "..")
        throw new Error(`Source must be a text file beneath sources/: ${file}`);
      const rawText = readFileSync(path);
      return {
        ...metadata,
        synthetic: catalog.bookEditions.find(({ id }) => id === metadata.bookEditionId)?.synthetic ?? false,
        text: normalizeSource(rawText.toString("utf8"), cleanup),
        provenance: { ...provenance, checksum: createHash("sha256").update(rawText).digest("hex") },
      };
    });
  });
  validateCurriculum(catalog, sources);
  const lockFile = join(root, "edition-lock.json");
  const versionedEditions = editionFingerprints(catalog, sources);
  if (existsSync(lockFile)) {
    const previous = JSON.parse(readFileSync(lockFile, "utf8")) as Record<string, string>;
    for (const [editionId, checksum] of Object.entries(previous)) {
      if (versionedEditions[editionId] !== checksum)
        throw new Error(`Edition ${editionId} is immutable. Retain its records and use a new edition ID for changes.`);
    }
  }
  // Explicit projection keeps raw text out of browser data.
  const index: SourceMetadata[] = sources.map(s => ({
    id: s.id, lessonId: s.lessonId, bookEditionId: s.bookEditionId, pageStart: s.pageStart,
    pageEnd: s.pageEnd, sourceType: s.sourceType, reviewed: s.reviewed, synthetic: s.synthetic, provenance: s.provenance,
  }));
  for (const [file, data] of [["source-index.json", index], ["private-sources.json", sources], ["edition-lock.json", versionedEditions]] as const) {
    const path = join(root, file);
    const body = JSON.stringify(data, null, 2) + "\n";
    if (checkOnly) {
      if (readFileSync(path, "utf8") !== body) throw new Error(`${file} is stale. Run npm run curriculum:import.`);
    } else writeFileSync(path, body);
  }
  return sources.length;
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const count = importCurriculum(fileURLToPath(new URL("../../content/palestine/", import.meta.url)), process.argv.includes("--check"));
  console.log(`Validated ${count} curriculum source spans.`);
}
