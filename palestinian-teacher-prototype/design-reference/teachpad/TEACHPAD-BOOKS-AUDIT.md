# Live TeachPad Textbook Library audit

Playwright opened `https://teachpad.in/`, followed `/signup`, then opened `/login`. The existing authenticated browser session redirected to `/dashboard`. The Books rail link opened `/dashboard/textbooks`. Clicking the Class 8 Science book brought up the detail and chapter views in place, with the same URL. The inspection stopped at the chapter's creation choices. It made no purchase, account or generation changes.

| Observable measure | 1440 × 1000 | 1280 × 800 | 768 × 1024 | 390 × 844 |
| --- | ---: | ---: | ---: | ---: |
| Shelf width | 1208 px | 1128 px | 696 px | 358 px |
| Side offset to first card | 152 px | 112 px | 36 px | 16 px |
| Columns and gap | 5 · 16 px | 5 · 16 px | 4 · 16 px | 2 · 16 px |
| Observed card | 229 × 350 px | 213 × 328 px | 162 × 261 px | 171 × 273 px |
| Observed cover | 205 × 274 px | 189 × 252 px | 138 × 185 px | 147 × 197 px |
| Shelf heading font and line-height | 36 / 40 px | 36 / 40 px | 28 / 36 px | 22 / 27.5 px |
| Search height | 44 px | 44 px | 44 px | 44 px |
| Class selector height | 36 px | 36 px | 36 px | 44 px |
| Book heading font and line-height | 30 / 36 px | 30 / 36 px | 30 / 36 px | 24 / 30 px |
| Collapsed chapter row height | 66 px | 66 px | 66 px | 62 px |

The desktop rail measured 72 px wide, positioned 12 px from the left edge. Tablet and phone showed a 64 px top header with bottom navigation. No horizontal overflow was observed at the four dimensions.

The shelf uses a light illustrated header, a white search-and-filter panel, and image-first tiles. Cards measured 16 px radius with approximately 10 px internal padding. Their visible treatment was a thin neutral border with no box shadow in the measured resting state. Covers were roughly 3:4, with subject and readiness overlays and a darkened base containing class information. Title and subject sit below the cover. Search, board tabs and the class and subject controls sit above the grid. The profile's checkout banner was session-specific.

On opening a book, the content changes to a breadcrumb, an overview panel with cover and primary reading action, and a chapter list. The reading action uses blue. Chapter rows use light borders, white surfaces and a numbered disk. The observed collapsed rows used 22 px rounding. Chapters finished initializing after the initial zero-count state and the first expanded automatically. Selecting a second chapter changed the expanded panel, revealing five creation tiles and a separate full-width reading action. The artwork, branding and wording are reference-only.

The authenticated screenshot directories are local and gitignored. No credentials or browser-session export were stored here.
