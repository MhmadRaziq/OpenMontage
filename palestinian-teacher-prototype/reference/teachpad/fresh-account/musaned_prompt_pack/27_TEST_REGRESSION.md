# Test + regression pass

Work in `/Users/mac/OpenMontage/palestinian-teacher-prototype`.

Do not add features.

Run:
- `npm run typecheck`
- `npm run lint`
- relevant unit tests
- Playwright for supported tool flows
- responsive checks at 390/412/768/1440

Classify failures:
- real regression
- stale test
- fixture issue
- pre-existing unrelated

Fix only requested-scope regressions.

Do NOT weaken source guards, quotas, auth, isolation, or DRAFT/FINAL lifecycle.

Report exact pass/fail counts. STOP.
