import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const read = (path: string) => readFileSync(path, "utf8");

const tokens = read("src/design-system/tokens.css");
const style = read("src/style.css");
const shell = read("src/shell.css");
const polish = read("src/polish.css");
const workspace = read("src/workspace-system.css");
const builder = read("src/exam-builder.css");
const books = read("src/features/books-library.css");
const assessment = read("src/document-engine/assessment.css");
const mainSource = read("src/main.tsx");

function count(source: string, pattern: RegExp): number {
  return (source.match(pattern) ?? []).length;
}

const appCss: Array<[string, string]> = [
  ["style.css", style],
  ["shell.css", shell],
  ["polish.css", polish],
  ["workspace-system.css", workspace],
  ["books-library.css", books],
];

test("one canonical token source defines the single primary accent and focus", () => {
  assert.match(tokens, /--color-primary:\s*#0f714b;/);
  assert.match(tokens, /--color-focus:\s*#0f714b;/);
  assert.match(tokens, /--radius-control:\s*8px;/);
  assert.match(tokens, /--radius-card:\s*12px;/);
  assert.match(tokens, /--radius-surface:\s*16px;/);
  assert.match(tokens, /--disabled-opacity:\s*0\.55;/);
  assert.match(tokens, /--type-meta:\s*12px;/);
  assert.ok(mainSource.indexOf('import "./design-system/tokens.css";') < mainSource.indexOf('import "./style.css";'), "canonical tokens must load before legacy layers");
});

test("Alexandria is the root UI font; Tahoma is isolated to print context", () => {
  assert.match(tokens, /--font-ui:\s*"Alexandria"/);
  assert.match(tokens, /--font-arabic:\s*"Alexandria"/);
  assert.doesNotMatch(style, /font-family:\s*Tahoma,\s*Arial,\s*sans-serif;\s*\n?\s*line-height:\s*1\.8/u);
  // Formal documents keep their own verified print face.
  assert.match(assessment, /font-family:\s*Tahoma, Arial, "Noto Sans Arabic", sans-serif/);
  assert.doesNotMatch(assessment, /var\(--color-primary\)/);
});

test("legacy rose, gold-focus and blue/indigo interactive states are gone", () => {
  assert.doesNotMatch(style, /#aa8044/u);
  assert.doesNotMatch(style, /#65253a|#9d6274|#f5e9ed/u);
  assert.doesNotMatch(style, /\.selected\s*\{[^}]*!important/su);
  assert.doesNotMatch(workspace, /\.selected\s*\{[^}]*!important/su);
  assert.doesNotMatch(polish, /outline:\s*2px solid var\(--blue\)/u);
  assert.doesNotMatch(shell, /outline-color:\s*var\(--blue\)/u);
  // Indigo stays scoped to the library context.
  assert.match(books, /--shelf-accent:\s*var\(--workspace-accent\)/);
  assert.doesNotMatch(workspace, /var\(--workspace-accent\)/);
});

test("only justified !important declarations remain", () => {
  const all = [style, shell, polish, workspace, builder, books].join("\n");
  const remaining = count(all, /!important/gu);
  assert.ok(remaining <= 5, `expected <= 5 design-layer !important, found ${remaining}`);
  for (const source of [style, shell, polish, workspace, builder, books]) {
    for (const match of source.matchAll(/([^;{}]+)!important/gu)) {
      const declaration = match[1]!.trim();
      const justified =
        /animation|transition|display/.test(declaration) ||
        /content/.test(declaration);
      assert.ok(justified, `unjustified !important: ${declaration}`);
    }
  }
});

test("no normal UI text below the 12px floor", () => {
  for (const [name, source] of appCss) {
    const matches = [...source.matchAll(/font-size:\s*(9|10|11)px/gu)];
    assert.equal(matches.length, 0, `${name} still has sub-12px UI text`);
  }
  // The scaled formal-document thumbnail is intentionally exempt.
  assert.match(builder, /exam-header-preview-sheet[\s\S]*font-size:\s*9px/su);
});

test("synthesized weights and Arabic letter-spacing are removed", () => {
  for (const [name, source] of appCss) {
    assert.doesNotMatch(source, /font-weight:\s*(650|750|800|900)/u, `${name} still uses synthesized weights`);
  }
  assert.doesNotMatch(style, /letter-spacing:\s*-0\.5px/u);
  // Documented exceptions only: decorative artwork and Latin math.
  assert.match(style, /letter-spacing:\s*8px/u);
  assert.match(style, /letter-spacing:\s*0\.4px/u);
});

test("one focus ring, one disabled treatment", () => {
  assert.match(tokens, /outline:\s*var\(--focus-ring-width\) solid var\(--color-focus\)/);
  assert.equal(count([style, shell, polish, workspace, builder, books].join("\n"), /outline:\s*(?:2px|3px) solid/gu), 0);
  assert.doesNotMatch(style + shell + polish + workspace, /opacity:\s*0\.(?:45|54|58|62|68)/u);
});

test("RTL number stepper keeps the value readable and mirrors the buttons", () => {
  const stepper = polish.slice(polish.indexOf(".number-stepper {"));
  assert.match(stepper.slice(0, 260), /direction:\s*rtl;/);
  assert.match(stepper.slice(0, 900), /direction:\s*ltr;/);
});

test("selected radios use the single primary accent", () => {
  assert.match(builder, /input\[type="radio"\]\s*\{[^}]*border:\s*2px solid var\(--color-primary\)/su);
  assert.match(builder, /:has\(input:checked\)/);
});

test("digit convention: one helper for Latin numeric surfaces", () => {
  const marks = read("src/document-engine/marks.ts");
  assert.match(marks, /export function arabicDigits/);
  assert.match(marks, /export function latinDigits/);
  assert.ok(mainSource.includes("latinDigits("));
  assert.ok(!/mix-total-cell[\s\S]{0,160}arabicDigits/su.test(mainSource), "config totals must not mix Arabic-Indic digits");
});

test("disabled controls stay non-interactive and never lift on hover", () => {
  assert.match(tokens, /\[aria-disabled="true"\]\s*\{[^}]*opacity:\s*var\(--disabled-opacity\)[^}]*cursor:\s*not-allowed/su);
  assert.match(tokens, /:disabled:hover[\s\S]{0,120}transform:\s*none/su);
  assert.match(tokens, /:disabled:hover[\s\S]{0,120}box-shadow:\s*none/su);
});

test("radius scale is token-driven with no ad-hoc radii in app UI", () => {
  // Decorative artwork (illustrations, book covers, paper sheets) is exempt:
  // it is drawing, not layout chrome.
  const chrome = [style, shell, polish, workspace, builder, books]
    .join("\n")
    .split("\n")
    .filter((line) => !/inset:|transform:\s*rotate|\.book-cover|shelf-folio|shelf-illustration|premium/u.test(line))
    .join("\n");
  for (const value of ["5px", "7px", "9px", "10px", "11px", "13px", "15px", "18px", "22px", "25px"]) {
    assert.ok(
      !new RegExp(`border-radius:\\s*${value}\\b`, "u").test(chrome),
      `raw border-radius ${value} still present`,
    );
  }
  assert.match(tokens, /--radius-control:\s*8px/);
  assert.match(tokens, /--radius-card:\s*12px/);
  assert.match(tokens, /--radius-band:\s*16px/);
  assert.match(tokens, /--radius-pill:\s*999px/);
});

test("print documents keep their own isolated stylesheet and face", () => {
  // assessment.css is the frozen formal-document context: no UI tokens leak in.
  assert.match(assessment, /@media print/u);
  assert.match(assessment, /Tahoma, Arial, "Noto Sans Arabic"/u);
  assert.doesNotMatch(assessment, /--radius-card|--color-primary|--font-ui/u);
  // The app preview uses the document face, not the UI face, for print surfaces.
  assert.match(tokens, /--font-document:\s*Tahoma,\s*Arial,\s*"Noto Sans Arabic"/u);
  assert.match(workspace, /\.workspace-dialog \.print-document \{ font-family: var\(--font-document\)/u);
});

