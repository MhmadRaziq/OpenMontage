#!/usr/bin/env node
/**
 * Assembles the fresh-account fidelity evidence for the 81 captured TeachPad
 * states. Every state carries an explicit assessment; a HIGH status is rejected
 * unless the same-viewport Musaned screenshot exists on disk.
 *
 * Usage: node scripts/assemble-fresh-account-evidence.mjs
 */
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = process.cwd();
const BASE = 'reference/production/fresh-account-comparisons';
const STATES = `${BASE}/states`;
const TP = 'reference/teachpad/fresh-account';

const tools = {
  'lesson-plan': { label: 'Lesson Plan', teachpad: 'lesson-plan' },
  worksheet: { label: 'Worksheet', teachpad: 'worksheet' },
  presentation: { label: 'Presentation', teachpad: 'presentation' },
  notes: { label: 'Notes', teachpad: 'notes' },
  'classroom-activity': { label: 'Classroom Activity', teachpad: 'classroom-activity' },
  'writing-assistant': { label: 'Writing Assistant', teachpad: 'writing-assistant' },
  shared: { label: 'Shared catalog and shell', teachpad: 'shared' },
};
const order = ['lesson-plan', 'worksheet', 'presentation', 'notes', 'classroom-activity', 'writing-assistant', 'shared'];

const steps = {
  'lesson-plan': ['01-input', '02-grade-selected', '03-subject-selected', '04-chapter-selected', '05-configured', '06-customize', '07-ready-to-generate', '08-generating', '09-result', '10-feedback-modal', '11-editor', '12-share-dialog', '13-pdf-downloaded'],
  worksheet: ['01-input', '02-grade-selected', '03-subject-selected', '04-chapter-selected', '06-customize', '07-minimal-config', '08-generating', '09-writing-questions', '10-result', '11-answer-key', '12-marking-scheme', '13-feedback-modal', '14-marking-scheme', '15-share-dialog', '16-pdf-downloaded'],
  presentation: ['01-input', '02-grade-selected', '03-subject-selected', '04-chapter-selected', '05-topic', '06-customize', '07-minimal-settings', '08-content-options', '09-theme-selected', '10-generating', '11-writing-slides', '12-result', '13-slide-2', '14-feedback-modal', '15-editor', '16-edit-slide-content', '17-share-dialog', '18-pdf-export-attempt'],
  notes: ['01-input', '02-grade-selected', '03-subject-selected', '04-chapter-selected', '05-topic', '06-config', '07-style-selected', '08-generating', '09-generating-progress', '10-result', '11-share-dialog', '12-pdf-print-ready', '13-handwritten-view', '14-feedback-dialog'],
  'classroom-activity': ['01-input', '02-grade-selected', '03-subject-selected', '04-chapter-selected', '05-topic', '06-config', '07-config-selected', '08-generating', '09-generating-progress', '10-result', '11-share-dialog', '12-pdf-print-ready', '13-feedback-dialog'],
  'writing-assistant': ['01-input', '02-parent-communication', '03-message-input', '04-generating', '05-editor', '06-pdf-download'],
  shared: ['00-tools', '01-more-menu'],
};

// tool/step -> [functional, visual, rtl, localization, musanedState, screenshotStep|null, gap]
const A = {};
const set = (tool, step, functional, visual, rtl, localization, musanedState, screenshotStep, gap) => {
  A[`${tool}/${step}`] = { functional, visual, rtl, localization, musanedState, screenshotStep, gap };
};
const all = (status, musanedState, gap, screenshotStep = null) =>
  [status, status, status, status, musanedState, screenshotStep, gap];

const needLessonGap =
  'Preview-only tool: every lesson tile is disabled (`hasSource` false for the demo catalogue), so `التالي` never enables and step 2 cannot be reached.';
const chapterGap = 'Musaned has no chapter/unit selection or expansion step; every unit heading and lesson tile is listed at once.';

// ---------- Lesson Plan ----------
set('lesson-plan', '01-input', 'HIGH', 'PARTIAL', 'HIGH', 'HIGH',
  'Content picker at /app/create/lesson-plan', '01-input',
  'Musaned is Arabic RTL on a light shell; the TeachPad capture is English on a dark shell. Grade and subject arrive preselected from the teacher profile.');
set('lesson-plan', '02-grade-selected', ...all('BLOCKED',
  'No per-run grade state; grade is fixed by the teacher profile',
  'Grade selection happens once in onboarding. Musaned never shows a grade-chosen/subject-empty intermediate state.'));
set('lesson-plan', '03-subject-selected', ...all('BLOCKED',
  'Subject is preset from the teacher profile',
  'The picker always renders the already-selected subject above the catalogue, so there is no separate subject-selected state to capture.'));
set('lesson-plan', '04-chapter-selected', ...all('BLOCKED', 'No chapter selection state', chapterGap));
set('lesson-plan', '05-configured', 'HIGH', 'PARTIAL', 'HIGH', 'HIGH',
  'Single lesson selected', '05-configured',
  'Lesson-plan mode enforces one lesson, matching TeachPad; selected-tile styling and shell geometry differ.');
set('lesson-plan', '06-customize', 'HIGH', 'PARTIAL', 'HIGH', 'HIGH',
  'Step 2 lesson-plan configuration', '06-customize',
  'Objectives, components and duration exist, but control ordering, labels and option sets differ from TeachPad.');
set('lesson-plan', '07-ready-to-generate', 'HIGH', 'PARTIAL', 'HIGH', 'HIGH',
  'Readiness panel ready plus enabled generate action', '07-ready-to-generate',
  'Musaned uses an explicit readiness panel and Arabic status line instead of TeachPad\'s "You\'re all set" summary card.');
set('lesson-plan', '08-generating', 'HIGH', 'PARTIAL', 'HIGH', 'HIGH',
  'RTL generation card with illustration, status and three pulsing dots', '08-generating',
  'Musaned has its own illustration and Arabic request-driven status; the TeachPad robot illustration and dark theme are not reproduced.');
set('lesson-plan', '09-result', 'HIGH', 'PARTIAL', 'HIGH', 'HIGH',
  'Continuous lesson-plan document in the shared workspace', '09-result',
  'Musaned adds workspace chrome, a source tab and document state chrome. At 893 px the workspace header chips overlap the save/export buttons.');
set('lesson-plan', '10-feedback-modal', ...all('UNSUPPORTED',
  'No feedback control on any Musaned document surface',
  'Musaned has no generation-feedback entry point, so no modal can be opened.'));
set('lesson-plan', '11-editor', 'HIGH', 'PARTIAL', 'HIGH', 'HIGH',
  'In-place section editing after enabling edit tools', '11-editor',
  'Musaned gates editing behind the "إظهار أدوات التحرير" toggle; TeachPad exposes the edit affordance directly on the document.');
set('lesson-plan', '12-share-dialog', ...all('UNSUPPORTED',
  'No share or publish action on lesson-plan documents',
  'Public link sharing does not exist in Musaned; the approved print/PDF path is the only distribution route.'));
set('lesson-plan', '13-pdf-downloaded', 'PARTIAL', 'PARTIAL', 'HIGH', 'HIGH',
  'Approved A4 print preview, browser Save as PDF', '13-pdf-downloaded',
  'Musaned produces the PDF through the browser print dialog after approval instead of an in-app download with a progress toast.');

// ---------- Worksheet ----------
set('worksheet', '01-input', 'HIGH', 'PARTIAL', 'HIGH', 'HIGH',
  'Content picker at /app/create/worksheet', '01-input',
  'Musaned is Arabic RTL on a light shell with no trial banner; the TeachPad capture is English on a dark shell. Grade and subject start pre-selected.');
set('worksheet', '02-grade-selected', ...all('BLOCKED',
  'No per-run grade state; grade is fixed by the teacher profile',
  'Grade selection is handled in onboarding. Musaned never shows the grade-chosen/subject-empty intermediate state.'));
set('worksheet', '03-subject-selected', ...all('BLOCKED',
  'Subject is preset from the teacher profile',
  'The subject tile and its catalogue render together on load, so no distinct subject-selected state exists.'));
set('worksheet', '04-chapter-selected', ...all('BLOCKED', 'No chapter selection state', chapterGap));
set('worksheet', '06-customize', 'HIGH', 'PARTIAL', 'HIGH', 'HIGH',
  'Step 2 worksheet configuration', '06-customize',
  'Question-type rows, marks, duration and difficulty exist, but the option set and layout differ from TeachPad.');
set('worksheet', '07-minimal-config', 'HIGH', 'PARTIAL', 'HIGH', 'HIGH',
  'Minimum configuration with optional question types off', '07-minimal-config',
  'Musaned keeps its own row toggles and live question total; TeachPad\'s minimal configuration layout is not reproduced.');
set('worksheet', '08-generating', 'HIGH', 'PARTIAL', 'HIGH', 'HIGH',
  'Single Arabic status card with pulsing dots', '08-generating',
  'TeachPad has a separate dark-themed robot stage; Musaned shows one light Arabic card with its own illustration.');
set('worksheet', '09-writing-questions', ...all('UNSUPPORTED',
  'No second loading phase',
  'Musaned exposes one preparation status and no separate "writing questions" phase, so the transition cannot be observed.'));
set('worksheet', '10-result', 'HIGH', 'PARTIAL', 'HIGH', 'HIGH',
  'Document workspace with the student copy', '10-result',
  'Musaned surrounds the A4 page with view controls and document state chrome; workspace header chips overlap at 893 px.');
set('worksheet', '11-answer-key', 'HIGH', 'PARTIAL', 'HIGH', 'HIGH',
  'Answer-key print version', '11-answer-key',
  'Content is generated from the Palestinian curriculum rather than TeachPad\'s backend, so wording and layout differ.');
set('worksheet', '12-marking-scheme', 'HIGH', 'PARTIAL', 'HIGH', 'HIGH',
  'Marking-scheme print version', '12-marking-scheme',
  'The rubric is Musaned-generated and visually distinct from TeachPad\'s marking scheme.');
set('worksheet', '13-feedback-modal', ...all('UNSUPPORTED',
  'No feedback control on the worksheet surface',
  'Musaned has no worksheet feedback dialog, so the state cannot be opened.'));
set('worksheet', '14-marking-scheme', 'HIGH', 'PARTIAL', 'HIGH', 'HIGH',
  'Marking-scheme print version (repeat of state 12)', '14-marking-scheme',
  'The TeachPad capture repeats the marking-scheme state; the same Musaned state is recorded twice for one-to-one parity.');
set('worksheet', '15-share-dialog', ...all('UNSUPPORTED',
  'No share dialog on worksheets',
  'Worksheet sharing and publishing are absent; only a review-gated browser print path exists.'));
set('worksheet', '16-pdf-downloaded', 'PARTIAL', 'PARTIAL', 'HIGH', 'HIGH',
  'Approved print preview plus browser PDF', '16-pdf-downloaded',
  'Musaned has no in-page download toast or file card; the PDF is produced by the browser after approval.');

// ---------- Presentation ----------
set('presentation', '01-input', 'PARTIAL', 'PARTIAL', 'HIGH', 'HIGH',
  'Preview-only flow at /app/create/presentation', '01-input',
  'Preview-only tool with a visible unavailable banner. Musaned renders a light Arabic shell; TeachPad rendered a dark English shell.');
set('presentation', '02-grade-selected', 'PARTIAL', 'PARTIAL', 'HIGH', 'HIGH',
  'Grade/path chosen inside the preview picker', '02-grade-selected',
  'The picker reveals the subject slot after the grade/path choice, matching TeachPad\'s staging, but the options and styling differ.');
set('presentation', '03-subject-selected', 'PARTIAL', 'PARTIAL', 'HIGH', 'HIGH',
  'Subject chosen; book card revealed', '03-subject-selected',
  'Subject selection reveals the book card, but Musaned then lists every unit at once.');
set('presentation', '04-chapter-selected', 'PARTIAL', 'PARTIAL', 'HIGH', 'HIGH',
  'Book selected; full unit and lesson list', '04-book-selected',
  'The nearest state is book selection: Musaned has no chapter step, so the book-selected screenshot stands in for the chapter-selected state.');
set('presentation', '05-topic', 'PARTIAL', 'PARTIAL', 'HIGH', 'HIGH',
  'Topic field filled in the preview', '05-topic',
  'The topic field accepts text, but no lesson tile can be selected, so the flow stops before step 2.');
set('presentation', '06-customize', ...all('BLOCKED', 'Step 2 unreachable', needLessonGap));
set('presentation', '07-minimal-settings', ...all('BLOCKED', 'Step 2 unreachable', needLessonGap));
set('presentation', '08-content-options', ...all('BLOCKED', 'Step 2 unreachable', needLessonGap));
set('presentation', '09-theme-selected', ...all('BLOCKED', 'Step 3 unreachable', needLessonGap));
set('presentation', '10-generating', ...all('UNSUPPORTED',
  'Generate action is disabled and no generation path exists',
  'The presentation tool is preview-only; no generating state can be produced.'));
set('presentation', '11-writing-slides', ...all('UNSUPPORTED',
  'No slide-writing phase',
  'Musaned has no slide composition stage.'));
set('presentation', '12-result', 'PARTIAL', 'PARTIAL', 'HIGH', 'HIGH',
  'Fixed sample deck preview', '12-result',
  'The preview is a demonstration deck with fixed content, not a generated result; it is not built from the selected lesson or topic.');
set('presentation', '13-slide-2', 'PARTIAL', 'PARTIAL', 'HIGH', 'HIGH',
  'Second sample slide in the preview', '13-slide-2',
  'Slide navigation works on fixed sample data only.');
set('presentation', '14-feedback-modal', ...all('UNSUPPORTED',
  'No feedback control in the preview',
  'The presentation surface has no feedback entry point.'));
set('presentation', '15-editor', 'PARTIAL', 'PARTIAL', 'HIGH', 'HIGH',
  'Slide editing mode in the preview', '15-editor',
  'Edits are local and temporary; there is no document, version history or save.');
set('presentation', '16-edit-slide-content', 'PARTIAL', 'PARTIAL', 'HIGH', 'HIGH',
  'Slide title edited in the preview', '16-edit-slide-content',
  'Edited values are discarded on leaving the preview and never persist.');
set('presentation', '17-share-dialog', 'PARTIAL', 'PARTIAL', 'HIGH', 'HIGH',
  'Share dialog that declares publishing unavailable', '17-share-dialog',
  'Dialog parity only: Musaned explains that publishing and link creation are unavailable and disables the action.');
set('presentation', '18-pdf-export-attempt', 'UNSUPPORTED', 'UNSUPPORTED', 'UNSUPPORTED', 'UNSUPPORTED',
  'PDF export control present but disabled', '18-pdf-export-attempt',
  'Export is not implemented; the control is visible and disabled, so no export attempt can occur.');

// ---------- Notes ----------
set('notes', '01-input', 'PARTIAL', 'PARTIAL', 'HIGH', 'HIGH',
  'Preview-only flow at /app/create/notes', '01-input',
  'Preview-only tool with a visible unavailable banner. Musaned renders a light Arabic shell; TeachPad rendered a dark English shell.');
set('notes', '02-grade-selected', 'PARTIAL', 'PARTIAL', 'HIGH', 'HIGH',
  'Grade/path chosen inside the preview picker', '02-grade-selected',
  'The subject slot appears after the grade/path choice, matching TeachPad\'s staging.');
set('notes', '03-subject-selected', 'PARTIAL', 'PARTIAL', 'HIGH', 'HIGH',
  'Subject chosen; book card revealed', '03-subject-selected',
  'Subject selection reveals the book card, but every unit is listed at once.');
set('notes', '04-chapter-selected', 'PARTIAL', 'PARTIAL', 'HIGH', 'HIGH',
  'Book selected; full unit and lesson list', '04-book-selected',
  'Book selection is the nearest state; Musaned has no chapter step.');
set('notes', '05-topic', 'PARTIAL', 'PARTIAL', 'HIGH', 'HIGH',
  'Topic field filled in the preview', '05-topic',
  'Topic text is accepted, but no lesson can be selected, so the flow stops before step 2.');
set('notes', '06-config', ...all('BLOCKED', 'Step 2 unreachable', needLessonGap));
set('notes', '07-style-selected', ...all('BLOCKED', 'Step 2 unreachable', needLessonGap));
set('notes', '08-generating', ...all('UNSUPPORTED', 'Generate action disabled', 'The notes tool is preview-only; no generation path exists.'));
set('notes', '09-generating-progress', ...all('UNSUPPORTED', 'No progress state', 'No generation is possible, so no progress state exists.'));
set('notes', '10-result', ...all('UNSUPPORTED', 'No notes output surface', 'Musaned has no summary document or viewer.'));
set('notes', '11-share-dialog', ...all('UNSUPPORTED', 'No share action', 'No share dialog exists for notes.'));
set('notes', '12-pdf-print-ready', ...all('UNSUPPORTED', 'No print view', 'There is no summary document to print.'));
set('notes', '13-handwritten-view', ...all('UNSUPPORTED', 'No handwritten view', 'Handwritten rendering is not implemented.'));
set('notes', '14-feedback-dialog', ...all('UNSUPPORTED', 'No feedback control', 'No feedback entry point exists on the notes surface.'));

// ---------- Classroom Activity ----------
set('classroom-activity', '01-input', 'PARTIAL', 'PARTIAL', 'HIGH', 'HIGH',
  'Preview-only flow at /app/create/activity', '01-input',
  'Preview-only tool with a visible unavailable banner. Musaned renders a light Arabic shell; TeachPad rendered a dark English shell.');
set('classroom-activity', '02-grade-selected', 'PARTIAL', 'PARTIAL', 'HIGH', 'HIGH',
  'Grade/path chosen inside the preview picker', '02-grade-selected',
  'The subject slot appears after the grade/path choice, matching TeachPad\'s staging.');
set('classroom-activity', '03-subject-selected', 'PARTIAL', 'PARTIAL', 'HIGH', 'HIGH',
  'Subject chosen; book card revealed', '03-subject-selected',
  'Subject selection reveals the book card, but every unit is listed at once.');
set('classroom-activity', '04-chapter-selected', 'PARTIAL', 'PARTIAL', 'HIGH', 'HIGH',
  'Book selected; full unit and lesson list', '04-book-selected',
  'Book selection is the nearest state; Musaned has no chapter step.');
set('classroom-activity', '05-topic', 'PARTIAL', 'PARTIAL', 'HIGH', 'HIGH',
  'Topic field filled in the preview', '05-topic',
  'Topic text is accepted, but no lesson can be selected, so the flow stops before step 2.');
set('classroom-activity', '06-config', ...all('BLOCKED', 'Step 2 unreachable', needLessonGap));
set('classroom-activity', '07-config-selected', ...all('BLOCKED', 'Step 2 unreachable', needLessonGap));
set('classroom-activity', '08-generating', ...all('UNSUPPORTED', 'Generate action disabled', 'The activity tool is preview-only; no generation path exists.'));
set('classroom-activity', '09-generating-progress', ...all('UNSUPPORTED', 'No progress state', 'No generation is possible, so no progress state exists.'));
set('classroom-activity', '10-result', ...all('UNSUPPORTED', 'No activity output surface', 'Musaned has no activity document or viewer.'));
set('classroom-activity', '11-share-dialog', ...all('UNSUPPORTED', 'No share action', 'No share dialog exists for activities.'));
set('classroom-activity', '12-pdf-print-ready', ...all('UNSUPPORTED', 'No print view', 'There is no activity document to print.'));
set('classroom-activity', '13-feedback-dialog', ...all('UNSUPPORTED', 'No feedback control', 'No feedback entry point exists on the activity surface.'));

// ---------- Writing Assistant ----------
set('writing-assistant', '01-input', 'HIGH', 'PARTIAL', 'HIGH', 'HIGH',
  'Writing preview home with workflow cards', '01-input',
  'Musaned is Arabic RTL and light; TeachPad listed six English workflows while Musaned exposes its own workflow set and legal-review note.');
set('writing-assistant', '02-parent-communication', 'HIGH', 'PARTIAL', 'HIGH', 'HIGH',
  'Parent-communication workflow form', '02-parent-communication',
  'Field set and copy are Musaned-specific; TeachPad\'s form inputs are not reproduced one-to-one.');
set('writing-assistant', '03-message-input', 'HIGH', 'PARTIAL', 'HIGH', 'HIGH',
  'Teacher-provided details entered', '03-message-input',
  'Input works and stays local; there is no provider call.');
set('writing-assistant', '04-generating', 'UNSUPPORTED', 'UNSUPPORTED', 'UNSUPPORTED', 'UNSUPPORTED',
  'Generate Output disabled', '04-generating',
  'Generation is unimplemented, so no generating state exists; the disabled action is recorded instead.');
set('writing-assistant', '05-editor', 'PARTIAL', 'PARTIAL', 'HIGH', 'HIGH',
  'Manual document editor', '05-editor',
  'Musaned offers a hand-written editor instead of an editor over generated text, and AI refinement controls are disabled.');
set('writing-assistant', '06-pdf-download', 'PARTIAL', 'PARTIAL', 'HIGH', 'HIGH',
  'Print/PDF of teacher-authored text', '06-pdf-download',
  'Only manual text can be printed; there is no generated document, download toast or file card.');

// ---------- Shared ----------
set('shared', '00-tools', 'HIGH', 'PARTIAL', 'HIGH', 'HIGH',
  'Musaned tool catalogue at /app?view=tools', '00-tools',
  'Musaned lists its own tool set with Arabic labels; the TeachPad catalogue cards, dark theme and empty-slot treatment differ.');
set('shared', '01-more-menu', 'HIGH', 'PARTIAL', 'HIGH', 'HIGH',
  'Mobile More dialog', '01-more-menu',
  'Musaned exposes its own secondary destinations rather than TeachPad\'s menu items.');

// ---------- Assemble ----------
const rows = [];
const problems = [];
for (const tool of order) {
  for (const step of steps[tool]) {
    const key = `${tool}/${step}`;
    const a = A[key];
    if (!a) { problems.push(`missing assessment: ${key}`); continue; }
    const teachpadDir = `${TP}/${tools[tool].teachpad}/${step}`;
    const teachpadViewport = `${teachpadDir}/viewport.png`;
    const teachpadFull = `${teachpadDir}/full-page.png`;
    if (!existsSync(join(ROOT, teachpadViewport))) problems.push(`TeachPad evidence missing: ${teachpadViewport}`);
    const shotDir = a.screenshotStep ? `${STATES}/${tool}/${a.screenshotStep}` : null;
    const screenshot = shotDir && existsSync(join(ROOT, shotDir, 'viewport.png')) ? `${shotDir}/viewport.png` : null;
    const metaPath = shotDir && existsSync(join(ROOT, shotDir, 'meta.json')) ? `${shotDir}/meta.json` : null;
    if (['HIGH', 'PARTIAL'].includes(a.functional) && !screenshot) problems.push(`assessed state without screenshot: ${key}`);
    if (a.screenshotStep && !screenshot) problems.push(`declared screenshot missing: ${key} -> ${a.screenshotStep}`);
    let meta = null;
    if (metaPath) { try { meta = JSON.parse(readFileSync(join(ROOT, metaPath), 'utf8')); } catch { problems.push(`unreadable meta: ${metaPath}`); } }
    rows.push({ tool, toolLabel: tools[tool].label, step, ...a, teachpadViewport, teachpadFull, screenshot, metaPath,
      route: meta?.route ?? null, overflow: meta?.overflow ?? null, dir: meta?.dir ?? null, lang: meta?.lang ?? null });
  }
}

if (rows.length !== 81) problems.push(`expected 81 states, assembled ${rows.length}`);
const totals = { HIGH: 0, PARTIAL: 0, BLOCKED: 0, UNSUPPORTED: 0 };
for (const row of rows) totals[row.functional]++;

const byTool = {};
for (const row of rows) {
  byTool[row.tool] ??= { label: row.toolLabel, captured: 0, functional: { HIGH: 0, PARTIAL: 0, BLOCKED: 0, UNSUPPORTED: 0 }, visual: { HIGH: 0, PARTIAL: 0, BLOCKED: 0, UNSUPPORTED: 0 } };
  byTool[row.tool].captured++;
  byTool[row.tool].functional[row.functional]++;
  byTool[row.tool].visual[row.visual]++;
}

const screenshots = rows.filter(r => r.screenshot).length;
const manifest = {
  generatedAt: new Date().toISOString(),
  viewport: { width: 893, height: 648, dpr: 2 },
  sourceInventory: `${TP}/FLOW_INVENTORY.md`,
  sourceViewport: { width: 893, height: 648, dpr: 2 },
  states: rows,
  totals: { functional: totals, byTool },
  screenshots,
  problems,
};

mkdirSync(join(ROOT, BASE), { recursive: true });
writeFileSync(join(ROOT, BASE, 'MANIFEST.json'), JSON.stringify(manifest, null, 2) + '\n');

const path = (route) => {
  try { return new URL(route).pathname; } catch { return route; }
};
const tpLink = (r) => `../../teachpad/fresh-account/${r.teachpadViewport.slice(TP.length + 1)}`;
const where = (r) => r.route ? `\`${path(r.route)}\` — ${r.musanedState}` : r.musanedState;
const statusRow = (r) => `| ${r.toolLabel} | ${r.step} | [TeachPad](${tpLink(r)}) | ${where(r)} | ${r.screenshot ? `[screenshot](${r.screenshot.replace(STATES + '/', 'states/')})` : '—'} | ${r.functional} | ${r.visual} | ${r.rtl} | ${r.localization} | ${r.gap} |`;

const md = `# Fresh-account same-viewport comparisons

Same-viewport Musaned evidence for every captured TeachPad state.

- TeachPad source: [\`reference/teachpad/fresh-account/FLOW_INVENTORY.md\`](../../teachpad/fresh-account/FLOW_INVENTORY.md) — **81 states** plus one catalog-check row that is outside the 81.
- Viewport: **893 × 648 CSS px at deviceScaleFactor 2** for both sides (\`viewport.png\` = 1786 × 1296).
- Musaned captures: [\`states/\`](states/) produced by \`tests/e2e/fresh-account-fidelity.spec.ts\` against the deterministic Grade 11 fixture server, locale \`ar-PS\`, timezone \`Asia/Hebron\`, light theme.
- Manifest: [\`MANIFEST.json\`](MANIFEST.json).
- Screenshots on disk: **${screenshots} of ${rows.length}** states.

Statuses are recorded per dimension. \`HIGH\` is only assigned when the same-viewport Musaned screenshot exists on disk. \`PARTIAL\` means the state was reached but differs functionally or visually, and its screenshot is linked. \`BLOCKED\` means the state or transition does not exist in Musaned, so no screenshot is claimed. \`UNSUPPORTED\` means the workflow itself is absent.

| Tool | Step | TeachPad evidence | Musaned route/state | Screenshot | Functional | Visual | RTL | Palestinian localization | Exact gap |
|---|---|---|---|---|---|---|---|---|---|
${rows.map(statusRow).join('\n')}

## Totals

| Functional status | States |
|---|---:|
| HIGH | ${totals.HIGH} |
| PARTIAL | ${totals.PARTIAL} |
| BLOCKED | ${totals.BLOCKED} |
| UNSUPPORTED | ${totals.UNSUPPORTED} |
| **Total** | **${rows.length}** |

| Tool | States | HIGH | PARTIAL | BLOCKED | UNSUPPORTED |
|---|---:|---:|---:|---:|---:|
${order.map((tool) => { const t = byTool[tool]; return `| ${t.label} | ${t.captured} | ${t.functional.HIGH} | ${t.functional.PARTIAL} | ${t.functional.BLOCKED} | ${t.functional.UNSUPPORTED} |`; }).join('\n')}

## Related evidence

- Wider desktop layouts (1440px, light and dark) remain in [the comparison gallery](../ai-tool-comparisons/index.html).
- The earlier worksheet result/editor pass (loading, result, answer key, marking scheme, edit, approval, print) remains in [worksheet/result-editor](worksheet/result-editor/README.md).
- The earlier lesson-plan result/editor pass remains in [lesson-plan/result-editor](lesson-plan/result-editor/README.md).

## Supplementary captures

Two Musaned captures support claims that have no numbered TeachPad state of their own, so they are not attached to a row above:

- [worksheet/04-lesson-selected](states/worksheet/04-lesson-selected/viewport.png) — lesson selection inside the worksheet catalogue, the evidence behind the "Lesson(s)" row.
- [worksheet/11-editor](states/worksheet/11-editor/viewport.png) — inline question editing with a persisted draft version, the evidence behind the worksheet "Save / finalize" row.

## Evidence rules

- A state is only listed with a screenshot when the Musaned surface that corresponds to it was actually reached and captured at 893 × 648 @2.
- The intermediate TeachPad states that Musaned does not have (per-run grade selection, chapter selection, a second generation phase, feedback, public sharing, generated presentation output) are recorded as \`BLOCKED\` or \`UNSUPPORTED\` with no screenshot.
- Preview-only tools (presentation, notes, classroom activity) stop at the content picker: every lesson tile is disabled because the demo catalogue marks the lessons without a prepared source, so \`التالي\` never enables. Their step 2/3 states are \`BLOCKED\`, not simulated.
- Theme, language and shell differences are recorded as visual gaps, not as missing states: the TeachPad fresh capture is English on a dark shell, Musaned is Arabic RTL on a light shell.
- RTL is assessed from \`document.documentElement.dir\` and the computed body direction in each \`meta.json\`.
- Palestinian localization is assessed from the visible Arabic copy and the Palestinian curriculum index in the captured surface.

${problems.length ? `## Assembly warnings\n\n${problems.map((p) => `- ${p}`).join('\n')}` : '## Assembly checks\n\nAll 81 states have an assessment. Every HIGH and PARTIAL state has a same-viewport screenshot, and every declared screenshot exists.'}
`;
writeFileSync(join(ROOT, BASE, 'README.md'), md);

writeFileSync(join(ROOT, STATES, 'README.md'), `# Musaned state captures

Each folder is \`<tool>/<step>/\` and contains:

- \`viewport.png\` — 893 × 648 CSS px at deviceScaleFactor 2 (1786 × 1296), the canonical same-viewport evidence.
- \`full-page.png\` — same viewport width, full document height.
- \`meta.json\` — route, document direction and language, overflow check, curriculum detection and captured timestamp.
- \`print-media.png\` / \`*.pdf\` where the state is a print or PDF state.

Captured by \`tests/e2e/fresh-account-fidelity.spec.ts\` via \`playwright.fresh-fidelity.config.ts\`.
`);

console.log(JSON.stringify({ states: rows.length, screenshots, totals, byTool, problems }, null, 2));
if (problems.length) process.exitCode = 1;
