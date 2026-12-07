# Grade 8 Science visual grounding pilot

**Scope:** Grade 8 · العلوم والحياة · Semester 1. Canonical assignment `official-375efc827963afb6f9`, edition `ps-edition-af90ad4f440bab1d9789`.

**Live requests made:** 0. This report records local renderer and fixture-provider results. The live pilot is blocked because the server has no configured `OPENAI_API_KEY` and permission to send this edition’s pages to an external provider has not been established. The edition retains `unverified_for_commercial_ai_use`.

## Source and contract checks

| Case | Selected lesson | Physical PDF pages | Local grounding mode | Text characters | Rendered WebP bytes | Local run | Fixture schema result |
| --- | --- | --- | --- | ---: | ---: | ---: | --- |
| A · Worksheet | المجاهر · `lesson-01-01` | 8–14 | `RECONSTRUCTED_TEXT_PLUS_VISUAL` | 15,545 | 2,037,868 | 7.6 s | Pass · 10 questions, 13 marks |
| B · Selected-lessons exam | المجاهر · `lesson-01-01`; طاقة الحركة · `lesson-02-01` | 8–14 and 50–52 | `RECONSTRUCTED_TEXT_PLUS_VISUAL` | 23,064 | 2,890,792 | 10.2 s | Pass · 14 questions, 20 marks, both lessons represented |
| C · Lesson preparation | الرصد الجوي · `lesson-04-03` | 96–100 | `RECONSTRUCTED_TEXT_PLUS_VISUAL` | 11,258 | 1,275,480 | 5.4 s | Pass · 9 sections, 45 timed minutes |

Each local run used the PDF renderer and made exactly one fixture-provider invocation. All 73 unit/integration tests and 21 mock-only Playwright tests passed, along with lint, typecheck, the curriculum check and the production build. The default context limits accommodate each case in one provider call before any repair. Whole-unit exam scope resolves to physical pages 8–43 without page 44. If the union exceeds the configured limits, the server splits by complete lessons and preserves total marks. A lesson which individually exceeds the limit returns a friendly error. Each image has a 2,400-pixel long edge. Temporary images live outside committed source and are removed at the end of each request.

The server resolves and checks assignment, edition, unit and lesson after local teacher authorization. Requests with browser-provided page lists use only the canonical selection. The verifier checks requested counts, lesson coverage, marks, answers/rubrics, plan timing and whether citations can belong to the selected lesson. The local store preserves the original result and immutable provenance, including the PDF checksum and exact physical pages, alongside the editable draft. Successful results and request logs omit credentials and full source text. Page, lesson and boundary approvals and the pilot activation stamp remain governed by the existing review flow.

## Live quality review

| Criterion | A · Worksheet | B · Exam | C · Lesson preparation |
| --- | --- | --- | --- |
| Live duration, tokens and provider-reported cost | No request | No request | No request |
| Live output schema and citation bounds | Pending | Pending | Pending |
| Arabic quality and textbook terminology | Pending | Pending | Pending |
| Factual and answer correctness | Pending | Pending | Pending for factual assertions and assessment answers |
| Scientific notation | Pending | Pending | Pending |
| Tables, diagrams and visual interpretation | Pending | Pending | Pending |
| Citation-to-claim accuracy and unsupported claims | Pending | Pending | Pending |

For A and B, classify each question as `SUPPORTED`, `PARTIALLY_SUPPORTED`, `UNSUPPORTED` or `INCORRECT` against its cited page and independently check the answer. For C, check every section against its cited pages and review objectives, timing, assessment and homework. In-range citations alone do not establish factual support. Accept only after the live drafts pass review and no accepted sample contains unsupported factual content or incorrect answers.

## Controlled live startup

After permission for external processing of this edition is established, supply the key through the server environment or the ignored local `.env`. The local renderer requires `pdftoppm` and `cwebp`.

```sh
AI_PROVIDER=real AI_PILOT_EXTERNAL_USE_AUTHORIZED=true ALLOW_VISUAL_AI_GROUNDING=true npm run dev:local
```

Open My Books with the local Grade 8 Science teacher. Run A first and review it before continuing with B and then C. Use the existing editor and local SQLite artifacts to inspect the saved results. Mock remains the default and the standard browser suite uses `E2E_MOCK_ONLY=1`.

REAL GRADE 8 TEXTBOOK AI PILOT HAS BLOCKERS
