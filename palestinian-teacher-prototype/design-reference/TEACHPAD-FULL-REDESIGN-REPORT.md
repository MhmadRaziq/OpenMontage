# Teacher workspace redesign and recovery

## Recovery

The volume had 36 MiB available at the start. Removing the project’s Vite cache, previous build output and empty test runner output raised that to 45 MiB. Removing 34 MiB of rebuildable Node bytecode cache from the temporary directory later gave the browser run 67 MiB of available space. The volume remains under storage pressure. Source, dependencies, curriculum, textbook PDFs, SQLite and existing design evidence were retained. See [disk recovery](DISK-RECOVERY.md).

The missing stylesheet is now present as `src/workspace-system.css`. Search uses the existing Lucide library. The baseline passed lint, typecheck and build. Playwright rendered Home, the real SQLite-backed My Books shelf, Tools, Account and the editor with a mock worksheet. [Recovery captures](recovery/).

## Reference evidence and design

The redesign uses the existing [global product map](GLOBAL-PRODUCT-MAP.md). The direct observations cover dashboard, tool catalog, worksheet and lesson plan setup, notes and presentation setup, Recent, Saved, settings landing, Assistant, billing, workshops, public login and mobile navigation. The Books audit supplies the live shelf and chapter evidence. A normal retry for the reference profile and worksheet editor returned to the lesson-plan route. Their treatments use shared workspace patterns inferred from the accessible screens. The supplied onboarding captures are the evidence for onboarding. The Edu workspace’s Exam has its own requirements, and the reference catalog exposed no dedicated Exam page.

| Area | Implemented |
| --- | --- |
| Design tokens and color | Light indigo action and accent `#4054a4`, hover `#31448f`, selected wash `#edf0ff`, edges `#dde4f1`, text `#1e2d4d`, canvas `#f7f8fc`. Dark accents and washes are paired in the same tokens. Warning and success retain separate semantic colors. |
| Gradients and artwork | The panel wash runs 125° from white through 35% to indigo wash in light mode. The existing original notebook artwork, worksheet mockup and tool tiles carry across shelf, Home, tools, onboarding, empty and loading states. Reading and trial surfaces retain their original functional treatments. |
| Buttons, forms and feedback | Shared action, selection, focus and warning colors, 44 px labeled fields and search, continued use of native selects and checkboxes, shared search icon and input treatment, lightweight popovers and dialog shadows. The existing modal handles focus and Escape, editor tabs keep RTL arrow handling, and reduced motion is respected. |
| Navigation and Dashboard | Slim RTL desktop rail, five-slot mobile navigation with More, visible Recent alongside Saved, contextual active states for creation and editor. Home combines the greeting, quick tools, continue action, teaching scopes, personalized books and last work. |
| Books and lessons | Shared search, shelf header, cover grid and detail colors. Teaching-scope controls, lesson structure, book reader and official covers remain in their existing workflows. |
| Tools and creation | Tools has search and availability filters with an empty state. Worksheet, Exam and Lesson Preparation share control and focus treatment, step indicators, submit bar and in-progress state. |
| Editor and print | Toolbar groups copy, save and print/PDF. The workspace preserves student, answer and marking versions. On phones the paper starts higher because the trial banner is hidden in the editor. The document keeps BeIN and existing print rules. |
| Recent and Saved | Common search and filter panels, list rows, dated records, contextual actions and empty states. |
| Account, Settings and teaching scopes | Profile and teaching controls reuse the workspace type and form styles. Save and error messages have explicit surface treatments. |
| Login and onboarding | Shared Alexandria and indigo actions, with a differentiated dark entry panel and original artwork. The four step sequence and local login are preserved. |

The [existing font screenshots](../font-comparison/) compare Alexandria, IBM Plex Sans Arabic, Noto Kufi Arabic and BeIN on desktop and mobile. Alexandria had the clearest distinction between headings and field labels in that set, while IBM Plex Sans Arabic fit more text and Noto Kufi Arabic gave labels a wider footprint. BeIN remains on the document to preserve print density. Alexandria now serves the workspace and entry flows.

## Visual QA

Pass 1 emphasized shared color, navigation density and consistent state treatments. Review found the mobile editor was showing too much account chrome above the paper, different search field styling between tools and Books, and an active Home marker during creation. Pass 2 removed the editor’s mobile allowance banner, tightened toolbar and tabs, shared the search component, and corrected the active destinations. The mobile worksheet now reveals the first question in the initial editor viewport.

The final [Playwright captures](global-review/pass-2/) include Home, Tools, worksheet, exam, lesson plan, editor, Recent, Saved, Settings, My Books, book detail, local login and the onboarding teaching step at 1440×1000, 1280×800, 768×1024 and 390×844. Document width equaled viewport width in the checked screens. Playwright also captured the other three onboarding steps, and confirmed the tools search narrows the catalog. SQLite-backed screenshots used the existing local session. Generation and onboarding fixture screenshots used isolated browser storage and mock behavior.

## Regression

Lint, typecheck, production build, all 67 unit tests, the four-span curriculum check, and all 20 mock-only Playwright tests passed. Browser coverage includes local login, scoped SQLite profiles and saved work, session isolation, protected direct URLs and PDFs, curriculum filtering and the generation grounding gate. Regression screenshots wrote to a separate temporary output directory so the previous review captures were preserved.

## Remaining gaps

- Exact TeachPad palette, gradients, control dimensions and proprietary illustrations are intentionally represented by an original Arabic RTL design. Several surfaces use shared CSS and native controls in place of a full set of React component wrappers.
- The reference editor and profile remained inaccessible on retry, and the current signed-in TeachPad session did not replay first-run onboarding. Comparison of these surfaces relies on the product map and supplied screenshots.
- The final four-width local sweep covers the listed major surfaces. The reference evidence does not provide a matched four-width comparison for each corresponding page, and live reference parity is not certified.

## FINAL GAP CLOSURE

The volume had 47 MiB before cleanup, 7.3 GiB after cleanup and approximately 6.2 GiB after verification. See the [final disk recovery log](DISK-RECOVERY-FINAL.md).

| Severity | Local backlog before | Local issues remaining |
| --- | ---: | ---: |
| P0 | 2 | 0 |
| P1 | 12 | 0 |
| P2 | 9 | 3 |

The counts refer to local corrections in the [page matrix](REMAINING-VISUAL-GAPS.md). The verdict also accounts for missing reference evidence and deliberate visual differences listed below.

1. **Pass 1.** Consolidated workspace tokens, moved entry surfaces onto the shared light system and used Alexandria in the editor. Preserved BeIN for printing.
2. **Pass 2.** Grouped Recent and Saved filters and counts with their controls. Aligned the catalog with Home quick actions. Refined book reading controls, chapter actions and status panels. Added outside-pointer and Escape dismissal to resource and profile menus.
3. **Pass 3.** Corrected the duplicated visual search label and offset print preview. Broadened the desktop tool cards into two columns, tuned the Recent filters and verified dialogs inside the viewport.

### Final design audit

- **Palette and gradients.** Shared actions use indigo `#4054a4` with `#31448f` hover. Light canvas is `#f6f8fc`, surface `#ffffff`, ink `#1e2d4d`, line `#dde4f1` and selection `#edf0ff`. The panel gradient is 125° with white through 35%, ending in the selection wash. The reading gradient is 145° with stops at 0%, 66%, and 100% in `#3b4e96`, `#4258aa`, and `#36578b`. The trial panel fades from white into semantic amber at 75%. Dark pairs and danger, warning and green-success values are in `src/design-tokens.css`. The [source palette inventory](final-gap-review/palette-inventory.tsv) identifies legacy, decorative, public and shared CSS occurrences.
- **Buttons, forms and cards.** Reused existing action and state roles. Shared controls are 44 px high with 10 px input/select radius and 12 px search radius. Cards and workspace dialogs share the 16 px scale. Pressed styles use the selected wash, focus uses visible outlines, and disabled controls remain visually distinct. Reading buttons, choice chips, native input controls and document actions remain task-specific within the shared system.
- **Typography, icons and artwork.** Alexandria is used on navigation, forms, cards, entry screens and the on-screen editor. Print remains on BeIN. Lucide is the icon family. Google’s provider mark and genuine Palestinian textbook jackets are documented exceptions for related assets. The Home mockup, icon tiles and illustrated notebook panels remain original.
- **Reference evidence.** The paired review uses the observed Home, bookshelf, book details, lesson actions and public login. Saved, Recent, worksheet, lesson preparation, Settings and Tools also have archived route evidence. The live profile and generated-editor retry returned to lesson preparation. Archived desktop and mobile output supported the editor comparison, while account/profile treatment used reference settings and shared patterns. Onboarding used supplied screenshots. Exam used analogous worksheet controls, with no standalone counterpart observed.

### Responsive and regression results

Playwright captured 76 measured states across 1440×1000, 1280×800, 768×1024 and 390×844. Four additional screenshots verify the unavailable-book state at those sizes. The review examined wrapping, tap geometry, card and illustration density, menu dismissal, and the print preview’s bounds. No horizontal overflow occurred. The desktop rail measured 78 px, bottom navigation 64 px, search 44 px, and the phone preview fit the 390 px width. [Review and 18 pairs](final-gap-review/README.md).

Lint, typecheck, production build, curriculum validation, all 67 unit tests and all 20 mock-only Playwright tests passed. The suite checked personalized books, SQLite account scoping, direct URL protection, PDF protection, saved-work isolation and the generation grounding gate. Generation used fixtures only.

### Remaining gaps

1. **Live editor and profile evidence.** The existing authenticated session still redirects. Archived editor screenshots and the directly observed settings patterns support the design, but live editor, account and teaching-profile parity is unverified.
2. **Other incomplete reference states.** No standalone reference exam was found. Onboarding uses supplied screenshots, and the mobile Tools pair uses a desktop reference. Desktop and mobile audit coverage is therefore stronger on the Palestinian app than on the live reference.
3. **P2 layout and geometry.** The local rail is 78 px versus the audited 72 px. The local top bar is 58 px on tablet and 54 px on phone versus 64 px in the audited narrow reference. Navigation labels and the RTL placement are intentionally visible.
4. **P2 catalog content.** Preview tools keep a separate badge line and the local catalog has seven cards including Exam. This changes the last row and card density relative to the six-tool reference.
5. **P2 reader and resource treatments.** Palestinian covers remain uncropped inside their frames. The local book unit and lesson actions follow the school hierarchy, and protected or unavailable books retain their local messaging. Editor paper and output actions follow the Arabic worksheet, answer and marking workflow.
6. **Visual identity.** Brand treatments, color and gradient values, artwork, and some exact dimensions differ from TeachPad. Native controls and shared style roles remain in use. Exact visual parity is outside the scope of the original interface.

TEACHPAD FULL APPLICATION PARITY HAS GAPS

## FINAL PRECISION PASS

| Geometry | Before | After | Live reference |
| --- | --- | --- | --- |
| Desktop rail width | 78 px | 72 px | 72 px |
| Desktop rail padding and row gap | 14×8 px and 8 px | 8×6 px and 4 px | 8×6 px and 4 px |
| Desktop navigation item | 56 px minimum rendered height | 49 px first item with Arabic label, longer labels can wrap | 48 px icon-only |
| Rail glyph | 21 px | 24 px | 28 px |
| Tablet top bar | 58 px | 64 px | 64 px |
| Phone top bar | 54 px | 64 px | 64 px |
| Avatar | 34 px | 36 px | 36 px within a 40 px profile control |
| Catalog card at 1440×1000 | 619×108 px | 596×126 px | 596×126 px |
| Catalog card at 1280×800 | 544×108 px | 556×126 px | 556×126 px |
| Catalog card at 768×1024 | 360×82 px | 342×126 px | 342×126 px |
| Catalog card at 390×844 | 366×77 px | 358×116 px | 358×116 px |

The live rail group measured 72×484 px and was vertically centered. Item radius was 12 px and active-link computed fill was transparent. No desktop rail logo block was rendered. The local rail retains the brand at its start, a visible selected tile and readable Arabic destinations. The reference narrow header aligned its contents centrally and used a 1 px cool border and 0 10px 28px shadow at 8% opacity. Its theme control was 58×44 px with no header search. The app keeps its single 44 px mode toggle and workspace search in the existing Tools filter panel. The live desktop Tools route exposed a floating theme control and no equivalent enclosing header, so the app kept its own desktop bar.

The live grid measured 1208, 1128, 696 and 358 px across the four widths after layout settled. The local grid measures 1208, 1127, 696 and 358 px. The reference shifts from two columns to one at the tested phone width, with 16 px desktop and 12 px narrow grid gaps. Its desktop inner card padding was 20 px, with 64 px tiles and 32 px tile icons. Phone tiles measured 56 px with 28 px icons. Desktop type was 16/24 px for title and 12/16 px for description (two measured description lines). At phone those were 14/19.25 and 12/16.5 px. Desktop hover lifted card content 2 px and scaled the tile 5%. The workspace matches density with 18 px desktop padding, 60 px original tiles (54 px on phone), its own Arabic typography and existing hover treatment. Search, live lesson actions and seven actual tools remain.

Removed superseded 82 px and 88 px rail rules, duplicate desktop grid spacing, and two paper action color literals. The published palette and gradients retain their established values. Alexandria remains loaded across all workspace surfaces and the editor. BeIN is intentional in print and preview.

The final normal Playwright visit reached reference Recent but did not open the generated editor. The profile visit did not resolve to a visible profile page. Exam has no standalone reference and uses the worksheet flow. Onboarding uses supplied captures. A live mobile Tools reference was captured at 390×844. Original illustration, branding, Arabic labels, Palestinian cover content, protected book actions and editor behavior remain deliberate differences.

Playwright verified 72 local states at 1440×1000, 1280×800, 768×1024 and 390×844 without horizontal overflow. [Nineteen visual comparisons and raw measurements](precision-review/README.md). Lint, typecheck, all 67 unit tests, four-span curriculum validation, all 20 mock-only Playwright tests, and production build passed. The changes were scoped to shared CSS and visual evidence. No live AI requests or textbook processing were performed.

[Final classification](FINAL-PARITY-CLASSIFICATION.md) records 0 fixable gaps remaining, 3 unavailable reference views, 5 intentional product differences and 2 content differences. [Frozen system](DESIGN-SYSTEM-FROZEN.md).

TEACHPAD-DERIVED DESIGN SYSTEM FROZEN
