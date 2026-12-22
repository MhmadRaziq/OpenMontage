# Worksheet result and editor evidence

Playwright used the isolated catalog and generation fixture, then exercised the application’s document history and approval paths. Desktop is 1440 px wide. Mobile is 390 px wide. These screenshots show the same UI states as the [fresh TeachPad Worksheet captures](../../../../teachpad/fresh-account/worksheet/flow.json), with Palestinian curriculum content, Arabic RTL, and Musaned styling.

| State | Desktop | Mobile |
| --- | --- | --- |
| Generating | [Desktop](desktop/worksheet-generating.png) | [Mobile](mobile/worksheet-generating.png) |
| Student result | [Canvas](desktop/worksheet-result.png) | [Canvas](mobile/worksheet-result.png) |
| Answer key | [Canvas](desktop/worksheet-answer-key.png) | [Canvas](mobile/worksheet-answer-key.png) |
| Marking scheme | [Canvas](desktop/worksheet-marking-scheme.png) | [Canvas](mobile/worksheet-marking-scheme.png) |
| Print preview | [Dialog](desktop/worksheet-print-dialog.png) | [Dialog](mobile/worksheet-print-dialog.png) |

The test saved an edit as a draft, confirmed that an unreviewed answer blocked final approval, reviewed the changed question, then verified the FINAL version and generated an [A4 test PDF](desktop/worksheet-approved.pdf) from the approved content. Worksheet has no equivalent of the captured public-share dialog.
