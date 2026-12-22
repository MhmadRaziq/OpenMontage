# Public TeachPad page port

Home (`/`, `/landing`) stays unchanged. Thirteen separate public routes now load their downloaded HTML hierarchy and exact original stylesheets. Original assets retain their formats. The internal app is not used to render these public routes.

Routes: `/school-excellence`, `/ai-tools`, `/lesson-plan-generator`, `/worksheet-generator`, `/presentation-generator`, `/notes-generator`, `/classroom-activity-generator`, `/pricing`, `/academy`, `/contact`, `/privacy`, `/terms`, `/refund`.

Arabic copy and RTL/font corrections are isolated in `src/features/public-pages`. School Excellence retains its five source panels, original PNG artwork, colors and original animation values. The tools showcase uses the six original tool definitions and the source scroll/pin formula. The source Framer Motion runtime drives reveal animations. No foreign analytics, account actions, payment flows, registration submissions or Calendly integration executes.

Product-specific content is explicit: notes/presentation/activity/writing generation is unavailable; workshops registration is disabled; the School Excellence programme is a proposal; public prices/limits are not copied from TeachPad; legal pages retain the original article template with the project's existing unpublished-policy status. These content adaptations deliberately do not reproduce TeachPad's commercial promises or Indian legal identity.

## Evidence and outstanding work

- Typecheck, lint and Vite build pass.
- First browser run: 11 passed, 7 failed. School Excellence passed five widths and both themes, as did Academy, Contact and legal pages. Interaction/source-hierarchy checks passed.
- The seven failures reported missing downloaded images. Five missing paths now use exact source assets already present in the project. Two original presentation illustrations are still absent (`missing-assets.json`). No substitute illustrations were invented.
- Arabic visible-copy inventory has zero untranslated entries. Stylesheets are copied byte-for-byte.
- Further browser verification and remote asset retrieval are blocked by automatic approval review: its usage limit was reached. The failure was not an unsafe-action determination. No bypass was attempted.
- Do not claim the public-page port is complete or universally pixel-identical until those two assets and the final browser matrix are verified.

## User-reported app billing regression

During this task the user supplied `/app` billing screenshots showing every benefit squeezed into the checkmark area. The source row was extracted correctly: `li > span(icon) + text`. The adapter incorrectly replaced every span with the full benefit label. `bindPlanBenefit` now replaces only the text node and leaves the original 20px SVG icon intact. Plan cards also receive unique IDs. A pure contract regression test passes; a browser geometry regression test was added but cannot be run while approval review is unavailable. Real plan values, quota and checkout contracts are preserved. The beta notice no longer exposes internal model names.

Home hashes remain protected. Other shared app files observed changing outside these public-page edits were preserved (`observed-app-drift.json`); they were not reset. The billing correction is an explicitly authorized exception, recorded separately.

Provider calls: 0.
