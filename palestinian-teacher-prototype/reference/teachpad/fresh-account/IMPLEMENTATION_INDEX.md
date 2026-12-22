# TeachPad → Musaned Implementation Index

**Source:** `reference/teachpad/fresh-account/` (81 captured states + shared shell + Quiz discovery)
**Viewport:** 893 × 648 CSS px (DPR 2) | **Status:** All states `captured` / `Complete` unless noted

---

## Shared Shell & Catalog

| TeachPad State | Evidence Path | Musaned Route / State | Shared Component | Status |
|---|---|---|---|---|
| **Tools catalog** (`00-tools`) | `shared/00-tools/` | `/dashboard/classroom-tools` → `tools` | Header, trial banner, bottom nav, AI Tools grid (6 cards) | ✅ Complete |
| **More Menu** (`01-more-menu`) | `shared/01-more-menu/` | `/dashboard/classroom-tools` → `more-menu` | Overflow menu from bottom nav | ✅ Complete |
| **Quiz / Assessment** | `quiz-assessment/flow.json` | *Not listed in catalog* | — | ❌ Unavailable (no entry in 6-tool grid) |

---

## Lesson Plan (13 states)

| TeachPad State | Evidence Path | Musaned Route / State | Shared Component | Status |
|---|---|---|---|---|
| **Input** (`01-input`) | `lesson-plan/01-input/` | `/dashboard/lesson-plans/new` → `input` | Grade/Subject/Book/Chapter selector | ✅ |
| **Grade Selected** (`02-grade-selected`) | `lesson-plan/02-grade-selected/` | same route → `grade-selected` | Grade card grid, subject lock | ✅ |
| **Subject Selected** (`03-subject-selected`) | `lesson-plan/03-subject-selected/` | same route → `subject-selected` | Subject cards, book unlock | ✅ |
| **Chapter Selected** (`04-chapter-selected`) | `lesson-plan/04-chapter-selected/` | same route → `chapter-selected` | Chapter list, config unlock | ✅ |
| **Configured** (`05-configured`) | `lesson-plan/05-configured/` | same route → `configured` | Lesson config fields (topic, duration, etc.) | ✅ |
| **Customize** (`06-customize`) | `lesson-plan/06-customize/` | same route → `customize` | Stepper: customize sections | ✅ |
| **Ready To Generate** (`07-ready-to-generate`) | `lesson-plan/07-ready-to-generate/` | same route → `ready-to-generate` | Primary **Generate** CTA enabled | ✅ |
| **Generating** (`08-generating`) | `lesson-plan/08-generating/` | `/dashboard/lesson-plans/generating` → `generating` | Loading phases (content prep → result) | ✅ |
| **Result** (`09-result`) | `lesson-plan/09-result/` | `/dashboard/lesson-plans/:id?new=true` → `result` | Generated doc toolbar (Copy, PDF, Share, Save) | ✅ |
| **Feedback Modal** (`10-feedback-modal`) | `lesson-plan/10-feedback-modal/` | same route → `feedback-modal` | Async dialog; captured, skipped | ✅ |
| **Editor** (`11-editor`) | `lesson-plan/11-editor/` | same route → `editor` | Inline document editor | ✅ |
| **Share Dialog** (`12-share-dialog`) | `lesson-plan/12-share-dialog/` | same route → `share-dialog` | Public-profile publish dialog (not submitted) | ✅ |
| **PDF Downloaded** (`13-pdf-downloaded`) | `lesson-plan/13-pdf-downloaded/` | same route → `pdf-downloaded` | Toast confirmation captured | ✅ |

---

## Worksheet (16 states)

| TeachPad State | Evidence Path | Musaned Route / State | Shared Component | Status |
|---|---|---|---|---|
| **Input** (`01-input`) | `worksheet/01-input/` | `/dashboard/worksheets/new` → `input` | Grade/Subject/Book/Chapter selector | ✅ |
| **Grade Selected** (`02-grade-selected`) | `worksheet/02-grade-selected/` | same route → `grade-selected` | Shared selector pattern | ✅ |
| **Subject Selected** (`03-subject-selected`) | `worksheet/03-subject-selected/` | same route → `subject-selected` | Shared selector pattern | ✅ |
| **Chapter Selected** (`04-chapter-selected`) | `worksheet/04-chapter-selected/` | same route → `chapter-selected` | Shared selector pattern | ✅ |
| **Customize** (`06-customize`) | `worksheet/06-customize/` | same route → `customize` | **No 05-* state captured** (gap noted) | ✅ |
| **Minimal Config** (`07-minimal-config`) | `worksheet/07-minimal-config/` | same route → `minimal-config` | Reduced field set | ✅ |
| **Generating** (`08-generating`) | `worksheet/08-generating/` | same route → `generating` | Loading on form route | ✅ |
| **Writing Questions** (`09-writing-questions`) | `worksheet/09-writing-questions/` | same route → `writing-questions` | Progressive question render | ✅ |
| **Result** (`10-result`) | `worksheet/10-result/` | `/dashboard/worksheets/:id?new=true` → `result` | Worksheet view + toolbar | ✅ |
| **Answer Key** (`11-answer-key`) | `worksheet/11-answer-key/` | same route → `answer-key` | Result view toggle (not separate tool) | ✅ |
| **Marking Scheme** (`12-marking-scheme`) | `worksheet/12-marking-scheme/` | same route → `marking-scheme` | Result view toggle | ✅ |
| **Feedback Modal** (`13-feedback-modal`) | `worksheet/13-feedback-modal/` | same route → `feedback-modal` | Captured, skipped | ✅ |
| **Marking Scheme (return)** (`14-marking-scheme`) | `worksheet/14-marking-scheme/` | same route → `marking-scheme` | Re-visited after feedback | ✅ |
| **Share Dialog** (`15-share-dialog`) | `worksheet/15-share-dialog/` | same route → `share-dialog` | Not submitted | ✅ |
| **PDF Downloaded** (`16-pdf-downloaded`) | `worksheet/16-pdf-downloaded/` | same route → `pdf-downloaded` | Toast captured | ✅ |

---

## Presentation (18 states)

| TeachPad State | Evidence Path | Musaned Route / State | Shared Component | Status |
|---|---|---|---|---|
| **Input** (`01-input`) | `presentation/01-input/` | `/dashboard/presentation-generator` → `input` | Grade/Subject/Book/Chapter selector | ✅ |
| **Grade Selected** (`02-grade-selected`) | `presentation/02-grade-selected/` | same route → `grade-selected` | Shared selector | ✅ |
| **Subject Selected** (`03-subject-selected`) | `presentation/03-subject-selected/` | same route → `subject-selected` | Shared selector | ✅ |
| **Chapter Selected** (`04-chapter-selected`) | `presentation/04-chapter-selected/` | same route → `chapter-selected` | Shared selector | ✅ |
| **Topic** (`05-topic`) | `presentation/05-topic/` | same route → `topic` | Free-text topic field | ✅ |
| **Customize** (`06-customize`) | `presentation/06-customize/` | same route → `customize` | Slide count, content settings | ✅ |
| **Minimal Settings** (`07-minimal-settings`) | `presentation/07-minimal-settings/` | same route → `minimal-settings` | Reduced config | ✅ |
| **Content Options** (`08-content-options`) | `presentation/08-content-options/` | same route → `content-options` | Section toggles | ✅ |
| **Theme Selected** (`09-theme-selected`) | `presentation/09-theme-selected/` | same route → `theme-selected` | Visual theme cards | ✅ |
| **Generating** (`10-generating`) | `presentation/10-generating/` | same route → `generating` | Loading on generator route | ✅ |
| **Writing Slides** (`11-writing-slides`) | `presentation/11-writing-slides/` | same route → `writing-slides` | Progressive slide render | ✅ |
| **Result** (`12-result`) | `presentation/12-result/` | `/dashboard/presentation-generator/output?id=:id&new=true` → `result` | Deck view + slide nav | ✅ |
| **Slide 2** (`13-slide-2`) | `presentation/13-slide-2/` | same route → `slide-2` | Slide navigation state | ✅ |
| **Feedback Modal** (`14-feedback-modal`) | `presentation/14-feedback-modal/` | same route → `feedback-modal` | Captured, skipped | ✅ |
| **Editor** (`15-editor`) | `presentation/15-editor/` | same route → `editor` | Deck editor mode | ✅ |
| **Edit Slide Content** (`16-edit-slide-content`) | `presentation/16-edit-slide-content/` | same route → `edit-slide-content` | Inline slide edit | ✅ |
| **Share Dialog** (`17-share-dialog`) | `presentation/17-share-dialog/` | same route → `share-dialog` | Not submitted | ✅ |
| **PDF Export Attempt** (`18-pdf-export-attempt`) | `presentation/18-pdf-export-attempt/` | same route → `pdf-export-attempt` | **Completion unverified** (CORS/415 errors in `export-attempt.json`) | ⚠️ |

---

## Notes (14 states)

| TeachPad State | Evidence Path | Musaned Route / State | Shared Component | Status |
|---|---|---|---|---|
| **Input** (`01-input`) | `notes/01-input/` | `/dashboard/notes-generator` → `input` | Grade/Subject/Book/Chapter selector | ✅ |
| **Grade Selected** (`02-grade-selected`) | `notes/02-grade-selected/` | same route → `grade-selected` | Shared selector | ✅ |
| **Subject Selected** (`03-subject-selected`) | `notes/03-subject-selected/` | same route → `subject-selected` | Shared selector | ✅ |
| **Chapter Selected** (`04-chapter-selected`) | `notes/04-chapter-selected/` | same route → `chapter-selected` | Shared selector | ✅ |
| **Topic** (`05-topic`) | `notes/05-topic/` | same route → `topic` | Free-text topic | ✅ |
| **Config** (`06-config`) | `notes/06-config/` | same route → `config` | Note style, language, detail level | ✅ |
| **Style Selected** (`07-style-selected`) | `notes/07-style-selected/` | same route → `style-selected` | Style card selection | ✅ |
| **Generating** (`08-generating`) | `notes/08-generating/` | same route → `generating` | Loading on generator route | ✅ |
| **Generating Progress** (`09-generating-progress`) | `notes/09-generating-progress/` | same route → `generating-progress` | Progress phases | ✅ |
| **Result** (`10-result`) | `notes/10-result/` | same route → `result` | Multi-section notes (chapter, key terms, blackboard, revision Qs, student/teacher notes) | ✅ |
| **Share Dialog** (`11-share-dialog`) | `notes/11-share-dialog/` | same route → `share-dialog` | Not submitted | ✅ |
| **PDF Print Ready** (`12-pdf-print-ready`) | `notes/12-pdf-print-ready/` | same route → `pdf-print-ready` | Print view toast; native dialog not opened | ✅ |
| **Handwritten View** (`13-handwritten-view`) | `notes/13-handwritten-view/` | same route → `handwritten-view` | Alternate render mode | ✅ |
| **Feedback Dialog** (`14-feedback-dialog`) | `notes/14-feedback-dialog/` | `/dashboard/classroom-tools` → `feedback-dialog` | **Route transition** to classroom-tools; captured, skipped | ✅ |

---

## Classroom Activity (13 states)

| TeachPad State | Evidence Path | Musaned Route / State | Shared Component | Status |
|---|---|---|---|---|
| **Input** (`01-input`) | `classroom-activity/01-input/` | `/dashboard/activity-generator` → `input` | Grade/Subject/Book/Chapter selector | ✅ |
| **Grade Selected** (`02-grade-selected`) | `classroom-activity/02-grade-selected/` | same route → `grade-selected` | Shared selector | ✅ |
| **Subject Selected** (`03-subject-selected`) | `classroom-activity/03-subject-selected/` | same route → `subject-selected` | Shared selector | ✅ |
| **Chapter Selected** (`04-chapter-selected`) | `classroom-activity/04-chapter-selected/` | same route → `chapter-selected` | Shared selector | ✅ |
| **Topic** (`05-topic`) | `classroom-activity/05-topic/` | same route → `topic` | Free-text topic | ✅ |
| **Config** (`06-config`) | `classroom-activity/06-config/` | same route → `config` | Activity type, duration, group size, language, difficulty, optional sections | ✅ |
| **Config Selected** (`07-config-selected`) | `classroom-activity/07-config-selected/` | same route → `config-selected` | Config card chosen | ✅ |
| **Generating** (`08-generating`) | `classroom-activity/08-generating/` | same route → `generating` | Loading on generator route | ✅ |
| **Generating Progress** (`09-generating-progress`) | `classroom-activity/09-generating-progress/` | same route → `generating-progress` | Progress phases | ✅ |
| **Result** (`10-result`) | `classroom-activity/10-result/` | same route → `result` | Structured activity (timing, teacher/student actions, grouping, prompts, assessment) | ✅ |
| **Share Dialog** (`11-share-dialog`) | `classroom-activity/11-share-dialog/` | same route → `share-dialog` | Not submitted | ✅ |
| **PDF Print Ready** (`12-pdf-print-ready`) | `classroom-activity/12-pdf-print-ready/` | same route → `pdf-print-ready` | PDF downloaded toast captured | ✅ |
| **Feedback Dialog** (`13-feedback-dialog`) | `classroom-activity/13-feedback-dialog/` | `/dashboard/writing-assistant` → `feedback-dialog` | **Route transition** to writing-assistant; captured, skipped | ✅ |

---

## Writing Assistant (6 states)

| TeachPad State | Evidence Path | Musaned Route / State | Shared Component | Status |
|---|---|---|---|---|
| **Input** (`01-input`) | `writing-assistant/01-input/` | `/dashboard/writing-assistant` → `input` | Writing category cards (no textbook selector) | ✅ |
| **Parent Communication** (`02-parent-communication`) | `writing-assistant/02-parent-communication/` | same route → `parent-communication` | Category selected | ✅ |
| **Message Input** (`03-message-input`) | `writing-assistant/03-message-input/` | same route → `message-input` | Format, language, tone, recipient, purpose, details | ✅ |
| **Generating** (`04-generating`) | `writing-assistant/04-generating/` | same route → `generating` | Loading on form route | ✅ |
| **Editor** (`05-editor`) | `writing-assistant/05-editor/` | same route → `editor` | Document editor (subject/body + AI refinement toolbar) | ✅ |
| **PDF Download** (`06-pdf-download`) | `writing-assistant/06-pdf-download/` | same route → `pdf-download` | Download clicked; **no toast confirmation** observed | ✅ |

---

## Shared Component Inventory (Cross-Tool)

| Component | Tools Using It | Evidence Locations |
|---|---|---|
| **Grade → Subject → Book → Chapter selector** | Lesson Plan, Worksheet, Presentation, Notes, Classroom Activity | All `01-input` through `04-chapter-selected` folders |
| **Stepper / progress indicator** | Lesson Plan, Worksheet, Presentation | `06-customize`, `07-*`, `08-*` folders |
| **Primary Generate CTA** | All 6 tools | `07-ready-to-generate` / `08-generating` / `09-generating` / `10-generating` equivalents |
| **Loading / generation progress** | All tools | `*generating*`, `*progress*` folders |
| **Result toolbar (Copy, PDF, Share, Save)** | Lesson Plan, Worksheet, Presentation | `*result*`, `*editor*` folders |
| **Share dialog (public profile)** | Lesson Plan, Worksheet, Presentation, Notes, Classroom Activity | `*share-dialog*` folders |
| **Feedback modal (async, post-generation)** | Lesson Plan, Worksheet, Presentation, Notes, Classroom Activity | `*feedback*` folders |
| **PDF download / print toast** | Lesson Plan, Worksheet, Notes, Classroom Activity, Writing Assistant | `*pdf*`, `*print*` folders |
| **View toggles (Answer Key / Marking Scheme / Slide N / Handwritten)** | Worksheet, Presentation, Notes | `*answer-key*`, `*marking-scheme*`, `*slide-2*`, `*handwritten*` |
| **Inline editor (document / slide / deck)** | Lesson Plan, Presentation, Writing Assistant | `*editor*`, `*edit-slide-content*` |

---

## Evidence Artifacts Per State (Standard Set)

Every captured state folder contains:
```
viewport.png           # 893×648 viewport screenshot
full-page.png          # Full page screenshot
index.html             # HTML snapshot
dom-structure.json     # DOM tree
layout.json            # Computed layout
css/                   # Captured stylesheets (01.css–05.css)
stylesheet-refs.json   # Stylesheet URLs
animations.json        # CSS animation/computed timing evidence
visible-text.txt       # Extracted visible text
form-values.json       # Form field values
buttons.json           # Button labels & states
network-endpoints.json # XHR/fetch calls observed
state.json             # Metadata (route, timestamp, etc.)
```

---

## Gaps & Boundaries (Per RECONSTRUCTION_NOTES.md)

1. **Quiz / Assessment** — Not in 6-tool catalog; no route, no generation attempted.
2. **Worksheet missing `05-*`** — Inventory skips from `04-chapter-selected` to `06-customize`; no inferred state.
3. **Presentation PDF export** — Attempted (`18-pdf-export-attempt`); CORS + HTTP 415 errors logged; completion unverified.
4. **Mobile validation** — Only 893×648 captured; stacked selectors, long docs, dialogs, slide nav untested at mobile widths.
5. **No mutations** — No settings changed, resources deleted, purchases made, content published, or Musaned files modified.

---

## Musaned Route Mapping Summary

| TeachPad Tool | Musaned Base Route | Result Route Pattern |
|---|---|---|
| Lesson Plan | `/dashboard/lesson-plans/new` | `/dashboard/lesson-plans/:id?new=true` |
| Worksheet | `/dashboard/worksheets/new` | `/dashboard/worksheets/:id?new=true` |
| Presentation | `/dashboard/presentation-generator` | `/dashboard/presentation-generator/output?id=:id&new=true` |
| Notes | `/dashboard/notes-generator` | Same (result on generator route) |
| Classroom Activity | `/dashboard/activity-generator` | Same (result on generator route) |
| Writing Assistant | `/dashboard/writing-assistant` | Same (editor on form route) |
| Shared Catalog | `/dashboard/classroom-tools` | — |

---

**Generated from:** `FLOW_INVENTORY.md`, `RECONSTRUCTION_NOTES.md`, and 7 `flow.json` files. No inference beyond captured evidence.