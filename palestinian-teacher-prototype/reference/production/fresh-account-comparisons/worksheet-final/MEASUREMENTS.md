# Worksheet fidelity audit

[Side-by-side gallery](index.html) · [Fresh flow manifest](../../../teachpad/fresh-account/worksheet/flow.json)

## Implementation measurements

The updated gallery shows the Musaned dark-mode implementation at the same 893 × 648 CSS viewport and DPR 2 as the fresh TeachPad captures. Browser measurements and full-page captures are available in [implemented-893/worksheet](implemented-893/worksheet/). The earlier audit appears below as a baseline.

| Landmark | Fresh TeachPad | Implemented Musaned |
| --- | --- | --- |
| Progress panel, x / y / width / height | 20 / −12 / 853 / 548 | 20 / 80 / 853 / 548. The two captures use different scroll positions. |
| Progress panel inset and radius | 24 × 20 px inset, 0 px radius | 24 × 20 px inset, 10 px radius |
| Progress headline | 24 / 32 px type, 376 px from the panel top | 24 / 32 px type, 351.4 px from the panel top |
| Result heading and actions | Heading at y 12 with 36 px line height. Actions at y 92, 36 px tall, separated by 8 px. | Heading at y 33.5 with 36 px line height. Actions at y 109.5, 36 px tall, separated by 8 px. Both result captures were measured at scroll 162. |
| Result tabs | 281 × 40 px per tab, 8 px radius, y 201 | 278.3 × 40 px per tab, 8 px radius, y 212.5 |
| Inline sheet | Inline card with a worksheet heading at x 61, y 316. The answer key and marking scheme are compact, view-specific layouts. | Sheet at x 20, y 315.5 and 853 px wide. Answer key and marking are inline with their own headings. The Palestinian fixture has more document content and a separate details row. |
| Feedback dialog | 448 × 362 px | 448 × 482.4 px with the saved-message state. A device-local rating and note are stored and shown when reopened. |
| Share dialog | 448 × 286.5 px | 448 × 260.3 px. Clipboard and approved PDF preview are available. Public links are disabled. |
| PDF | In-app download confirmation | Approved A4 preview and browser PDF. The [verified fixture PDF](implemented-893/worksheet/16-pdf-downloaded/worksheet-approved.pdf) contains one A4 page. The browser print path supplies no confirmation that a user finished saving. |

The progress icon, green status dots, Arabic typography, review actions and keyboard focus styling are Musaned design choices. The captured answer-key progress message has no corresponding server progress signal. Both Musaned messages follow actual request state. Animation playback timing could not be established from the reference capture. The TeachPad manifest has inline editing affordances and no separate editor screenshot. The implementation capture verifies an inline edit and a draft version. Public sharing and translation buttons remain disabled. The baseline's standalone grade and subject steps are unavailable in the preset Musaned profile used by the fixture.

### Baseline audit

The fresh manifest has 15 states. All reference captures are 893 × 648 CSS pixels at DPR 2. The breakpoint samples in the metadata do not include a fresh 1440 image or a phone capture. Musaned also ran at 1440 × 1100 CSS pixels with DPR 1. Its responsive results cover the current application only.

Musaned was exercised with the local Grade 11 curriculum fixture. TeachPad used Grade 7 Mathematics. The fixture exercised the existing request and document UI without a live provider call. Scroll positions differ between captures. Coordinates below are viewport-relative in CSS pixels and record the captured positions, including the scroll difference. The measurements come from the light Musaned run. The gallery shows the dark-mode screenshots side by side and links the light-mode screenshots separately.

## Generating

| Landmark | TeachPad | Musaned |
| --- | --- | --- |
| Progress panel, x, y, w, h | 20, −12, 853, 548 | 16, 80, 861, 528 |
| Panel inset and corner radius | 24 px block, 20 px inline, 0 px radius | No panel padding, 18 px radius |
| Progress headline, font / line height | 24 / 32 px | 24 / 33.6 px |
| Headline top relative to panel top | 376 px | 365.2 px |
| Animation | The DOM contains an animated robot and laptop illustration and three status dots. The recorded animation snapshot is insufficient to establish full playback timing. | The existing Worksheet also shows a robot and laptop with three dots. The browser reports a 2 s pulse on the dots. |
| Status sequence | “Reading the textbook…” → “Building answer key…” → result. Both captures show the supporting copy below the title. | Source verification → textbook reading → result. An answer-key-specific status was absent from this run. |

## Result and editor

| Landmark | TeachPad | Musaned |
| --- | --- | --- |
| Result heading at initial result capture, x, y, w, h | 20, 12, 853, 36 | 33.9, 171.4, 825.3, 36.4 |
| Result heading, font / line height | 28 / 36 px | 28 / 36.4 px |
| View tabs at initial result capture | Three 281 × 40 px tabs at y 201. Individual tabs use 8 px radius and 14 / 20 px type. The active tab has a short shadow with 0.05 alpha. | Picker at x 33.9, y 360.8, 825.3 × 54 px, with 4 px gap and 4 px padding, 12 px outer radius and no outer shadow. The picker measures 102 px tall in the captured answer-key and marking views. |
| Primary actions | Copy, PDF, Share and Save on one line with 8 px gaps. Each button measures 36 px high with 8 px radius. A language row follows. | The document toolbar measures 825.3 × 177.4 px in the initial capture. It groups Musaned status and actions. Quality checks and document metadata appear in separate expandable controls. |
| Document body | Inline document. The first worksheet document header starts at x 61, y 316 and spans 771 × 108 px in the capture. The answer key and marking guidance render inline below the tabs. | The first A4 preview starts at x 33.9, y 479.8 and spans 825.3 × 1001.3 px. Its document surface is 753.8 × 1001.3 px in this capture. |
| Editing | Captured HTML includes inline editable fields. The manifest has no standalone editor screenshot. | The separate editor capture shows the edited item and the existing save/review workspace controls. |
| Dialogs | The feedback overlay in 12 and 13 is 448 × 362 px at x 222.5, y 143. Publish & Share is 448 × 286.5 px at x 222.5, y 180.8. Both have 16 px corners. | The private approval dialog is 839.4 × 583.2 px at x 26.8, y 32.4, with 32 px padding, 16 px corners and a 16 px vertical-offset shadow with 40 px blur. It serves a different action from public sharing. |
| PDF | Capture 16 shows a download confirmation on the marking view. | The matched interaction opens the approved print preview. The [fixture PDF](musaned-893/16-pdf-downloaded/worksheet-approved.pdf) contains one A4 page. |

## Validation

- All three Chromium capture runs passed: 893 × 648 in light and dark modes, and 1440 × 1100 in light mode.
- The existing Worksheet Playwright journey passed at 390, 412, 768, 1024 and 1440. It covers the result views, draft edits, history and approved PDF with fixtures.
- `npm run typecheck` and `npm run lint` passed.
- Production files were untouched during this audit.

`GENERATING_FIDELITY = PARTIAL`

`RESULT_FIDELITY = PARTIAL`

`WORKSHEET_TEACHPAD_FIDELITY = PARTIAL`
