# RISK REGISTER — Palestinian Teacher Prototype

Read-only audit. No source, test, DB, or configuration file was modified. Provider calls: **0**.

Severity scale:

| Severity | Definition |
| --- | --- |
| **P0** | Blocks any production use. Must be resolved before a launch decision. |
| **P1** | Blocks production confidence. Launch without it is knowingly accepting a high failure probability. |
| **P2** | Correctness or maintainability risk. Should be resolved before scaling beyond the pilot. |
| **P3** | Hygiene. Resolve opportunistically. |

Likelihood: Low / Medium / High. Impact: Low / Medium / High / Critical.

Linked capabilities reference `PRODUCTION_MATRIX.json`.

---

## P0 — Launch blockers

### R-001 — Grounding data covers 1 of 230 books

- **Severity:** P0
- **Likelihood:** Certain (fixed by data, not probability)
- **Impact:** Critical
- **Areas:** Curriculum, grounding, generation
- **Evidence:** `curriculum-data/catalog/lesson-spans/` contains one edition directory (`ps-edition-af90ad4f440bab1d9789`); `textbook-grounding/pilot.json` pins one assignment; `curriculum-final/TEACHER-LIBRARY-TREE.json` has 230 books.
- **Description:** Teachers can browse 230 books, but only Grade 8 Science can reach a grounded generation. Every other selection fails at readiness (`MISSING_GROUNDING_PACK` / `INVALID_PACK` / `SOURCE_UNREVIEWED`).
- **Failure mode:** A teacher selects a valid book, sees a creation CTA, and receives `cached_grounding_pack_missing` after effort.
- **Mitigation:** Surface per-book grounded readiness in the catalog and disable generation for non-grounded books. Treat grounding coverage as a data roadmap, not a code feature.
- **Linked capabilities:** CUR-02, GRD-01, GEN-01

### R-002 — Real provider path is unproven and unreliable

- **Severity:** P0
- **Likelihood:** High
- **Impact:** Critical
- **Areas:** Generation, provider, reliability
- **Evidence:** Beta DB (`data/real-beta-session-20261207.sqlite3`): 8 generation diagnostics, 2 successes, 6 failures (`NETWORK_ERROR`, `invalid_output`, `REQUEST_ALREADY_COMPLETED` ×4). Primary DB (`data/teacher-platform.sqlite3`): 0 provider attempts, 0 grounding attempts, 0 artifacts.
- **Description:** The strongest persisted evidence shows a 25% success rate, with idempotency replays counted as failures. There is no active real-provider test and no CI execution.
- **Failure mode:** Teachers lose generations mid-flow; retries return 409; cost is spent without a usable artifact.
- **Mitigation:** Run a controlled single-teacher, single-lesson real beta. Require ≥10 consecutive successes with full attempt/grounding/cost rows before enabling any new scope.
- **Linked capabilities:** GEN-01, GEN-03, GEN-12, OPS-02

### R-003 — Payments are fake

- **Severity:** P0
- **Likelihood:** Certain
- **Impact:** Critical
- **Areas:** Billing, entitlement
- **Evidence:** `server/payments/adapter.ts` exposes only `FakePaymentAdapter`; `createCheckout` returns `redirectUrl: input.successUrl` and `fake: true`; `/api/local/fake-payment` is a client-callable event endpoint.
- **Description:** No real money can be collected. Worse, the client can post a `payment_succeeded` event, so subscription state is not trustworthy.
- **Failure mode:** Free unlimited access, fabricated entitlements, no revenue, no audit trail.
- **Mitigation:** Implement a real adapter with signed webhooks and server-side verification. Disable `fake-payment` outside local dev. Gate in production.
- **Linked capabilities:** BIL-04, BIL-05, BIL-03

### R-004 — Identity is local/demo-only

- **Severity:** P0
- **Likelihood:** Certain
- **Impact:** Critical
- **Areas:** Auth, security
- **Evidence:** `server/local/profile-db.ts` hardcodes `localUsers` (`local-teacher-1..3`, `local-teacher-empty`); session cookie is a local SQLite token; `isLocal()` requires loopback; no OAuth/SSO/magic-link path exists.
- **Description:** There is no production identity boundary. Accounts cannot be verified, recovered, or federated.
- **Failure mode:** No real teacher can securely sign in; account takeover via local token if exposed; no password reset.
- **Mitigation:** Add an external identity provider with email verification and recovery. Keep local auth as a dev fixture only.
- **Linked capabilities:** AUTH-01, AUTH-04

### R-005 — Two divergent generation/validation engines

- **Severity:** P0
- **Likelihood:** High
- **Impact:** Critical
- **Areas:** Architecture, validation
- **Evidence:** `src/lib/generation.ts` + `server/service.ts` vs `src/assessment-generation/`; `books.ts` branches inline; the legacy path does not run `runAssessmentValidationGates`; `/api/generate` uses the legacy path.
- **Description:** The same document can pass on one route and fail on another, and stored artifacts do not record which gate version accepted them.
- **Failure mode:** Regressions fixed in one engine reappear in the other; quality claims are route-dependent.
- **Mitigation:** One dispatcher, one gate order, persist `gateVersion` on every artifact; reduce the legacy engine to a renderer adapter.
- **Linked capabilities:** VAL-01, VAL-05, GEN-08, VAL-06

---

## P1 — Production confidence blockers

### R-006 — Monthly exam live generation disabled; multi-lesson not enabled

- **Severity:** P1
- **Likelihood:** Certain
- **Impact:** High
- **Evidence:** `ALLOW_MONTHLY_EXAM_LIVE_GENERATION` and `VITE_MONTHLY_EXAM_LIVE` default off; `MULTI_LESSON_MONTHLY_EXAM_NOT_YET_ENABLED` is an explicit diagnostic.
- **Description:** The flagship exam type is unavailable by default, and multi-lesson exams are explicitly blocked. The only beta success is a single-lesson monthly exam.
- **Mitigation:** Enable only after R-002 and R-005 are resolved; add multi-lesson support with tests, then remove the diagnostic.
- **Linked capabilities:** GRD-06, GEN-03

### R-007 — Idempotency masking without recovery

- **Severity:** P1
- **Likelihood:** High
- **Impact:** High
- **Evidence:** 4 of 8 beta diagnostics are `REQUEST_ALREADY_COMPLETED`; the route returns 409 and only returns the artifact if it can still be found.
- **Description:** Retries look like failures; a completed-but-missing artifact produces an unrecoverable teacher state.
- **Mitigation:** Return the prior artifact from durable storage; otherwise return `REPLACEMENT_ID_REQUIRED` with a client recovery action. Add a regression test from the beta failure set.
- **Linked capabilities:** GEN-10, GEN-11, TST-06

### R-008 — Attempt-level observability absent in the primary DB

- **Severity:** P1
- **Likelihood:** Certain
- **Impact:** High
- **Evidence:** `provider_attempt_diagnostics` = 0 and `grounding_attempt_diagnostics` = 0 in `data/teacher-platform.sqlite3`; migrations 014/015 exist.
- **Description:** The schema exists but the production route does not populate it, so cost and provider failures cannot be reconstructed.
- **Mitigation:** Write attempts on every route, including dev and mock; alert on missing attempt rows.
- **Linked capabilities:** OPS-02, OPS-03, BIL-02

### R-009 — No CI for this application

- **Severity:** P1
- **Likelihood:** Certain
- **Impact:** High
- **Evidence:** `.github/workflows/ci.yml` runs Python `make lint` / `make test` only; it does not reference `palestinian-teacher-prototype`.
- **Description:** Typecheck, unit, and browser suites are local-only. A regression can merge with no automated signal.
- **Mitigation:** Add a job: `npm ci`, `npx tsc --noEmit`, `npm test`, mock-mode headless smoke.
- **Linked capabilities:** OPS-05, TST-01, TST-02

### R-010 — No cost-hold reconciliation worker

- **Severity:** P1
- **Likelihood:** Medium
- **Impact:** Medium
- **Evidence:** `cost_hold_reconciliations` table exists; primary ledger shows terra reserved 134,964 µUSD vs actual 45,890, luna reserved 24,171 vs actual 4,351; no scheduled job found in `server/` or `scripts/`.
- **Description:** Reservations overstate spend by 3–6× and are only settled per attempt. No periodic reconciliation exists.
- **Mitigation:** Add a reconciliation job and alert when reserved/actual drift exceeds a threshold.
- **Linked capabilities:** BIL-02, BIL-06

### R-011 — Subject resolver fails open to `science`

- **Severity:** P1
- **Likelihood:** High
- **Impact:** High
- **Evidence:** `gradeAndSubjectFromScope` defaults to `"science"`; `subjectProfileAliases` covers only two aliases; tree subjects include `biology`, `physics`, `chemistry`, `christian`, `general_science`, plus ~20 hashed ids and Arabic-named ids.
- **Description:** Many catalog subjects will be validated against the science profile, producing plausible but wrong assessments.
- **Mitigation:** Validated resolver that rejects unknown subjects with a typed error; test every tree subject id.
- **Linked capabilities:** VAL-07, TST-05

### R-012 — Test suite masks regressions

- **Severity:** P1
- **Likelihood:** High
- **Impact:** High
- **Evidence:** 7 of 17 E2E specs contain `test.skip(true, "Legacy …")`; `npm test` runs only `tests/*.test.ts` and excludes `tests/e2e`, `tests/demo`, `tests/fidelity`; `tests/e2e/real-provider.spec.ts` is not active.
- **Description:** Removed flows have no replacement coverage, and the default test command cannot catch UI regressions.
- **Mitigation:** Either restore or delete each skipped spec with a named replacement; add browser suites to CI; add one real-provider smoke.
- **Linked capabilities:** TST-02, TST-03

### R-013 — No production deployment artifacts

- **Severity:** P1
- **Likelihood:** Certain
- **Impact:** High
- **Evidence:** No container, reverse proxy, TLS config, managed DB, object storage, or process supervisor in the repo; server binds to `127.0.0.1` only.
- **Description:** The app cannot be deployed as-is. Standing it up requires undocumented manual steps.
- **Mitigation:** Add a deployment plan separately; do not conflate it with the generation proof.
- **Linked capabilities:** OPS-06

---

## P2 — Correctness and maintainability

### R-014 — Two incompatible catalogs

- **Severity:** P2
- **Likelihood:** Certain
- **Impact:** Medium
- **Evidence:** `curriculum-final/TEACHER-LIBRARY-TREE.json` (12 grades, 258 assignments) vs `content/palestine/catalog.json` (2 grades `g7`/`g8`, 2 subjects). Both are shipped; `src/data/curriculum.ts` imports the latter.
- **Description:** Grade ids, subject ids, and shapes differ; no test asserts agreement.
- **Mitigation:** Remove the legacy catalog or convert it to a fixture; add an agreement test.
- **Linked capabilities:** CUR-05, TST-04

### R-015 — Question type down-conversion at persistence

- **Severity:** P2
- **Likelihood:** Certain
- **Impact:** Medium
- **Evidence:** `QuestionType` has 4 values; `blueprintQuestionTypes` has 30+; `QuestionKind` has 10.
- **Description:** Semantic richness is lost when written to `Artifact`.
- **Mitigation:** Persist the blueprint type; derive the legacy kind at render time.
- **Linked capabilities:** DOC-01

### R-016 — Grade parsing by regex accepts `NaN`

- **Severity:** P2
- **Likelihood:** Medium
- **Impact:** Medium
- **Evidence:** `Number(String(selection.gradeId).replace(/^grade-0?/i,""))`; legacy `g7`/`g8` produce `NaN`.
- **Description:** Malformed grade ids reach grade-band logic and fall through silently.
- **Mitigation:** Parse against the catalog; reject unknown ids.
- **Linked capabilities:** VAL-07

### R-017 — Branch/specialization dropped before validation

- **Severity:** P2
- **Likelihood:** High
- **Impact:** Medium
- **Evidence:** `gradeAndSubjectFromScope` returns only `{grade, subject}`; `CurriculumCoordinates` and `teacher_teaching_scopes` carry branch/specialization.
- **Description:** Vocational assessments cannot be validated against their specific profile.
- **Mitigation:** Pass branch/specialization into the assessment input and subject resolution.
- **Linked capabilities:** GEN-04

### R-018 — UI hardcodes the pilot scope

- **Severity:** P2
- **Likelihood:** Certain
- **Impact:** Medium
- **Evidence:** `src/main.tsx` enables the monthly pilot only for `grade-08` + `science` + `lesson-01-01`; `assessmentEngineApplies` pins `official-375efc827963afb6f9`.
- **Description:** The pilot cannot be widened by configuration; it requires code changes.
- **Mitigation:** Move pilot scope into catalog/readiness data.
- **Linked capabilities:** GEN-01, CUR-02

### R-019 — Inconsistent Arabic normalization

- **Severity:** P2
- **Likelihood:** Medium
- **Impact:** Medium
- **Evidence:** `cleanArabic` strips shadda and is applied to labels; comparisons elsewhere do not normalize.
- **Description:** Evidence and source matching can fail on semantically identical Arabic text.
- **Mitigation:** One normalization function used at every boundary; property tests with real Arabic fixtures.
- **Linked capabilities:** VAL-02

### R-020 — Explicit `documentType` required; `task:"exam"` rejected

- **Severity:** P2
- **Likelihood:** Medium
- **Impact:** Low
- **Evidence:** `resolveLiveDocumentType` accepts only `worksheet`/`monthly_exam`; `task:"exam"` → `unsupported_document_type`.
- **Description:** Clients and documentation still speak in tasks; a bare exam cannot be generated.
- **Mitigation:** Deprecate `task` as the selector; require `documentType` everywhere and document it.
- **Linked capabilities:** GEN-05, GEN-07

---

## P3 — Hygiene

### R-021 — Unindexed `reference/demo/` documents

- **Severity:** P3
- **Evidence:** 30+ `GRADE11-*`, `PRACTICAL-*`, `MONTHLY-*` files with no index or freshness marker.
- **Mitigation:** Add an index with date, scope, and verified/unverified status.

### R-022 — Environment flag sprawl

- **Severity:** P3
- **Evidence:** 17+ `ALLOW_*`, `VITE_*`, `TEACHER_*` variables with inconsistent defaults; routes read `process.env` directly.
- **Mitigation:** One server config object; fail fast on invalid combinations.

### R-023 — Root-level dead scripts

- **Severity:** P3
- **Evidence:** `fix_comma.py`, `fix_final.py`, `fix_final2.py`, `fix_line424.py`, `check_line.py` at project root.
- **Mitigation:** Remove or move to `scripts/archive/`.

### R-024 — Legacy catalog still shipped

- **Severity:** P3
- **Evidence:** `content/palestine/catalog.json` in the Vite bundle path.
- **Mitigation:** See R-014.

### R-025 — Unstructured canary logging

- **Severity:** P3
- **Evidence:** `console.log("[assessment-canary] …")` on every server start.
- **Mitigation:** Structured logger with levels.

---

## Risk summary

| Severity | Count | IDs |
| --- | --- | --- |
| P0 | 5 | R-001 … R-005 |
| P1 | 8 | R-006 … R-013 |
| P2 | 7 | R-014 … R-020 |
| P3 | 5 | R-021 … R-025 |

**Overall posture: NOT PRODUCTION-READY.**

The only defensible production statement is: “Grade 8 Science worksheet generation for `official-375efc827963afb6f9` / `lesson-01-01`, with human-reviewed grounding, in local dev.” Nothing else has persisted, reproducible evidence.

### Highest-leverage sequence

1. R-001 coverage surfaced in catalog (prevents wasted teacher effort).
2. R-009 CI + R-012 test honesty (creates a real signal).
3. R-002 real-provider proof (creates trustworthy evidence).
4. R-007 idempotency recovery (removes the dominant failure class).
5. R-011 subject resolver (removes silent wrong-subject generation).
6. R-005 unified dispatcher (stops regressions from reappearing).
7. R-014 catalog unification (removes the second source of truth).
8. R-003 + R-004 payments and identity (independent subsystems; do not gate the generation proof on them).
