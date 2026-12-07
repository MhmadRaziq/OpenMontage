# Calibration Pass 1 — Grade 11 Smartphone Applications

Registered the existing teacher approval for monthly exam `f96244cd-e806-449c-a3bf-a01024600455`, review `c33fbd8f-fd0f-4e8a-a32c-3c312fccd8b7`, saved version 1, fingerprint `13383:a95162d`. No new approval was fabricated. The generation artifact remains historically DRAFT; its fresh HUMAN READY decision is registered as APPROVED in calibration evidence.

## Reviewed corpus

Four distinct current documents, not seven review events or historical versions:

- Three approved worksheets: `50d91a70-20cc-4eed-aa2a-41c8c074f48b`, `b63f65be-7c61-499e-887f-ba777f9320f2`, `f5b3299c-2bb7-432c-bdac-b300444c01f2`.
- One approved monthly exam: `f96244cd-e806-449c-a3bf-a01024600455`.
- All belong to local-teacher-1, Grade 11 Smartphone Applications, across two lessons. Latest approval version/fingerprint matches the saved document in every case.
- Historical unreviewed evidence is retained, but excluded from Pass 1. Worksheet and monthly_exam statistics are kept separate.

## Comparison and decision

All four Quality Engine results were PASS, agreeing with document-level acceptance. There are zero blocking findings, zero warning-level findings, and 38 informational review limitations: 35 answer-semantics reminders and three grade/difficulty reminders. Worksheets account for 26 reminders; the exam accounts for 12.

No explicit question-level corrections or per-rule adjudications were submitted. Consequently there are zero confirmed semantic false positives or missed semantic issues, with 38 UNCERTAIN rule-level observations. This means unmeasured, not demonstrated absence of errors. Repeated informational reminders are not false-positive warnings. Precision/recall remain unknown.

The reported oversized emblem was a reproduced UI/print-layout defect, fixed separately. It is preserved as a non-semantic observation and does not justify changing semantic or assessment rules.

No semantic rule has enough repeated adjudicated evidence to change. All semantic thresholds, deterministic grounding, evidence IDs/page association, marks, duplicate detection, answer-key consistency, and exam-specific behavior remain unchanged. Protected source hashes are included in CALIBRATION-PASS-1.json. All database tables were hashed before/after; the pass performed no database writes, document edits, or history changes.

Confidence is high in the recorded approvals/version linkage, low in semantic-rule calibration. Four positives across two lessons, no negative/corrective examples, and one exam are insufficient for threshold tuning or exam-specific inference.

Next: collect more independently reviewed monthly exams and specific question-level corrections/rejections, with explicit reasons, before proposing rule changes. Keep subtype and lesson separation.

Outputs: CALIBRATION-EVIDENCE.json (registered evidence/statistics), CALIBRATION-PASS-1.json (current reviewed-only results), REVIEW-<artifactId>.json (individual references). Existing snapshots/history and prior feedback are preserved.

Validation: 17 focused review/calibration tests passed; lint and TypeScript passed. Provider calls: 0.
