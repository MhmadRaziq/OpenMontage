# Live AI readiness

**AUTHORIZED CONTENT REQUIRED**

No authorized real material was available in the project or its supplied archives. No new edition was created, no pages were mapped, and no real lesson passed manual review. The synthetic engineering edition remains available. The app and browser QA ran in mock mode. No external model request was made.

## Missing readiness evidence

1. One authorized Grade 7 Mathematics, semester 1 unit with 3–5 lessons, plus its permission record.
2. Source title, organization, filename, edition evidence, checksum and manual lesson-to-page mapping. An unstated edition should remain `unverified` pending confirmation.
3. Comparison of extracted Arabic, math notation, opening and ending boundaries, examples and exercises against the original pages. A named reviewer must approve each span.
4. Real lesson inspection in `/dev/curriculum` and teacher-facing Books validation after import.
5. Exactly three real previews in `/dev/generation-preview`. Confirm relevance and sufficiency, check that no unselected lesson content is present, and recalculate input sizes before deciding whether the contexts are reasonable.

## Technical readiness

The system prompt requires original, curriculum-grounded Palestinian Arabic material, accurate answers and rubrics, configured counts and marks, mathematical notation in its original order, and JSON that matches the supplied schema. An adapter test with a fake transport confirms that instruction-like source text reaches the payload only as lesson data. The test verifies the boundary in code. Model behavior has yet to be tested. Existing fixture tests check exact retrieval and structured output validation.

Curriculum validation, lint, typecheck, all 24 unit tests, all three mock Playwright scenarios in local Chrome, and the production build passed. The browser tests exercised the inspector, generation preview and teacher-facing Books with synthetic data.

These are synthetic baselines for estimating size. Real input sizes cannot be estimated from absent source material.

| Planned test | Mock input estimate | Planning estimate for output |
| --- | ---: | ---: |
| [Worksheet](live-test-candidates/worksheet-summary.md) | ~1,038 tokens | 1,000–2,400 tokens |
| [Exam](live-test-candidates/exam-summary.md) | ~1,308 tokens | 1,400–3,400 tokens |
| [Lesson Preparation](live-test-candidates/lesson-plan-summary.md) | ~991 tokens | 700–1,800 tokens |

See the [manual review checklist](REAL-CONTENT-REVIEW.md). Once the missing evidence is recorded, the owner must authorize the three live calls separately.

NOT READY
