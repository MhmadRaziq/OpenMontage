# Color and gradient comparison

[Browser-rendered swatches](comparisons/colors.png) · [Numerical browser audit](browser-measurements.json)

| Role | TeachPad light reference | Final My Books light |
| --- | --- | --- |
| Canvas | `rgb(255,255,255)` | `rgb(248,250,253)` |
| Shelf card | `rgb(255,255,255)` | `rgb(255,255,255)` |
| Main ink | `rgb(37,38,43)` | `rgb(23,35,56)` |
| Border | `rgba(226,232,240,.9)` | `rgb(219,227,241)` |
| Accent | `rgb(9,105,232)` reading primary | `#4056aa` shelf accent and `#334a9e` strong accent |
| Shelf heading | Horizontal, white to blue at 60% alpha | 115°, pale indigo at 0% to white at 68% |
| Reading | Reference compact reading control is solid; chapter CTA is cyan/blue/violet, stops at 0/50/100% | 125°, dark indigo / muted indigo / slate-blue, stops at 0/63/100% |
| Book cover | Dark alpha fade under metadata | Printed jacket with metadata below |
| Creation colors | Five independent multistop cards | Three mint, lilac and periwinkle controls with distinct icons |

The pair uses computed browser values. Alpha colors in the swatches render over the common report surface. Differences in the render are also influenced by the real book artwork, the workspace's blue-gray shell and the session-specific TeachPad checkout notice.
