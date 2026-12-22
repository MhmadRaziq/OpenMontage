# Lesson Plan generation and result evidence

Playwright captured the Musaned flow with a local Grade 11 teacher, the selected Palestinian curriculum lesson, and a deterministic grounded generation fixture. The original TeachPad captures show an English dark-theme session. The Musaned captures use the Arabic RTL interface and its blue accent.

| State | Fresh TeachPad | Musaned 1440 × 1100 | Musaned 390 × 844 |
| --- | --- | --- | --- |
| Generating | [08-generating](../../../../teachpad/fresh-account/lesson-plan/08-generating/full-page.png) | [Desktop](desktop/08-generating.png) | [Mobile](mobile/08-generating.png) |
| Result | [09-result](../../../../teachpad/fresh-account/lesson-plan/09-result/full-page.png) | [Viewer](desktop/09-result.png) · [Document](desktop/09-document.png) | [Viewer](mobile/09-result.png) · [Document](mobile/09-document.png) |
| Editor | [11-editor](../../../../teachpad/fresh-account/lesson-plan/11-editor/full-page.png) | [Desktop](desktop/11-editor.png) | [Mobile](mobile/11-editor.png) |
| Draft history | Save action in the result capture | [Desktop](desktop/history.png) | [Mobile](mobile/history.png) |
| Final approval | Musaned review workflow | [Desktop](desktop/approval.png) | [Mobile](mobile/approval.png) |
| Print and PDF | [13-pdf-downloaded](../../../../teachpad/fresh-account/lesson-plan/13-pdf-downloaded/full-page.png) | [Preview](desktop/13-print-preview.png) · [Approved PDF](desktop/lesson-plan-approved.pdf) | [Preview](mobile/13-print-preview.png) |

The loading card displays the status while the generation request is in flight and gives way to the resulting document. The viewer presents the source context and scrolls vertically through the numbered sections. The existing edit control enables inline editing. Saving records a draft version, and completing the review checks creates a separate approved version. The editor and PDF use the same content. Browser printing and Save as PDF are available after approval. Public sharing remains unsupported.

The Playwright checks cover request-to-result transition, narrow viewport fit, editing, persisted history, review gating, and print invocation. The desktop test also exports the approved document as an A4 PDF.
