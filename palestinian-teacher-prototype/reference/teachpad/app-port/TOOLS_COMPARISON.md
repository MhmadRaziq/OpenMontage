# Tools: source identity and style correction

The previous six-card mapping silently repurposed the presentation card as an exam, notes as monthly exam, activity as books and writing as notes. The icon/color associations no longer represented their labels.

The original six source DOM trees are now used for their corresponding Arabic tools, in source order: lesson plan, worksheet, presentation, notes, classroom activity and writing. Their original illustrations, SVG geometry, card surfaces, gradients, padding, dimensions, shadows and animations remain from the downloaded source. Arabic and RTL remain the localization layer.

Presentation, notes, activity and writing remain unsupported by the Palestinian generation engine. Their catalog entries are preview-only (`data-tool-capability=PREVIEW`, `TOOL_NOT_IMPLEMENTED`); opening a preview is allowed, but each page displays Arabic unavailable status and keeps generation disabled. No generation route or backend feature was added.

Exam and monthly exam remain available as two additional cards using copies of the original card DOM/styles with clipboard-check and calendar SVGs. They use existing creation callbacks and canonical deep links. Enabled status for working document tools is read from the existing production document-tool registry. Books remains in the existing application navigation rather than being relabelled as an activity generator.

Verification compares light with light and dark with dark against the downloaded `reference/teachpad/live/ai-tools/page.html` and original stylesheets. For the original six cards, SVG shape geometry and computed width, height, background, gradient, border, radius, shadow, padding and gap match the source. Browser tests prove working document cards open their existing flows and preview-only cards cannot generate. Responsive captures cover 390, 412, 768 and 1440 in both modes. See `tools-matching-theme-{light,dark}.png` for stable desktop captures.

Landing and original source CSS are unchanged. Real provider calls: zero. This is UI fidelity and local workflow evidence, not implementation of TeachPad's unavailable generator backends.

Final gate: typecheck PASS, lint PASS, all 14 app browser tests PASS. Landing SHA locks and original CSS declaration checks PASS.
