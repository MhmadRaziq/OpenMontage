# Asset audit

| Surface | Format and measured size | Role and appearance |
| --- | --- | --- |
| Shelf heading | WebP, 240 × 112 px element | Books and globe at the right, modeled color with a transparent surround, ample whitespace |
| Shelf book jackets | JPEG / PNG, 205 × 274 px desktop | Illustrative cover forms full portrait crop, with separately rendered badges and lower gradient |
| Book detail jacket | JPEG, 94 × 126 px | Smaller portrait at the leading edge of the book summary |
| Detail decoration | WebP, 144 × 96 px | Book stack and globe on the far side of a light wash |
| Navigation and controls | Inline outline SVGs, typically 14, 16, 20 and 28 px | Rounded line icon language. Audited instances had 2 px strokes and no fill. |
| Empty search | In-product no-results state | Observable after a deliberately unmatched query; private crop in `empty-states/` |

The existing authenticated session opened the dashboard directly. Onboarding artwork could not be reached through that session without changing its account state. Only rendered elements and their observable formats were examined. No assets were downloaded for reuse.

Our original artwork is a notebook and loose-leaf cards, drawn in CSS with the existing outline BookOpen icon. Its angles, silhouette, decorative marks and palette are distinct from the reference illustration. Palestinian covers come from the existing authorized library.
