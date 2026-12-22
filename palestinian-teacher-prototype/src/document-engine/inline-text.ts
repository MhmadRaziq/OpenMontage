/**
 * Safe inline text rendering for Arabic RTL documents that quote English code,
 * identifiers, ranges and expressions (for example `arrayOf(...)`, `0..20 step 5`).
 *
 * Without isolation, Unicode bidi reorders punctuation and digits inside an
 * RTL paragraph: `0..20` can paint as `20..0` and `arrayOf("أ", "ب")` tears its
 * quotes and parentheses apart. Backtick spans become real code runs and bare
 * left-to-right fragments are wrapped in `<bdi dir="ltr">`, so the stored Arabic
 * text stays untouched while every surface (screen, print, PDF) paints it right.
 */

const HTML_ESCAPES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

export function escapeHtml(value: string | number | undefined | null): string {
  return String(value ?? "").replace(/[&<>"']/g, (character) => HTML_ESCAPES[character]!);
}

const STRONG_LTR = /[A-Za-z0-9\u00c0-\u00d6\u00d8-\u00f6\u00f8-\u024f\u1e00-\u1eff]/;
const CODE_PUNCT = /[()[\]{}<>+\-*/%=&|!~^_.$#@\\:;,'"?×÷±≤≥≠≈∞√∑π°²³]/;
const OPENERS: Record<string, string> = { "(": ")", "[": "]", "{": "}" };
const CLOSERS: Record<string, string> = { ")": "(", "]": "[", "}": "{" };
const SENTENCE_PUNCT_TAIL = /[.,:;!?]+$/u;
const STRONG_PRESENT = /[A-Za-z0-9\u00c0-\u00d6\u00d8-\u00f6\u00f8-\u024f\u1e00-\u1eff]/;
/**
 * A plain Latin word or phrase ("IntelliJ IDEA", "Kotlin") already renders in
 * the right order inside an RTL line, so it is left untouched. Digits and
 * symbols are what bidi reorders or mirrors, and they are the only runs that
 * need an explicit isolate.
 */
const NEEDS_ISOLATION = /[0-9()[\]{}<>+\-*/%=&|!~^_.$#@\\:;,'"?×÷±≤≥≠≈∞√∑π°²³]/;

/**
 * Finds the end of one left-to-right/code run starting at `start` (which must be
 * a strong LTR character). Delimited groups such as `arrayOf("أ", "ب", "ج")`
 * stay in one run even when they contain Arabic text inside brackets; an
 * unmatched opener falls back to the text before it so Arabic prose is never
 * dragged into an LTR isolate.
 */
function scanLtrRun(text: string, start: number): number {
  let index = start;
  const stack: Array<{ char: string; at: number }> = [];
  while (index < text.length) {
    const char = text[index]!;
    if (char === "\n" || char === "\r") break;
    if (stack.length) {
      if (OPENERS[char]) {
        stack.push({ char, at: index });
      } else if (CLOSERS[char]) {
        if (stack[stack.length - 1]!.char !== CLOSERS[char]) break;
        stack.pop();
      }
      index += 1;
      continue;
    }
    if (STRONG_LTR.test(char)) {
      index += 1;
      continue;
    }
    if (OPENERS[char]) {
      stack.push({ char, at: index });
      index += 1;
      continue;
    }
    if (CODE_PUNCT.test(char)) {
      index += 1;
      continue;
    }
    if (char === " " || char === "\t") {
      let next = index + 1;
      while (next < text.length && (text[next] === " " || text[next] === "\t")) next += 1;
      if (next < text.length && (STRONG_LTR.test(text[next]!) || CODE_PUNCT.test(text[next]!))) {
        index = next;
        continue;
      }
      break;
    }
    break;
  }
  if (stack.length) return stack[0]!.at;
  return index;
}

function renderProse(text: string): string {
  let html = "";
  let plainStart = 0;
  let index = 0;
  while (index < text.length) {
    if (!STRONG_LTR.test(text[index]!)) {
      index += 1;
      continue;
    }
    const end = scanLtrRun(text, index);
    const rawRun = text.slice(index, end);
    const run = rawRun.replace(SENTENCE_PUNCT_TAIL, "");
    if (run.length && STRONG_PRESENT.test(run) && NEEDS_ISOLATION.test(run)) {
      html += escapeHtml(text.slice(plainStart, index));
      html += `<bdi class="inline-ltr" dir="ltr">${escapeHtml(run)}</bdi>`;
      plainStart = index + run.length;
      index = plainStart;
      continue;
    }
    index = end > index ? end : index + 1;
  }
  html += escapeHtml(text.slice(plainStart));
  return html;
}

function renderCode(content: string): string {
  const multiline = /[\r\n]/u.test(content);
  const className = multiline ? "inline-code inline-code--block" : "inline-code";
  return `<code class="${className}" dir="ltr">${escapeHtml(content)}</code>`;
}

/** Converts stored plain text into escaped, bidi-safe inline HTML. */
export function inlineText(value: string | number | undefined | null): string {
  const text = String(value ?? "");
  if (!text) return "";
  let html = "";
  let cursor = 0;
  while (cursor < text.length) {
    const open = text.indexOf("`", cursor);
    if (open === -1) {
      html += renderProse(text.slice(cursor));
      break;
    }
    const close = text.indexOf("`", open + 1);
    if (close === -1) {
      html += renderProse(text.slice(cursor));
      break;
    }
    html += renderProse(text.slice(cursor, open));
    const code = text.slice(open + 1, close);
    html += code.length ? renderCode(code) : "`";
    cursor = close + 1;
  }
  return html;
}
