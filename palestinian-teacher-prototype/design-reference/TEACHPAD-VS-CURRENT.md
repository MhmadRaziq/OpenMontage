# Before implementation

| Component | Observed TeachPad | Existing local My Books | Implementation direction |
| --- | --- | --- | --- |
| Shell | Slim desktop rail, then top and bottom nav on narrow screens | 82 px RTL desktop rail, with 67 px mobile bottom bar | Reuse the product's RTL shell and improve the shelf within it |
| Shelf heading | Illustrated title panel | Plain title with generous gap before filters | Add a discrete Palestinian-brand title band with original folio art |
| Controls | Full-width 44 px search plus small board/class/subject controls | Search inside a roughly 149 px tall panel, up to 133 px on phone | Use compact stacked search and controls, limited to personal scopes |
| Book grid | 5, 5, 4 and 2 portrait columns | One 1178, 1096, 732 or 354 px horizontal card in each term | Use a single portrait shelf with visible semester labels and term filters |
| Cover | About 205 × 274 px desktop and 147 × 197 px mobile | 63 × 84 px at all four viewports | Promote the existing authorized cover to the main card visual |
| Card metadata | Overlay on printed cover, metadata footer | Text and action to the side | Keep the cover unobscured and use a compact Arabic caption with a separate period label |
| Detail | Breadcrumb, cover summary, read button, expanded chapter | Back link, cover summary, all unit rows initially closed | Use a styled breadcrumb and book summary with a selected first unit |
| Chapter actions | Numbered single-open rows and inline creation tiles | Unit details and lesson menus | Retain the Palestinian unit and lesson hierarchy, with concise inline task actions and a clear page-jump button |
| Metadata / readiness | Regional board and ready chips, plus 5 creation options | Teaching scopes, 3 actions gated on review | Keep learner content, authorization and review semantics intact |
| Empty / loading | Observed empty search and temporary zero-count while loading | Generic text status and blank shelf | Show a scoped empty state and accessible shelf-shaped placeholders |

## Extended visual-system baseline

This compares against the already-redesigned Books page at the start of the visual-system pass.

| Surface | Measured reference | Measured local baseline | Action |
| --- | --- | --- | --- |
| Desktop rail | 72 px, detached left rail | 82 px right rail | Keep existing workspace navigation and its active states |
| Desktop title | 144 px wash with WebP illustration | 160 px white panel, 20 px radius | Use a shorter tinted panel and original notebook artwork |
| Desktop search | 1174 × 44 px, 12 px radius | 1144 × 44 px, 7 px radius | Preserve width behavior; polish focus and text alignment |
| Filters | 36 px squares, dark blue selected | Pill chips, light blue selected | Compact personal controls and consistent touch targets |
| Grid/covers | 5/5/4/2 tracks, 205 × 274 px desktop cover | 5/5/4/2 tracks, 201 × 268 px desktop cover | Keep the track rhythm and authentic uncovered jackets |
| Default card | White, 16 px radius, 229 × 350 px | White, 14 px radius, 223 × 363 px | Refine metadata and hover contrast |
| Detail | Pale wash and decorated book summary | 5% blue solid fill and small cover | Add a distinct directional wash and clearer reading button |
| Chapters | 66 px on desktop, 62 px on mobile | 62 px on desktop and mobile, with nested lessons | Keep Arabic lesson hierarchy; refine selected states |
| Actions | 34 px reading pill, 52 px chapter CTA | Product green reading action, standard neutral lesson actions | Introduce reusable personal-library reading and creation variants |
| Empty/loading | No-results state and transient loading | Scoped setup, empty state and shelf placeholders | Preserve authorization; tune muted colors and illustration scale |
| Type | System sans and dense headings | BeIN regular with synthetic weight | Compare four Arabic fonts before implementing |
| Borders/shadows | Thin borders, lift on card hover | Thin borders, 2 px lift | Retain subtle lift and test keyboard focus |
| Mobile | 16 px gutters, 2 tracks, 64 px top header | 18 px gutters, 2 tracks, 67 px bottom rail | Keep existing RTL shell and adapt text sizes for the selected font |

[Measured style records](browser-measurements.json) · [Baseline screenshots](current/visual-system/)
