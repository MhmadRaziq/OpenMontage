# TeachPad Reconstruction Notes

Evidence is from the authenticated TeachPad session, captured at a 893 × 648 CSS-pixel viewport (DPR 2). Each state folder contains viewport and full-page screenshots, an HTML snapshot, DOM structure, layout/computed styles, captured CSS and stylesheet references, animation data, visible text, form values, button labels, and network endpoint evidence. See each tool's `flow.json` for ordered routes and transitions.

## Shared shell patterns

- A persistent TeachPad header, trial-status banner, profile/streak controls, and bottom navigation frame the tool pages. The common destinations are Home, Workshops, Elif, AI Tools, and More.
- The AI Tools catalog presents the six available tools. Shared textbook-grounded generators start with grade, subject, book/textbook, chapter/unit, and optional topic selections.
- Several textbook tools use a two-step setup, a visible stepper, selectable option cards, a primary Generate action, and a back/cancel path.

## Shared tool components

- The grade/subject/book/chapter selector pattern is consistent across Lesson Plan, Worksheet, Presentation, Notes, and Classroom Activity. Grade choice unlocks subjects; subject choice populates books; book choice populates chapters.
- Results commonly expose a generated-document toolbar with Copy, PDF, Share, and Save actions. Share dialogs describe public-profile publication; only the dialog was opened, and publication was never triggered.
- First-generation feedback dialogs appeared asynchronously after navigation for Notes and Classroom Activity; they were captured and dismissed with Skip. No feedback was submitted.

## Tool-specific differences

- **Lesson Plan:** lesson-oriented configuration followed by a generated lesson document/editor. The captured flow includes the editor, share dialog, and PDF-download toast.
- **Worksheet:** question-focused setup and generated worksheet with separate Worksheet, Answer Key, and Marking Scheme views.
- **Presentation:** slide-count/content settings and theme selection lead to a deck editor with slide navigation and inline slide-content editing. The PDF export was attempted, but completion was not verified; the capture history reported image-fetch/CORS and HTTP 415 errors.
- **Notes:** includes note style, language, detail level, and selectable sections; the result includes chapter notes, key terms, blackboard summary, revision questions, and student/teacher notes. The Handwritten view and a Print view ready toast were captured; the native print dialog was not opened.
- **Classroom Activity:** offers activity type, duration, group size, language, difficulty, and optional materials/assessment/differentiation sections. The result is a structured activity with timing, teacher/student actions, grouping, prompts, and assessment. The PDF downloaded toast was captured.
- **Writing Assistant:** begins with writing categories. The representative Parent Communication path uses format, language, tone, recipient/group, purpose, and details fields, then opens a Document Editor with editable subject/body text and an AI refinement toolbar. Download PDF was clicked; Send via WhatsApp was not used.

## Loading and generation patterns

- Each generation was submitted once. Loading screens were captured while the form route remained active; their messages progress through content-preparation phases before the generated result appears.
- Per-state `animations.json` records animation/computed timing, easing, delay, transform, and opacity evidence where present. It is a point-in-time capture, not a frame-by-frame video recording.

## Result/editor patterns

- Generated outputs remain tied to their tool routes, with route changes to generated-result IDs for Lesson Plan, Worksheet, and Presentation. Notes and Classroom Activity keep the generator route for the result. Writing Assistant switches from its form to an in-page document editor.
- Answer key and marking scheme are Worksheet result views, not separate tools. Presentation slide editing and Notes Handwritten mode are view/editor states of their parent result.

## Mobile implications

- The saved computed styles, stylesheet references, and breakpoint samples can inform responsive reconstruction. Screenshots were captured only at 893 × 648 CSS pixels; no mobile viewport screenshots or interaction runs were performed. Validate stacked selector cards, long generated documents, toolbars, dialogs, and slide navigation at mobile widths before implementation.

## Gaps and boundaries

- No standalone Quiz / Assessment entry appeared in the captured six-tool catalog, so no quiz generation was attempted; see `quiz-assessment/flow.json`.
- Worksheet evidence has no `05-*` state folder (its captured IDs move from 04 to 06); the inventory lists only existing states and does not infer a missing UI step.
- Presentation PDF export completion remains unverified. The reported CORS and HTTP 415 error context is documented in [export-attempt.json](./presentation/18-pdf-export-attempt/export-attempt.json) and the Presentation flow.
- No account settings were changed; no resources were deleted or saved, no purchase was made, and no content was published or shared externally. No Musaned production files were changed.
