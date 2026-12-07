import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";

// Read source files to verify the ToolCards data contract
const shellSource = readFileSync("src/features/Shell.tsx", "utf8");
const toolIdentitiesSource = readFileSync("src/features/tool-identities.ts", "utf8");
const mainSource = readFileSync("src/main.tsx", "utf8");

// Extract cards keys from tool-identities.ts
const cardsKeysMatch = toolIdentitiesSource.match(/export const cards = \{([\s\S]*?)\} as const;/);
assert.ok(cardsKeysMatch, "cards object should exist in tool-identities.ts");
const cardsKeys = [...cardsKeysMatch[1].matchAll(/^\s*(\w+):\s*\{/gm)].map((m) => m[1]);

// Extract defaultShortcuts from Shell.tsx
const defaultShortcutsMatch = shellSource.match(/export const defaultShortcuts[^=]*=\s*\[([^\]]*)\]/);
assert.ok(defaultShortcutsMatch, "defaultShortcuts should exist in Shell.tsx");
const defaultShortcuts = defaultShortcutsMatch[1]
  .split(",")
  .map((s) => s.trim().replace(/["']/g, ""))
  .filter(Boolean);

test("every defaultShortcuts ID exists in cards metadata map", () => {
  for (const id of defaultShortcuts) {
    assert.ok(
      cardsKeys.includes(id),
      `defaultShortcuts contains "${id}" which is missing from cards. ` +
      `cards keys: [${cardsKeys.join(", ")}]`
    );
  }
});

test("every card in cards has complete metadata (title, desc, icon, tone, accent)", () => {
  for (const key of cardsKeys) {
    const cardBlock: string = cardsKeysMatch[1].split(new RegExp(`\\n\\s*${key}:\\s*\\{`))[1] || "";
    assert.ok(cardBlock, `card "${key}" should have a block`);
    assert.match(cardBlock, /title:\s*"[^"]+"/, `card "${key}" missing title`);
    assert.match(cardBlock, /desc:\s*"[^"]+"/, `card "${key}" missing desc`);
    assert.match(cardBlock, /icon:\s*"[^"]+"/, `card "${key}" missing icon`);
    assert.match(cardBlock, /tone:\s*"[^"]+"/, `card "${key}" missing tone`);
    assert.match(cardBlock, /accent:\s*"[^"]+"/, `card "${key}" missing accent`);
  }
});

test("ToolCards uses defensive rendering (no unsafe cards[id].tone direct access)", () => {
  // The ToolCards component should use const card = cards[id]; if (!card) return null;
  assert.match(
    shellSource,
    /const card = cards\[id\];\s*if \(!card\)/,
    "ToolCards should use defensive card lookup pattern"
  );
  // No direct cards[id].tone in JSX without guard
  const toolCardsSection = shellSource.slice(
    shellSource.indexOf("export function ToolCards"),
    shellSource.indexOf("const fixtureMobile")
  );
  assert.doesNotMatch(
    toolCardsSection,
    /cards\[id\]\.tone/,
    "ToolCards should not have unguarded cards[id].tone"
  );
});

test("Shortcut type and cards keys are aligned", () => {
  // Shortcut = Tool | "books", Tool = Task | FutureTool
  // cards should have exactly: worksheet, exam, lesson_plan, presentation, notes, activity, writing, books
  const expectedKeys = ["worksheet", "exam", "lesson_plan", "presentation", "notes", "activity", "writing", "books"];
  for (const key of expectedKeys) {
    assert.ok(cardsKeys.includes(key), `cards should include "${key}"`);
  }
});

test("main.tsx filters shortcuts through Object.hasOwn(cards, id)", () => {
  assert.match(
    mainSource,
    /Object\.hasOwn\(cards,\s*id\)/,
    "main.tsx should filter shortcuts using Object.hasOwn(cards, id)"
  );
});

test("ErrorBoundary exists and wraps the app", () => {
  const errorBoundarySource = readFileSync("src/features/ErrorBoundary.tsx", "utf8");
  assert.match(errorBoundarySource, /class ErrorBoundary extends Component/);
  assert.match(errorBoundarySource, /getDerivedStateFromError/);
  assert.match(errorBoundarySource, /حدث خطأ غير متوقع/);
  assert.match(mainSource, /ErrorBoundary/, "main.tsx should use ErrorBoundary");
});
