// Internal tool-page flows ("pages inside each tool").
//
// Every generator form on TeachPad shares one stepper:
//   step 1  form   — class / subject / book / chapter / topic [+ options]
//   step 2  custom — objectives, component toggles, generate
//   step 3  (only on some tools)
//
// The steps below are driven through the app's stable `data-tool-action`
// contract, which every captured form already exposes. A state is one screen:
// it is captured after the listed actions have settled.

const CLASS_ID = "7"; // first class with a full subject list in the source catalog
const SUBJECT = "Mathematics";

const selectClass = { action: "class", classId: CLASS_ID };
const selectSubject = { action: "subject", subject: SUBJECT };

// Shared step-1 sequence. A tool may override or trim it.
const formSteps = [
  { id: "01-empty", actions: [] },
  { id: "02-class", actions: [selectClass] },
  { id: "03-subject", actions: [selectSubject] },
  { id: "04-book", actions: [{ action: "book" }] },
  { id: "05-chapter", actions: [{ action: "chapter" }] },
  {
    id: "06-filled",
    actions: [{ action: "topic", value: "Rational Numbers" }],
  },
];

const stepNext = { id: "07-customize", actions: [{ action: "next" }] };

export const toolFlows = Object.freeze([
  {
    id: "lesson_plan",
    source: "/dashboard/lesson-plans/new",
    local: "/app/create/lesson-plan",
    localPage: ["selector", "config"],
    states: [
      ...formSteps,
      {
        id: "06b-options",
        actions: [
          { action: "duration", text: "60 min" },
          { action: "style", text: "Activity Based" },
        ],
      },
      stepNext,
    ],
  },
  {
    id: "worksheet",
    source: "/dashboard/worksheets/new",
    local: "/app/create/worksheet",
    localPage: ["selector", "config"],
    states: [
      ...formSteps,
      {
        id: "06b-options",
        actions: [{ action: "language", value: "Hindi" }],
      },
      stepNext,
    ],
  },
  {
    id: "presentation",
    source: "/dashboard/presentation-generator",
    local: "/app/create/presentation",
    localPage: ["future"],
    states: [...formSteps, stepNext],
  },
  {
    id: "notes",
    source: "/dashboard/notes-generator",
    local: "/app/create/notes",
    localPage: ["future"],
    states: [...formSteps, stepNext],
  },
  {
    id: "activity",
    source: "/dashboard/activity-generator",
    local: "/app/create/activity",
    localPage: ["future"],
    states: [...formSteps, stepNext],
  },
  {
    id: "writing",
    source: "/dashboard/writing-assistant",
    local: "/app/create/writing",
    localPage: ["future"],
    states: [
      { id: "01-empty", actions: [] },
      { id: "02-workflow", actions: [{ action: "workflow", index: 1 }] },
    ],
  },
]);

/** Resolves one recipe action into a Playwright locator inside the page. */
export function actionLocator(page, step) {
  switch (step.action) {
    case "class":
      return page
        .locator('[data-tool-action="class_select"]', { hasText: new RegExp(`^${step.classId}$`) })
        .first();
    case "subject":
      return page
        .locator('[data-tool-action="subject_select"]', { hasText: new RegExp(`^${step.subject}$`) })
        .first();
    case "book":
      return page.locator('[data-tool-action="book_select"]').first();
    case "chapter":
      // Lesson-plan books expose `chapter_select`; worksheet books expose
      // `chapters_toggle` chips for the same step.
      return page
        .locator('[data-tool-action="chapter_select"], [data-tool-action="chapters_toggle"]')
        .first();
    case "duration":
      return page.locator('[data-tool-action="duration_change"]', { hasText: step.text }).first();
    case "style":
      return page.locator('[data-tool-action="teaching_style_change"]', { hasText: step.text }).first();
    case "language":
      return page.locator('[data-tool-action="language_change"]').first();
    case "topic":
      return page.locator('input[placeholder*="Topic" i], input[placeholder*="Focus" i]').first();
    case "next":
      return page.locator('[data-tool-action="step_next"]').first();
    case "workflow":
      return page.locator('[data-tool-action="workflow_select"]').nth(step.index ?? 0);
    default:
      throw new Error(`Unknown flow action: ${step.action}`);
  }
}

export function stateKey(toolId, stateId) {
  return `source/${toolId}/${stateId}`;
}
