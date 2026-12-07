# Saved monthly exam manual review

Document: f96244cd-e806-449c-a3bf-a01024600455
Owner: local-teacher-1
Open: http://127.0.0.1:5174/app?review=f96244cd-e806-449c-a3bf-a01024600455

The existing 14-question monthly exam is opened without regeneration. Use the DEV review panel to choose the overall decision and expand per-question feedback, including INAPPROPRIATE_MARKS / العلامات غير مناسبة. Save explicitly. Removal is feedback, not automatic deletion.

Smart History remains the append-only feedback store. Migration 008 creates document_review_calibration_evidence, joining each review to its exact saved version snapshot. The owner-isolated DEV endpoint GET /api/dev/document-review-calibration exposes these durable calibration observations, including question feedback, quality metadata, freshness, and conservative per-rule classifications. No duplicate write/export is needed for a review to become calibration evidence. Older JSON calibration files remain snapshots. Document acceptance is not converted into unsupported per-rule TP/FP labels. Rules and thresholds are unchanged.

The local server had stopped serving API middleware: /api/local/session and /api/grounding/artifacts returned HTML. Restarting the configured Vite app on port 5174 restored JSON APIs and the existing local-teacher-1 session. External provider activity is disabled in the review server process; no environment file was edited. An unused callback parameter preventing lint was removed without changing prompt content.

Validation: 24 focused history/review/calibration tests, four isolated desktop/mobile browser tests, lint, and TypeScript passed. Browser confirmed monthly_exam, 14 questions, review panel, marks option, no overflow, and zero console errors. The actual saved exam remains unreviewed until the teacher explicitly saves feedback. No content, provider request, approval, or calibration-rule change was made.

Provider calls: 0.
