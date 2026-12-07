# Phase 2.7 before and after

The review uses the recorded TeachPad screenshots for art-direction principles and the BeIN-enabled Phase 2.6 Chrome captures for direct comparison. The new art uses the prototype's Arabic labels, document tabs, metadata, tool cards, tokens and Lucide icons.

[Before Home](before/01-home.png) · [After Home](01-home.png) · [Contact sheet](contact-sheet.jpg)

| Area | Before | After |
| --- | --- | --- |
| Home | Greeting and shortcut row on the common workspace canvas | Compact greeting banner with an Arabic worksheet preview. Shortcuts remain directly below. Phone layout uses the greeting and shortcuts. |
| Product depth | Similar surface depth across cards and page introductions | Showcase frames have restrained tilt and layered shadows. Task controls and paper stay flat. |
| Icon hierarchy | Small, flat pastel tiles | Directional highlights, shallow bottom-right edges and consistent Lucide strokes. Functional cards use a quieter treatment than the standalone visuals. |
| Typography | BeIN Normal and the existing Arabic scale | Same local typeface. Compact heading rhythm continues inside the actual app and its miniature previews. |
| Tool identities | Worksheet blue, Exam indigo, Lesson Preparation mint | Worksheet mint ClipboardList, Exam indigo ClipboardCheck, Lesson Preparation violet NotebookTabs. Coral, purple, cyan and amber support the remaining tools. |
| Cards | White surfaces with neutral shadows | Tool icons gain slight lift on hover. The card stays readable and gains a subtle surface tint on press. |
| Whitespace | Most route headers used the same pattern | Home and Teacher Tools have room for artwork. Generator artwork stops at the header. |
| Books | Subject symbols on abstract covers | Original geometric artwork now includes subject name, Arabic grade numeral, spine accent and subject glyph. |
| Loading and empty states | Single mark or icon circle | Small tile clusters signal generation, recent work, saved items and no results. Only loading pulses. Reduced motion disables the pulse. |
| Editor | Working tabs and paper metadata embedded in the editor | Extracted shared components for real and miniature tabs and metadata. The live editor remains flat and retains its existing print workflow. |

## Showcase artwork

[Worksheet](showcase-worksheet.png) uses a mint question panel and answer-key badge. [Exam](showcase-exam.png) shows the marks distribution, a calculator tile and the 20-mark badge. [Lesson Preparation](showcase-lesson-plan.png) shows objectives, an activity timeline and a duration badge. Each is rendered as original CSS and Lucide art on a light field. The mockup text uses synthetic examples.

The full component gallery is available at `/dev/design-showcase` during Vite development. Its three individual previews accept `?tool=worksheet`, `?tool=exam` and `?tool=lesson_plan`. The route does not appear in teacher navigation or in the production bundle.

## Review limits

Mobile intentionally omits the large artwork. The art and the gallery were reviewed in Chrome. Device-specific rendering and teacher reactions still need direct testing. BeIN is supplied locally as a single normal weight, so Chrome synthesizes heavier weights. The three showcase exports are illustrative product views without editable interactions.
