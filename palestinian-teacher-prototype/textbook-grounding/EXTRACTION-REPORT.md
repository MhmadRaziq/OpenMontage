# Extraction and review

| Measure | Result |
| --- | --- |
| Physical pages | 108 |
| Verified printed folios | 103, mapped individually from the footer. Physical page = printed folio + 4 on those pages. |
| Front matter | Physical 1–5 |
| Unit starts | Physical 6, 48, 64, 84 |
| Unit assessment starts | Physical 44, 61, 82, 101 |
| Back matter starts | Physical 105 |
| Unit and lesson count | 4 units, 13 lessons, 78 lesson pages |
| Page quality | 6 GOOD, 102 PARTIAL, 0 EMPTY, 0 IMAGE_ONLY |
| Detected glyph/control issues | 1,851 across the book |
| Pages flagged with raster figures | 103 |
| Formal review status | 13 AUTO_EXTRACTED, 0 HUMAN_REVIEWED, 0 rejected |

Python and Poppler extract the text layer, footer coordinates and raster image locations. Printed TOC titles were transcribed visually. Numeric TOC entries, unit and review headers, and matching lesson-opening text determine the page spans. The extractor keeps Arabic, equations, notation, and glyph failures as extracted except for layout padding and bidi controls. In-line exercise, example and activity markers are indexed heuristically. Figures remain excluded from generation. The flags detect some extraction damage and cannot certify formula or table alignment. Seven lesson spans with layout-sensitive equations or formulas carry `MATH_EXTRACTION_REVIEW_REQUIRED`.

The private edition folder holds page and lesson text, per-page code-point offsets, provenance, and the review overlay. The local report directory links to the same folder. A rerun preserves `review.json` and rebuilds the reviewed index. The frontend receives only the titles, status and page ranges outside the local review routes. The mock server verifies the edition checksum before retrieval, deduplicates selected physical pages, and chunks long requests without dropping extracted characters.

## Run locally

From the project root, with Python 3 and Poppler available and the private catalog mounted:

```sh
python3 scripts/extract-grounding-pilot.py
ALLOW_AUTO_TEXTBOOK_GROUNDING=true VITE_CURRICULUM_FIXTURE_MODE=0 VITE_GENERATION_MODE=mock npm run dev
```

Inspect `/dev/grounding` and `/dev/curriculum/review/ps-edition-af90ad4f440bab1d9789` on the loopback server. The opt-in enables unreviewed auto-extracted spans for local mock QA only. With the flag off the endpoint requires human-reviewed lesson sources. Production builds do not expose these routes. Shell variables `MAX_SOURCE_PAGES` and `MAX_SOURCE_CHARS` set the chunk budgets, defaulting to 12 pages and 18,000 characters.

Before batch rollout, a reviewer should compare the extracted text and scientific notation on all 13 lessons, decide the title discrepancy, correct or reject damaged source spans, and explicitly approve each passing lesson. The current-applicability evidence and `unverified_for_commercial_ai_use` rights status are separate.
