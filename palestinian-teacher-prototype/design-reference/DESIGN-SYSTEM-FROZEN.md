# Frozen teacher workspace design system

Use `src/design-tokens.css` for shared tokens and `src/workspace-system.css` for scoped layout and screen treatment. Reuse `WorkspaceSearch`, existing choices, modal and tab primitives, and `ToolCards`. Keep project-specific surfaces on these primitives.

| Role | Final specification |
| --- | --- |
| Palette | Light canvas `#f6f8fc`, white surface, workspace ink `#1e2d4d`, border `#dde4f1`, indigo action/accent `#4054a4`, hover `#31448f`, selection `#edf0ff`. Use the paired dark values and semantic warning, success and error tokens already in CSS. |
| Gradients | Panel 125° with surface through 35% and selection wash at the end. Trial 95° with surface at 0% and warning tint at 75%. Reading 145° indigo to slate blue at 0%, 66% and 100%. Keep original art and tool-tint treatments. |
| Typography | Alexandria for the Arabic and Latin workspace, including editor screen and entry forms. BeIN remains for the printable document and print preview. Page titles 30/26/23 px at desktop/tablet/phone; section 20/18; cards 16; body 14; meta 12. Arabic leading base 1.65. |
| Spacing | Shared 4, 8, 12, 16, 24 and 32 px steps. Toolbar actions have 44 px control baselines. Field and icon-to-copy gaps follow the shared rhythm. |
| Radii | Shared 8, 12, 16 px and pill scale. Standard fields use 10 px, search 12 px. |
| Shadows | Use the existing card shadow at rest, float shadows for overlays and paper shadow for the document. Keep elevation subordinate to borders and surface contrast. |
| Buttons and inputs | Shared action fill and hover, outlined secondary, text and icon actions. Keep visible keyboard focus, selected wash, disabled opacity and semantic warnings. Search is 44 px high with its icon at logical start. |
| Cards | Two catalog columns above 600 px and one at or below 600 px. Min height 126 px above 600, 116 px at smaller widths. Desktop gap 16 px, narrow gap 12 px. Tool artwork tiles 60 px or 54 px on phone. Keep dashboard shortcuts and Books as function-specific variants. |
| Navigation | Desktop rail 72 px wide, 8×6 px padding, 4 px row gap and 24 px Lucide glyphs with local text labels. Mobile header and bottom navigation each use a 64 px baseline. Avatar 36 px. Rail and margins use logical RTL properties. |
| Icons | Lucide outline icons and the project’s original tile artwork. Google’s provider mark and textbook covers retain their existing exceptions. |
| Breakpoints | Desktop rail begins at 851 px. Bottom navigation at 850 px and below. Phone catalog at 600 px and below. Auth/shelf responsive transitions remain as documented in their feature styles. |

Freeze covers the existing interface principles, tokens and reusable geometry. Functional changes should reuse them.
