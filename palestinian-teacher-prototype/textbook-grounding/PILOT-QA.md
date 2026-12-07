# Textbook grounding QA

I compared every extracted start, end and following page with the rendered official PDF. All 13 of 13 page spans matched the visible lesson boundaries before adjustment. No page range needed adjustment. One display title differs between the contents and the lesson heading. This is recorded below for a reviewer to resolve. The formal review overlay contains **zero approvals**. This audit checked page boundaries and did not certify every line, formula or figure reference for classroom use.

| Sample | Unit | Lesson | Physical PDF | Printed folios | Boundary check |
| --- | --- | --- | --- | --- | --- |
| First | الخلية والحياة | المجاهر | 8–14 | 4–10 | Page 8 opens the lesson. Page 14 closes with its microscope project. Page 15 opens عالم الخلية and is excluded. |
| Middle | الطاقة الميكانيكية | قانون حفظ الطاقة | 57–60 | 53–56 | Page 57 opens the lesson. Page 60 completes its activities and examples. Page 61 begins unit assessment and is excluded. |
| Final | الجبهات الهوائية والرصد الجوي | الرصد الجوي | 96–100 | 92–96 | Page 96 opens the lesson. Page 100 finishes the weather observation project. Page 101 begins unit assessment and is excluded. |

The contents list `الكتل والجبهات والهوائية` for lesson `lesson-04-01`. The heading on physical page 86 reads `الكتل والجبهات الهوائية`. The literal contents title remains in the extraction. The review overlay can record the heading as the display label without changing the source transcription.

## Mock validation

| Workflow | Expected and observed physical PDF pages |
| --- | --- |
| Worksheet | 8–14 only |
| Exam, whole Unit 1 | 8–14, 15–26, 27–33, 34–43 in separate groups. Unit assessment starts on 44. |
| Exam, distinct selected lessons | 8–14 and 50–52. All pages between the selected ranges are excluded. |
| Lesson Preparation | 96–100 only |

The mock engine stores per-lesson page lists and checksums on each artifact and cites pages on generated questions or plan sections. It uses terms drawn from selected pages. These predictable outputs exercise the integration and are unsuitable as ready-to-use assessment content.

Playwright MCP verified the teacher selector, all three editors, the review UI, page-image rendering and the block on direct access to private raw files. The review screenshot contains a textbook page and is a private local artifact.
