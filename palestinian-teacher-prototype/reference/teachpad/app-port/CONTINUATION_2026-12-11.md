# Internal app port continuation — 11 December 2026

Landing is excluded. Its existing SHA-256 locks pass. No provider calls, database migrations, curriculum imports, original payment actions, or original generator calls were made.

## Corrected evidence

`local-full-2026-12-11` captures the Palestinian app; it is not TeachPad source. Its 42 successful capture records do not prove 42 distinct source-equivalent screens. Earlier view URLs were corrupted by a second `?`, and several tool/editor aliases pointed to unrelated reference pages. Those records remain historical captures, not fidelity certification.

The verified section reference used here is `capture-runs/source-full-2026-12-10` (`target=source`, host `teachpad.in`). Dashboard, tools, login and assistant also retain the original `live` reference. The dedicated source session was verified as working during this continuation. Section HTML and stylesheet hashes are in `section-source-manifest.json` and `section-css-manifest.json`.

The capture runner now checks the actual local page state, rejects source redirects, preserves existing query strings, applies the request guard to both targets and rejects swapped reference roles. Candidate preparation rejects local captures as source. Exam/monthly have `NO_SOURCE_EQUIVALENT`; previews have `PREVIEW_ONLY`. Completing a capture run never sets `fullFidelityProven=true`.

## Applied pages

| Surface | Applied source structure | Own application behavior |
|---|---|---|
| App shell / menu | Original header, toolbar, desktop rail and mobile navigation; nine sections | Arabic, RTL, account, theme and sound preference; reserved rail clearance |
| Dashboard | Original greeting, aura/search, statistics, recent and quick cards | Existing account counts, artifact actions, curriculum entry |
| Tools | Original six identities, SVGs, artwork, card gradients/sizes | Capability registry; own exam/monthly cards remain additional product capabilities |
| Recent / Saved | Original headers, filters, rows and empty surface | Existing query/type/scope filters, save, open/history and artifact actions |
| Books | Original header/artwork, native filters, grid and card structure | Canonical Palestinian catalog/resolver, teacher scopes and authenticated covers |
| Settings | Original six-card structure and surfaces | Real account/preferences dialogs; original display panel with working theme/sidebar/sound controls; unsupported security/referral integrations labelled |
| Billing | Original header, plan card and status surfaces | Own plan prices/quotas, current subscription and existing checkout handlers |
| Workshops | Original header and source empty-state surface | Information-only, `WORKSHOPS_NOT_IMPLEMENTED`; no registration feature added |
| Presentation / Notes / Activity / Writing | Original captured entry form/card DOM, CSS and artwork | Arabic; explicit disabled previews, `TOOL_NOT_IMPLEMENTED`; no generator enabled |
| Login / Assistant | Existing source frame/controls retained | Existing authentication state machine; assistant remains a local preview |

DOM-to-React conversion is handled by `Source.tsx`. The extracted fragments preserve original wrappers/classes. Text, account/catalog/artifact/plan values and actions are bound explicitly. Original artwork bytes remain WebP/SVG/PNG; no JPEG conversion or flattening. Supplemental CSS copies 425 missing original rules from three captured stylesheets, preserving declarations and numeric values. Small RTL rules mirror source arrows and the tool-header artwork anchor.

## Verification

- TypeScript typecheck and lint: pass.
- Frontend Vite build: pass (existing large-chunk advisory).
- App Playwright suite: all 19 active tests pass. Focused Display and tool-preview checks are repeated after waiting for the original theme transitions to settle.
- Chrome extension tests: six passed, including real unpacked-extension capture/export in bundled Chromium.
- Direct routes and section overflow checks at 390, 412, 768, 1024 and 1440 in light and dark.
- Source dashboard/tool card computed surface and geometry comparisons pass in matching themes.
- Canonical mock worksheet still reaches editor/save/approval controls.
- Settings opens existing account dialog; unsupported integrations are explicit.
- All four preview routes resolve to `future`, load original artwork without broken images, disable generation and make no provider requests.
- Source stylesheet declarations and HTML hashes checked; landing hashes unchanged.

Screenshots are in this directory. `continuation-comparison.html` provides 28 same-theme source/local pairs for visual review. This is not a universal pixel-diff or interaction-parity claim.

## Remaining work and dependencies for complete parity

The available captures do not contain every opened menu/modal, later wizard step, textbook detail, document editor or generated-output state. Those states cannot be reconstructed *exactly* from a screenshot of their entry page. Supported Palestinian selector/configuration/editor/review screens continue using their canonical product contracts inside the source shell; they are not claimed as exact TeachPad forms. Fresh authenticated captures of Display, Teaching Preferences, Security and Profile in both themes are stored in `capture-runs/source-settings-2026-12-11`. Display is now applied, including working theme, sidebar-style and original sound controls. Profile/preferences dialog interiors still retain the real application implementation and require further source binding.

Four source generators have no implemented canonical generation contracts and workshops has no registration integration. Their visual previews/information state must remain explicit rather than pretending to work. Original source subscription/account/payment data is never substituted into this app.

Further exactness requires authenticated captures of the missing states, then action/data bindings and matched-theme comparisons. The packaged Chrome extension can capture those manually opened states from the user's signed-in browser. No claim of 100% completion is made for this dependency.
