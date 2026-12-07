import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { GenerationError } from "../src/lib/generation-contract.ts";
import { renderVisualPage, visualPilotSettings } from "../server/curriculum/visual-pilot.ts";
import { textbookRepository } from "../server/curriculum/textbook.ts";
import { ollamaVisualProvider } from "../server/ollama-provider.ts";

async function main() {
  if (process.env.AI_PROVIDER !== "ollama" || !visualPilotSettings(process.env, true, false)?.allowUnreviewed)
    throw new GenerationError("local_reading_requires_explicit_visual_pilot");
  const provider = ollamaVisualProvider(process.env.OLLAMA_BASE_URL ?? "http://127.0.0.1:11434", process.env.OLLAMA_MODEL ?? "qwen3-vl:4b");
  const status = await provider.health();
  const allowed = [8, 9, 10, 11, 12, 13, 14, 50, 51, 52, 96, 97, 98, 99, 100];
  const requested = process.argv.slice(2).map(Number);
  const pages = [...new Set(requested.length ? requested : [8, 12, 50, 100])];
  if (pages.length > 4 || pages.some((page) => !allowed.includes(page)))
    throw new GenerationError("select_up_to_four_pages_from_the_pilot_ranges");
  const repo = textbookRepository();
  await mkdir(".ai-cache", { recursive: true, mode: 0o700 });
  const folder = await mkdtemp(".ai-cache/grade8-reading-");
  for (const page of pages) {
    const start = performance.now();
    const image = await renderVisualPage(repo.pdf, page, folder);
    const renderMs = Math.round(performance.now() - start);
    try {
      const usage = {};
      const interpretation = await provider.readPage(page, image, (entry) => Object.assign(usage, entry));
      const result = { ...status, groundingMode: "VISUAL_ONLY", bookEditionId: repo.source.bookEditionId,
        physicalPage: page, printedPage: repo.audited[page - 1].printedPage, renderMs,
        totalMs: Math.round(performance.now() - start), usage, interpretation };
      await writeFile(join(folder, "page-" + page + ".json"), JSON.stringify(result, null, 2) + "\n", { mode: 0o600 });
    } finally {
      await rm(image, { force: true });
    }
  }
  console.log(`Saved ${pages.length} interpretations in ${folder}. Compare each against its source page before generating resources.`);
}

await main().catch((error: unknown) => {
  console.error(error instanceof GenerationError ? error.code : "local_reading_failed");
  process.exitCode = 1;
});
