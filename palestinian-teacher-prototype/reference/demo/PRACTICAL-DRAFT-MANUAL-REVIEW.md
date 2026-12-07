# Practical Training exam — manual teacher review opened

Document: `ba077c3b-f43d-4a62-ab0e-ca1b8e0a7ca1`
Owner: `local-teacher-1`
Type: `exam` · 14 questions · 40 marks · DRAFT / HUMAN_REVIEW_REQUIRED
Open: http://127.0.0.1:5174/app?review=ba077c3b-f43d-4a62-ab0e-ca1b8e0a7ca1

The saved draft is opened in the existing DEV review panel without regeneration.

## Review UI (same panel used before)

- Overall decision: `جاهز كما هو` / `يحتاج تعديل بسيط` / `يحتاج إعادة كبيرة`.
- Per-question feedback for all 14 questions: `صحيح ومناسب`, `سهل جدًا`, `صعب جدًا`, `صياغة غير واضحة`, `غير مرتبط بالدرس`, `إجابة غير صحيحة`, `العلامات غير مناسبة`, `احذف السؤال`.
- `حذف` is recorded as feedback; it does not delete or edit the question.
- Saving requires an overall decision and an explicitly saved document version (v1 is present).

Verified in a real browser against the running app: panel visible, 3 decision buttons, 14 question selects with 8 feedback options each, save enabled after choosing a decision, 0 generation requests, 0 page errors. Screenshot: `reference/demo/practical-draft-review.png`.

## Persistence

Submitting the review writes one append-only row to `document_teacher_reviews` (owner, artifact, version, content fingerprint, timestamp, record). Smart History returns it through `GET /api/grounding/artifacts/<id>/review` and shows it in the history view.

Calibration evidence needs no second write: migration `008_review_calibration_evidence.sql` defines the view `document_review_calibration_evidence`, which joins each review to its exact saved version snapshot. `GET /api/dev/document-review-calibration` exposes those rows with quality metadata and conservative classifications. Reviews are not converted into unsupported per-rule TP/FP labels; rules and thresholds are unchanged.

Current state before teacher input: 0 reviews and 0 calibration rows for this artifact (version 1 exists, so the join is ready).

## Cost

No generation or provider call was made. `ai_usage_events` count and cumulative spend are unchanged at **$0.37907254**.
