# TeachPad UI capture and port evidence

The Manifest V3 extension captures an already signed-in TeachPad tab in your Chrome profile. Playwright can perform the same bounded capture in an isolated browser using the existing dedicated capture session. Neither mode copies private server code or invokes generators.

## Install the extension

1. Open `chrome://extensions` in your own Chrome profile.
2. Enable Developer mode, choose **Load unpacked**, and select `tools/teachpad-forensic/extension` from this repository. Alternatively unzip `dist/musanid-teachpad-capture.zip` and select that directory.
3. Chrome will ask for debugger, tab and download access. Debugger is a powerful permission and Chrome shows an inspection banner while capture is active. The implementation restricts itself to `teachpad.in` internal app routes and localhost `/app` routes; it never reads cookies or local/session storage for export.
4. Sign in to TeachPad normally, click the extension icon, choose the signed-in tab, and select **Capture all sections**. Choose **Local Musanid app** to capture our application instead. Landing is excluded.
5. Default: 1440×1000, both themes, all nine navigation sections and six source tool forms (our two additional exam routes have no TeachPad source equivalent). Enter `390,412,768,1024,1440` for the complete viewport matrix. Exports are local ZIP files under Downloads → `musanid-ui-captures`.

The panel must stay open until the run finishes. Stop takes effect after the current capture. Each state has its own archive plus a run report. Failed, missing and unsupported routes are explicit. The extension only changes viewport/theme and navigation while inspecting; it does not click form-submit, payment, delete, account-save or Generate buttons. On completion the selected tab returns to its original URL and browser metrics are cleared. Theme preferences may follow the last theme captured.

## Contents

- Sanitized rendered HTML (scripts, entered input values and nonces removed).
- Actual stylesheet text via Chrome DevTools Protocol, including cross-origin and dynamically inserted sheets.
- Exact loaded static images, SVGs, WebP files, fonts and scripts; formats are preserved. API responses, request headers and session storage are not exported.
- Viewport and full-page PNG, computed layout/colors/gradients, CSS variables, font declarations and Web Animation keyframes/timing. Infinite animation iterations are represented as `"Infinity"`.
- Optional raw MHTML. This is disabled by default: it is a complete private browser snapshot and can include inline account data. Do not share or commit it.
- Asset status/size limits and stylesheet failures, so incomplete extraction cannot masquerade as complete.

The downloaded JS is reference material, not code to execute against our users. Cookies and authentication state stay in the browser. Captures can still contain visible personal or document information and must remain private. The capture and staging directories are gitignored.

## Playwright automation

```sh
npm run teachpad:sweep -- capture --target source --auth-state playwright/.auth/teachpad.json --widths 1440 --themes light,dark --output reference/teachpad/capture-runs/source
npm run teachpad:sweep -- capture --target local --base http://127.0.0.1:5173 --widths 1440 --themes light,dark --output reference/teachpad/capture-runs/local
npm run teachpad:sweep -- compare --source reference/teachpad/capture-runs/source --local reference/teachpad/capture-runs/local --output reference/teachpad/capture-runs/comparison
```

Use an existing dedicated Playwright auth-state file for source access; do not copy a primary Chrome profile or print credentials. If it expires, use the extension in the normally signed-in browser. For isolated local fixture verification use `--base http://127.0.0.1:5210 --fixture`; that is fixture evidence, not the real teacher's content coverage. `--no-assets` makes a smaller DOM/CSS/screenshot pass; `--mhtml` explicitly enables raw snapshots; `--sections books,recent,saved` selects a subset; `--no-tools` excludes generator forms.

The request guard rejects model endpoints, known generation/payment mutation endpoints and all non-read requests except TeachPad's observed normal authentication-refresh endpoint. Capture never auto-follows checkout or purchase routes. Ordinary page GETs and static resource loads remain enabled. No HAR containing request credentials is exported.

## Stage literal port candidates

```sh
python3 tools/teachpad-forensic/prepare-ports.py --source reference/teachpad/capture-runs/source --output reference/teachpad/port-candidates/source
```

This mechanically converts each captured main DOM to the existing `SourceNode` structure, copies original CSS/assets and emits a text/data binding inventory. Every interactive node is marked as requiring an application binding. It verifies the landing SHA locks and cannot write to `src`, `public` or any production path. It does not silently substitute source teacher data, Indian textbooks, original subscription prices, payment handlers or original provider routes into the Palestinian app.

**Capture, staging and application are separate states.** A staged tree is not a completed production port. The remaining sections must be bound to our own account, curriculum, artifact history, entitlement and canonical generation contracts, then verified in both themes at every target viewport. The comparison HTML puts original and local screenshots side by side and reports measured landmark differences. It deliberately never certifies “100%”: Arabic/RTL, source-data differences, hidden states and actual app behavior need explicit evidence.

## Nested states

The automatic inventory includes Home, Elif/assistant, AI Tools, Books, Workshops, Recent, Saved, Billing, Settings and the six source tool entry forms. It does not claim to have visited every textbook, generated output, popover, modal, tab, dropdown or editor state. Open those states manually and choose **Capture current state**. Do not click Generate or continue payment to manufacture evidence. Workshops uses an information-only page; four source generators use disabled source-form previews. Missing generation capabilities remain explicit; the extension does not create new product features to disguise those gaps.

## Verification

```sh
npm run test:teachpad-capture
npm run teachpad:extension:package
```

The browser test actually loads the unpacked extension in isolated bundled Chromium, attaches through `chrome.debugger`, downloads an archive and checks credential-value stripping and unchanged image bytes. Chrome/Edge no longer support the automated side-loading flags used by Playwright; use Playwright's bundled Chromium for that test. Manual Load unpacked in Chrome remains the user installation path.

Official API references: [Chrome debugger](https://developer.chrome.com/docs/extensions/reference/api/debugger), [Playwright extensions](https://playwright.dev/docs/chrome-extensions), [Chrome page capture](https://developer.chrome.com/docs/extensions/reference/api/pageCapture).

## Applied continuation (11 December 2026)

The actual app now binds source section layouts for Recent, Saved, Settings, Books and Billing, plus an information-only Workshops page. Four unsupported tool previews use captured form DOM. See `reference/teachpad/app-port/CONTINUATION_2026-12-11.md`. The completed `local-full-2026-12-11` run is a local comparison capture, **not TeachPad source**. The verified source run is `source-full-2026-12-10`. Source staging now rejects local runs; comparison rejects swapped roles; local Playwright captures assert the rendered page state before saving. Completed capture jobs alone never prove visual fidelity.
