# Typography review

The prototype serves the owner-supplied BeIN Normal TTF through a local `@font-face` at weight 400. The stack is `"BeIN", "Noto Sans Arabic", "Tajawal", Arial, sans-serif`. The browser may synthesize heavier weights. Confirm web distribution rights before public deployment.

| Role | Size | Weight and leading |
| --- | --- | --- |
| Page title | 30 desktop, 26 tablet, 23 phone | Strong, compact title |
| Section title | 20 desktop and tablet, 18 phone | Bold |
| Tool title | 16 desktop, 15 phone, 13 compact phone shortcut | Bold |
| Standard UI | 14 | Regular, 1.65 root line height |
| Buttons | 14 standard, 12 compact toolbar | Medium to bold for primary |
| Metadata | 12, with smaller rail labels | Regular, 1.55 for card descriptions |

HTML remains RTL. Standalone math continues to use left-to-right bidi isolation, including `5 - (-2)`, with existing numeral conventions. The inverted physical layout of minus and plus is independent of the surrounding Arabic labels. White paper uses the same font stack in both themes and remains monochrome for printing.

Before public deployment, check BeIN metrics on Linux, Windows and phones, especially Arabic line breaks, exercise numbering and PDF output.
