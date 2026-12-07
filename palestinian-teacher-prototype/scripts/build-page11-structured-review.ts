/**
 * Builds a review-only structured candidate from existing geometry outputs.
 * Roles are selected by visual block boundaries/position after PDF inspection;
 * no Arabic text, OCR output, or page-reconstruction rule is changed here.
 */
import { readFileSync, writeFileSync } from "node:fs";

type Line = { id: string; text: string; sourceIndices: (number | null)[]; bbox: number[] };
type Figure = { bbox: number[]; labels: Line[] };

const root = "curriculum-data/catalog/lesson-spans/ps-edition-af90ad4f440bab1d9789/reconstructed";
const layout = JSON.parse(readFileSync(".ai-cache/block-layout/page11-block-layout.json", "utf8")) as { lines: Line[] };
const figures = JSON.parse(readFileSync(".ai-cache/figure-layout/page11-figure-layout.json", "utf8")) as { figures: Figure[]; ambiguous: string[] };
if (figures.ambiguous.length) throw Error("PAGE11_AMBIGUOUS_FIGURE_TEXT");
const labels = new Map(figures.figures.flatMap((figure, figureIndex) => figure.labels.map((line) => [line.id, figureIndex] as const)));
const other: Record<string, string> = {
  "line-11": "activity_heading", "line-12": "materials_heading", "line-13": "materials",
  "line-14": "work_steps_heading", "line-15": "work_step", "line-16": "work_step",
  "line-17": "work_step", "line-18": "work_step", "line-19": "work_step", "line-20": "work_step",
};
const candidate = {
  version: "structured_v2",
  physicalPage: 11,
  blocks: layout.lines.map((line) => ({
    type: labels.has(line.id) ? "figure_label" : other[line.id] ?? "prose",
    text: line.text,
    sourceIds: line.sourceIndices.filter((id): id is number => id !== null).map(String),
    bbox: line.bbox,
    ...(labels.has(line.id) ? { figureId: `figure-${labels.get(line.id)! + 1}` } : {}),
  })),
};
writeFileSync(`${root}/page11-structured-review.json`, JSON.stringify(candidate, null, 2) + "\n");
