# Arabic font decision

Playwright rendered the unchanged local Books shelf and book/lesson screens with each font at 1440 × 1000 and 390 × 844. It explicitly loaded each font and measured the same 16 px semibold samples. The captures are in [font-comparison](../font-comparison/).

| Font | “العلوم والحياة” width | Mixed Arabic + RTL + numerals | Visual finding |
| --- | ---: | ---: | --- |
| BeIN | 83 px | 227 px | Most compact, but the supplied regular face relies on synthesized weight |
| Alexandria | 106 px | 291 px | Strong geometric hierarchy and visibly differentiated weights; needs slimmer mobile chips |
| IBM Plex Sans Arabic | 86 px | 249 px | Compact with smooth labels and clean numerals; calmer headline texture |
| Noto Kufi Arabic | 106 px | 288 px | Clear upright headings; compact metadata and nav have a heavier text texture |

All four rendered without horizontal page overflow. Alexandria and Noto Kufi Arabic wrapped the count below the mobile chips in the baseline. Alexandria was selected for the Books workspace for its hierarchy and consistent Arabic/Latin shapes. Use 400–500 for metadata, 500–600 for controls, 600 for cards and 700 for headings. Adjust shelf controls for the wider face. Existing print and PDF typography keep their previous font.

Font comparison specimens came from Google Fonts. Only the selected Alexandria Arabic and Latin variable binaries and their SIL Open Font License are bundled. The runtime uses local assets.

[Alexandria source](https://github.com/google/fonts/tree/main/ofl/alexandria) · [IBM Plex Arabic source](https://github.com/IBM/plex) · [Noto Kufi Arabic source](https://github.com/google/fonts/tree/main/ofl/notokufiarabic)
