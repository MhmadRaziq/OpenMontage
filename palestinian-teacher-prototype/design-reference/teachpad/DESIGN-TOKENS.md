# Observed TeachPad library tokens

Measurements are from the authenticated light-theme Textbook Library. The complete computed-style records are in [browser-measurements.json](../browser-measurements.json).

| Role | Computed value |
| --- | --- |
| Canvas and card surface | `rgb(255, 255, 255)` |
| Main body text | `rgb(37, 38, 43)` |
| Title in book details | `rgb(15, 23, 42)` |
| Card title / search text | `rgb(30, 41, 59)` |
| Secondary control text | `rgb(51, 65, 85)` |
| Heading accent | `color(srgb 0.0862745 0.466667 1)` |
| Primary button | `rgb(9, 105, 232)` |
| Primary hover | `rgb(7, 90, 199)` |
| Filter/card border | `rgba(226, 232, 240, 0.9)` |
| Hover border | `rgb(197, 221, 255)` |
| Hover card fill | `rgb(248, 255, 255)` |
| Hover card shadow | `0 16px 34px rgba(22, 119, 255, 0.12)`, rounded from the sampled transition |
| Science worksheet tool border | `rgba(167, 243, 208, 0.9)` |
| Mobile header shadow | `0 10px 28px rgba(30, 80, 90, 0.08)` |
| Warning surface | See the trial gradient audit |

The search measured 12 px radius, selectors 8 px, cards 16 px, chapter rows 22 px and reading buttons 9999 px. The inspected default controls and cards had no visible shadow. A focused search returned a zero-opacity shadow and retained its original border at the sampling point. The authenticated account's error and disabled resource states were not observable. No values were inferred for them.
