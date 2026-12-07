# TeachPad Playwright Forensic Recorder

A drop-in, local-only forensic UI capture tool for a Playwright project. It is designed for **manual exploration of pages/states you can normally access** while saving enough evidence to reproduce visible UI faithfully in your own implementation.

It captures the rendered UI, not the site's original React/source component tree.

## What it captures

Per named state:

- `viewport.png`
- `full-page.png`
- `page.html` (current rendered DOM)
- `page.mhtml` when Chromium supports it
- `dom-snapshot.json` via Chrome DevTools Protocol, including layout rectangles + selected computed styles
- `stylesheets/*.css` and `stylesheets/index.json` using CDP `CSS.getStyleSheetText`
- `css-custom-properties.json`
- `layout-summary.json` for semantic/interactive elements
- `fonts.json`
- `animations.json` from `document.getAnimations()`
- `metadata.json`

Per browsing session:

- `session.har.zip` with network evidence
- `trace.zip` with Playwright DOM snapshots/screenshots
- asset metadata + locally saved images/fonts/CSS when response bodies are available
- optional named animation recordings with before/after screenshots and CDP animation events

## Install into your project

1. Unzip this bundle into the **root** of your project, so this exists:

   `tools/teachpad-forensic/recorder.mjs`

2. From your project root:

```bash
node tools/teachpad-forensic/install.mjs
```

3. If Playwright is not already installed:

```bash
npm install -D playwright
npx playwright install chromium
```

4. Start the recorder:

```bash
npm run teachpad:capture
```

The default browser opens at `https://teachpad.in` with a 1440×1000 viewport.

## First login

On first run, log in manually in the visible Chromium window. The recorder saves Playwright `storageState` locally to:

`playwright/.auth/teachpad.json`

That directory is added to `.gitignore` by `install.mjs`.

**Do not paste credentials, cookies, or tokens into prompts.**

## Commands

Type a command and press Enter:

```text
c  Capture current state
a  Start/stop animation recording
t  Start/stop a named Playwright trace chunk
i  Show current URL/title
p  Select the active browser tab
h  Help
q  Save and quit
```

### Example session

```text
teachpad> c
State name: dashboard-home

teachpad> a
Animation recording STARTED
# click sidebar in browser
teachpad> a
Animation state name: sidebar-expand

teachpad> c
State name: dashboard-sidebar-expanded
```

## Output structure

```text
reference/teachpad/live/
  dashboard-home/
    viewport.png
    full-page.png
    page.html
    page.mhtml
    dom-snapshot.json
    stylesheets/
      001.css
      002.css
      index.json
    css-custom-properties.json
    layout-summary.json
    fonts.json
    animations.json
    metadata.json

  _animations/
    sidebar-expand-.../
      before.png
      after.png
      animation-events.json
      web-animations.json
      metadata.json

  _session/
    session.har.zip
    trace.zip
    traces/
    assets/
      index.json
      images/
      fonts/
      css/

  index.json
  README.md
```

## Environment overrides

```bash
TEACHPAD_URL='https://teachpad.in/...' npm run teachpad:capture
TEACHPAD_VIEWPORT='1600x1000' npm run teachpad:capture
TEACHPAD_OUTPUT='reference/teachpad/live' npm run teachpad:capture
TEACHPAD_AUTH_STATE='playwright/.auth/teachpad.json' npm run teachpad:capture
```

## Recommended capture strategy

Capture **states**, not only URLs. For example:

- `dashboard-home`
- `dashboard-sidebar-expanded`
- `books-library`
- `book-selected`
- `worksheet-step-1`
- `worksheet-dropdown-open`
- `worksheet-step-2`
- `exam-config`
- `lesson-plan-config`
- `editor-default`
- `editor-toolbar-open`
- `settings-profile`
- `empty-state`
- `loading-state`

For hover states, move the mouse to the desired element and capture. For animations, use the `a` command around the interaction.

## Security / scope

Use this only for UI/UX reference capture from pages you are normally authorized to access. The tool does not attempt to bypass authentication, anti-bot controls, or hidden APIs. It does not inspect other users' private data.

Captured HTML/CSS/assets may be proprietary. Use them as local reference material for visible layout/behavior; do not redistribute proprietary source/assets unless you have permission.

## Notes

- `page.html` is rendered DOM, not original framework source.
- CSS-in-JS and inline sheets are captured where Chromium exposes them through the CSS domain.
- Some opaque/cached/cross-origin resource bodies may not be available; metadata is still retained.
- The HAR is flushed on normal quit (`q`) or SIGINT. Prefer `q` when possible.

## Teacher document editing and printing

The teacher document workspace edits the canonical A4 preview. Inline text edits are committed on blur; use «حفظ كمسودة» for a meaningful Smart History version, or «اعتماد نهائي» to run the existing evidence, marks, answer and layout gates. Manual additions inherit the selected question’s source context and require teacher review; source references are never inferred from new wording.

Use «طباعة» for printing and «تنزيل PDF» to choose Save as PDF in the same browser dialog (`window.print()`). Disable "Headers and footers" in the browser print dialog. CSS cannot reliably suppress browser-owned headers and footers. Until the exact current fingerprint is finalized, the application’s print surface shows a draft warning.

## Fresh Grade 11 E2E

Run `npm run test:e2e:grade11` for the complete Industrial / Smartphone Applications + Practical Training journey on desktop and mobile. The fixture projects the existing catalog, subject-book mappings, official PDF identity and lesson ranges; it does not create curriculum records or change publication status.

The dedicated localhost server uses a new temporary SQLite profile/artifact store per journey. It starts with no teacher work/preferences, a cached first lesson, and a missing second lesson. Injected fake Terra/Luna adapters exercise strict pack, assessment, evidence, quality and history validation without external network access. PDFs and screenshots are saved under `test-results/`. The native Save-as-PDF dialog is represented by the application's print action plus Chromium's actual A4 PDF renderer.
