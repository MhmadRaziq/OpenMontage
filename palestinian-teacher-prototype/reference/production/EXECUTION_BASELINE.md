# EXECUTION BASELINE — Palestinian Teacher Prototype

Read-only reconciliation of `CURRENT_STATE_AUDIT.md`, `PRODUCTION_MATRIX.json`, and `RISK_REGISTER.md` against the code and databases that the **current manual beta session** actually runs. No source, test, DB, or config file was modified; no provider calls were made. Where the earlier audit is contradicted by later evidence, the correction and its evidence are stated explicitly.

Gates used throughout:

| Gate | Meaning | Typical blockers |
| --- | --- | --- |
| **A — Core Engine Consolidation** | Must finish before expanding to Grades 1–12 or any new document type | duplicated engines, dev/production route divergence, fail-open resolvers |
| **B — Private Production Beta** | Must finish before invited teachers use it | runtime DB integrity, identity, current-path proof, operations |
| **C — Paid Public Production** | Must finish before money or public launch | real payments, deployment, rights, scale, monitoring |

---

## 1. VERIFIED NOW

### 1.1 Runtime identity (traced, not assumed)

| Fact | Evidence |
| --- | --- |
| Beta process | PID 68714 `node .../vite --host 127.0.0.1 --port 5198 --strictPort`, started 2026-12-07 12:50:22 |
| Runtime profile DB | `data/real-beta-session-20261207.sqlite3` — confirmed from the process environment (`LOCAL_TEACHER_DB=...`) |
| Runtime artifact DB | `data/real-beta-session-20261207.sqlite3.artifacts.sqlite3` (`visualDbPath = profileDb + ".artifacts.sqlite3"`) |
| Beware | `server/local/profile-db.ts` defines `defaultProfileDb = "data/teacher-platform.sqlite3"`; any process/script that does not inherit `LOCAL_TEACHER_DB` writes to the other DB |

**Ambiguity resolved (3).** The beta app is **not** using `teacher-platform.sqlite3`. The two databases are separate histories and must never be compared as one dataset.

### 1.2 Runtime DB census (beta)

- `teacher_profiles` 1 (`local-teacher-1`), teaching scopes 1: `grade-11 / specialization-mobile-applications` with subjects `subject-specialization-mobile-applications`, `subject-5a205e6d436becd462c8`, `subject-practical-training`.
- `teacher_document_usage` 11 rows (3 succeeded, 8 failed). `teacher_generation_diagnostics` 8 rows (2 succeeded, 6 failed): 1 worksheet success (terra 4 / luna 1), 1 worksheet `invalid_output`, 4 `REQUEST_ALREADY_COMPLETED`, 1 `NETWORK_ERROR`, 1 `invalid_assessment_quality` (`monthly_exam_response_gates`, terra 2 / luna 1).
- `provider_attempt_diagnostics` 13 rows (12 completed, 1 uncertain `NETWORK_ERROR`); `grounding_attempt_diagnostics` 1 row (completed).
- `teacher_cost_usage` 14 rows: terra settled 1,108,420 reserved / 384,602 actual; luna settled 162,581 / 21,385; one terra and one luna still **uncertain** (no reconciliation).
- Artifacts: **3** artifacts, **5** versions (3 `GENERATED`, 2 `FINAL`), **2** reviews (`READY`), 3 generation-log rows, **7 VALID grounding packs**.
- Every beta artifact is `VISUAL_ONLY`: Smartphone Applications worksheet (1 lesson, 13 pp), Practical Training worksheet (4 lessons, 81 pp), Practical Training monthly exam (4 lessons, 40 marks, `assessmentEngine=monthly_exam`, quality `PASS`/100 with `validationStatus: WARNING`).

### 1.3 Archived/primary DB census (teacher-platform) — correcting the prior audit

The earlier audit reported “0 artifacts / 0 versions / 0 reviews” for the primary DATABASE. The document tables live in the **sidecar** DB and were not empty:

| Table (sidecar `data/teacher-platform.sqlite3.artifacts.sqlite3`) | Count |
| --- | --- |
| `visual_artifacts` | **31** |
| `document_versions` | **47** (31 GENERATED, 6 EDITED, 9 FINAL, 1 LEGACY) |
| `document_teacher_reviews` | **10** (9 `READY`, 1 `MAJOR_EDIT`) |
| `lesson_grounding_cache` | 7 (6 VALID + 1 INVALID) |

Composition of the 31 artifacts: **25 real OpenAI**, 5 `offline-demo-seed`, 1 `development-source-mock`.

- **6 pilot artifacts on `official-375efc827963afb6f9` with `REVIEWED_TEXT_PLUS_VISUAL` grounding** (4 worksheets + 2 monthly exams, 2026-11-28 → 11-30); the assessment engine is recorded on 5 of them. This is real production-route evidence — but under the archived owner `archive-local-teacher-1-before-manual-v1`, in the old DB.
- **19 Grade 11 real artifacts** (4 Smartphone Applications worksheets, 1 Smartphone Applications monthly exam, 14 Practical Training monthly exams, 2026-12-04 → 12-06) — all `VISUAL_ONLY`.
- The live profile `local-teacher-1` owns **1** artifact (12-06, Grade 11 Smartphone Applications worksheet, `VISUAL_ONLY`).

**Consequences.** (a) The reviewed-text production route and the human review/version pipeline are **IMPLEMENTED and have real persisted proof**, contrary to the earlier “unproven” reading. (b) That proof is historical and lives outside the runtime DB. (c) `provider_attempt_diagnostics` / `grounding_attempt_diagnostics` are 0 in the primary DB because those tables post-date most artifacts — an observability gap, not an absence of generation.

### 1.4 Ambiguity 1 — “1/230” vs “7 VALID packs”

Both numbers are correct and measure different things:

| Measure | Value | What it actually is |
| --- | --- | --- |
| Reviewed lesson-span coverage | **1 edition of 230 books**; 13 lessons extracted, **1 HUMAN_REVIEWED** (`ps-edition-af90…/lesson-01-01`) | The only source that satisfies `cachedLessonPackKeys` / readiness |
| Runtime beta cache | **7 VALID packs** | Provider-derived cache rows for 2 Grade 11 assignments, generated by the **dev route**, from page images with `textProvenance: IMAGE_ONLY_NO_EXTRACTED_TEXT` |

The code does **not** treat a pack as coverage unless the lesson is human-reviewed *and* the book is confirmed (`inspectGenerationReadiness`: `BOOK_UNCONFIRMED` → `SOURCE_UNREVIEWED` → `READY`; `cachedLessonPackKeys` throws `source_unreviewed`). Therefore:

- **Usable GroundingPack coverage in the runtime DB = 0 lessons.**
- **Usable GroundingPack coverage in the platform DB = 1 lesson** (`lesson-01-01`; pack identity, schema v2, prompt v2, terra are current).
- The 7 beta packs confer **no** reviewed-source coverage and are not transferable to a normal teacher.

### 1.5 Ambiguity 2 — Grade 11 Smartphone Applications / Practical Training: actual support

Grade 11 is **not fixture-only**. It has real provider artifacts, real review, and real FINAL versions. But it is reachable only through the **dev-only guarded route** (`vite.config.ts` passes `developmentGeneration: localDevelopment`; capability requires `local-teacher-1` + local + `catalog.localDemo.owner`). Normal teachers/production builds cannot reach it: `currentApplicability` is `CURRENT_UNCONFIRMED`, there are no lesson spans, and the client hides lessons without `hasSource` when `developmentAllowed` is false.

| Document type | Smartphone Applications (`official-cef204…`) | Practical Training (`subject-grade11-industrial-smartphone-practical`) |
| --- | --- | --- |
| `worksheet` | IMPLEMENTED; **dev-route proven** (5 real artifacts, incl. 1 FINAL) | IMPLEMENTED; **dev-route proven** (1 real artifact, DRAFT) |
| `monthly_exam` | IMPLEMENTED; **dev-route proven** (1 real artifact) | IMPLEMENTED; **dev-route proven** (15 real artifacts, incl. beta FINAL) |
| `daily_exam`, `daily_exam_2`, `final_exam` | IMPLEMENTED in code path; **never executed** (0 artifacts, 0 diagnostics) | same |
| `lesson_plan` | **NOT IMPLEMENTED on the normal route** (rejected); dev legacy path only, no artifact | same |

Additional facts that must not be lost:

- `subject-practical-training` and `subject-grade11-industrial-smartphone-practical` are **not in the published tree** (`TEACHER-LIBRARY-TREE.json`); they are an operator classification injected by `scripts/add-grade11-practical-subject.ts` and the demo catalog. `mappingOrigin: OPERATOR_SUBJECT_CLASSIFICATION`.
- A dev artifact is indistinguishable from a production artifact except by `visualGrounding.groundingMode: VISUAL_ONLY`, `rightsStatus: unverified_for_commercial_ai_use`, and the hardcoded log value `groundingMode: "VALIDATED_CACHED_PACK"` — which is **false** for dev-override packs.
- The beta Smartphone Applications worksheet is `FINAL` after a `READY` review; the Practical Training worksheet is still `DRAFT`.

Status labels: **IMPLEMENTED (dev-route proven, production-route blocked)**.

### 1.6 Exact route matrix (current code)

| # | Entry | Server branch | Engine / validator stack | Grounding requirement | Persisted evidence | Status |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | Worksheet, any book, normal teacher | `booksHttp` worksheet branch (cached OpenAI) | `generateCachedOpenAI`; assessment engine only if `assessmentEngineApplies` (pilot pin) | `cachedLessonPackKeys`: HUMAN_REVIEWED lesson + current VALID pack identity, for every lesson | 6 pilot artifacts (archived); none for other books | IMPLEMENTED; pilot historically proven; all other books blocked |
| 2 | Worksheet, pilot `official-375…` + `lesson-01-01` | same branch, `useAssessmentEngine: true` | Assessment gates v2.1: schema → evidence → quality → document | same | 5 engine artifacts (Nov 29–30) | IMPLEMENTED, proven historically |
| 3 | `monthly_exam`, non-practical | monthly branch; flag `ALLOW_MONTHLY_EXAM_LIVE_GENERATION` required | `planMonthlyExamLiveRouteFromScope` dry run + monthly response gates; `useAssessmentEngine:false` | one reviewed pack per lesson; **readiness defaults to the pilot-only `grade8ScienceMonthlyReadiness`** | 2 pilot exam artifacts | IMPLEMENTED; effectively pilot-only |
| 4 | `monthly_exam`, Practical Training | monthly branch (same flag check) | same | same default readiness (dev route overrides with `lessonGroundingReady:true`) | 1 beta FINAL (dev route) | dev-proven; normal route blocked |
| 5 | `daily_exam` / `daily_exam_2` / `final_exam` | school-assessment branch | legacy `checkedDraft` + quality engine + school policy metadata; no assessment engine | reviewed pack per lesson | 0 artifacts | IMPLEMENTED BUT NEVER EXECUTED |
| 6 | `lesson_plan` | worksheet branch → `documentType !== "worksheet"` → **400 `unsupported_document_type`** | none | n/a | 1 diagnostic (`source_missing`, dev path) | **NOT IMPLEMENTED** (normal route) |
| 7 | Bare `exam` (no subtype) | explicit 400 | – | – | – | By design |
| 8 | Any task, demo teacher, dev build | dev route (`developmentGeneration`) | legacy pipeline; monthly plan when applicable; readiness forced ready | `prepareDevelopmentLessonPacks`, VISUAL_ONLY, no review | 3 beta + 19 archived artifacts | IMPLEMENTED (dev-only) |
| 9 | Ollama / fixture providers | separate legacy branches | separate | none | none in runtime | LEGACY |

**Ambiguity resolved (4).** There is not one generation engine; there are **five reachable behaviours** (normal worksheet, pilot worksheet engine, monthly planner, school-assessment legacy, dev route) and two that are dead (`lesson_plan` normal, bare `exam`). Only the dev route is currently proven on the runtime DB.

### 1.7 Ambiguity 6 — engine work vs content scale work (definition)

| Engine work (Gate A) | Content scale work (not Gate A) |
| --- | --- |
| Routing, dispatcher, readiness, pack lifecycle | Extracting spans/pages for a book |
| Provenance and artifact labelling | Human review of lessons/pages |
| Idempotency, attempt ledger, diagnostics | Rights clearance |
| Catalog cardinality, resolvers | Per-subject calibration datasets |
| Document-type contract, UI capability surface | Adding grades/subjects to the catalog |
| CI and test coverage | Backfilling reviews for 229 books |

Nothing in Gate A adds a single lesson of coverage; nothing in content scale fixes a route.

### 1.8 Audit corrections (authoritative deltas)

| Prior claim | Reconciled fact |
| --- | --- |
| Primary DB has 0 artifacts/versions/reviews | Sidecar has 31/47/10; the audit queried the main DB file |
| Real provider path “unproven” | 25 real OpenAI artifacts exist (6 reviewed-text pilot, 19 visual-only Grade 11); unproven **on the current runtime DB and normal route** |
| Monthly multi-lesson “not enabled” (`MULTI_LESSON…`) | The constant is **deprecated**; multi-lesson monthly is implemented via one pack per lesson; the real blocker is the default pilot-only readiness lookup and normal-route pack availability |
| Grade 11 is fixture/offline only | Grade 11 is real-provider and human-reviewed, but only through the dev route |
| “7 valid packs” proves grounding | They are dev-route cache rows; reviewed coverage is 1 lesson |
| Beta has 2 successes / 8 attempts | Diagnostics 2/8; usage rows 3/11; both are true of different ledgers |

---

## 2. ENGINE CONSOLIDATION BLOCKERS

**Rule:** an item belongs to Gate A if the same input can produce different validation, labelling, or blocking depending on route/flag/DB. These must be closed before any Grade 1–12 expansion; they are not paid-launch items.

**Risk → gate map (25 audited risks):** Gate A — R-005, R-006, R-007, R-008, R-009, R-011, R-012, R-014, R-015, R-016, R-017, R-018, R-019, R-020, R-024 (catalog half); Gate B — R-002, R-004, R-010, R-022, R-025, new R-DB; Gate C — R-001 (scale half), R-003, R-013, R-021, R-023, R-024 (shipping half).

| ID | Blocker | Evidence | Status | Gate |
| --- | --- | --- | --- | --- |
| **A-1** | Two generation engines with different gates and no persisted route/engine identity | `books.ts` inline branches; `src/lib/generation.ts`/`server/service.ts` skip `runAssessmentValidationGates`; artifacts persist neither gate version nor route | IMPLEMENTED, divergent | A |
| **A-2** | Dev route writes production-shaped artifacts | `developmentGeneration` branch records `groundingMode:"VALIDATED_CACHED_PACK"`, `mode:"real"`, no dev flag; 3 beta artifacts | IMPLEMENTED, mislabelled | A |
| **A-3** | Grounding lifecycle split: readiness is fail-closed but only advisory; execution has a bypass | `inspectGenerationReadiness` checks BOOK_UNCONFIRMED/SOURCE_UNREVIEWED; the client blocks on it, but the dev route prepares unreviewed packs and generates anyway; source resolution runs with `allowUnreviewed`; there is no normal-route pack-preparation path; a fresh DB silently loses packs | IMPLEMENTED, divergent | A |
| **A-4** | Monthly live route is pilot-pinned at the readiness layer | `planMonthlyExamLiveRouteFromScope` default `readiness = grade8ScienceMonthlyReadiness` (only `lesson-01-01`); `books.ts` does not pass a readiness lookup | IMPLEMENTED, pilot-pinned | A |
| **A-5** | Idempotency has no recovery | `REQUEST_ALREADY_COMPLETED` returns 409 and looks up the artifact; missing artifact → dead end; 4/8 beta diagnostics are this state | PARTIAL | A |
| **A-6** | Attempt ledger is not written on every route | 13 provider rows + 1 grounding row in beta; 0/0 in primary despite 31 artifacts; 11 usage rows vs 8 diagnostics (2 early failures and 1 success have none) | PARTIAL | A |
| **A-7** | Two catalogs + fail-open resolvers | `TEACHER-LIBRARY-TREE.json` (12 grades/258 assignments/230 books) vs `content/palestine/catalog.json` (2 grades); `gradeAndSubjectFromScope` falls back to `"science"`; regex grade parsing yields `NaN`; branch/specialization dropped; injects a non-canonical Grade 11 subject | IMPLEMENTED, divergent | A |
| **A-8** | Document-type contract is not one contract | `lesson_plan` is offered in the UI and always 400s on the normal route; daily/final are offered but never executed; `Artifact.type` is a lossy projection; question types are down-converted at persistence | IMPLEMENTED, inconsistent | A |
| **A-9** | Assessment engine is pinned to one pilot lesson | `assessmentEngineApplies` requires `official-375…` + 1 lesson + `lesson-01-01` + `worksheet` | IMPLEMENTED, pilot-pinned | A |
| **A-10** | No application CI; skipped E2E masks route regressions | Root workflow is Python-only; `npm test` excludes e2e/demo/fidelity; 7 E2E files `test.skip(true,"Legacy …")` | NOT IMPLEMENTED | A |

**Non-blocker for Gate A:** the 1/230 coverage number, rights clearance, and payments. They are real, but fixing them does not remove a divergence.

---

## 3. CONTENT COVERAGE

### 3.1 Measured coverage (three independent axes)

| Axis | Value | Meaning |
| --- | --- | --- |
| Books with reviewed lesson spans | **1 / 230** | Only `ps-edition-af90ad4f440bab1d9789` (Grade 8 Science) |
| Reviewed lessons in that book | **1 / 13** (`lesson-01-01`) | The only lesson that can pass the normal readiness gate |
| Book with `currentApplicability = CURRENT_CONFIRMED` among generated books | pilot only | Grade 11 books are `CURRENT_UNCONFIRMED` |
| Runtime cache packs | 7 VALID | **Not coverage** (dev-route visual-only) |
| Books with extraction (`pages.jsonl`) | 302 edition dirs | Extraction is not review and not coverage |

### 3.2 Grade 11 content condition

- The Smartphone Applications and Practical Training books have extraction (`extracted/pages.jsonl`, `lessons.json`, `units.json`), but **no `lesson-spans/` directory, no `review.json`, no `lesson-source/` snapshots**.
- Their artifacts were produced from **rendered page images only** (`groundingMode: VISUAL_ONLY`, `textSource: NONE`, `rightsStatus: unverified_for_commercial_ai_use`).
- The Practical Training subject/assignment exists only in the local operator classification, not in the published tree.

### 3.3 Content scale work (not engine work)

Ordered, measurable, and explicitly outside Gate A:

1. **Pilot hardening data:** fill the remaining 12 lessons of the pilot book (reviewed spans + lesson sources) — target 13/13.
2. **Grade 11 data (if it stays in scope):** add lesson spans, page text provenance, and human review for the Smartphone Applications and Practical Training books; add both subjects/assignments to the canonical tree with an explicit mapping origin.
3. **Breadth:** one grade/subject at a time, with reviews before the book is marked `grounded: true` anywhere.
4. **Rights:** clear `unverified_for_commercial_ai_use` per book before any paid use.
5. **Calibration:** per-subject quality datasets and review sampling; the current calibration is `provisional-semantic-1`, `empiricallyValidated: false`.
6. **Catalog truth:** reconcile ingestion `assignments.json` (361 records) and the published tree (258 assignments) with the subject id space (hashed `subject-<hash>`, Arabic ids, 9-value `SubjectId` union).

**Rule:** no content-scale work item may be used to claim an engine fix, and no engine fix may be counted as coverage.

---

## 4. BETA BLOCKERS

Gate B = what must be true before an invited teacher (not the local demo owner) can use the app and trust what it says. Engine blockers A-1…A-10 are prerequisites; the items below are additional.

| ID | Blocker | Evidence | Status |
| --- | --- | --- | --- |
| **B-1** | The runtime DB is a fresh session file with no pilot packs | Beta cache has 7 Grade-11 packs, 0 pilot packs; platform DB has a current VALID `lesson-01-01` pack; there is no normal-route preparation/copy step | IMPLEMENTED, operationally broken |
| **B-2** | The beta teacher has no working non-dev route | Scope is Grade 11 only; Grade 11 is `CURRENT_UNCONFIRMED` with no lesson spans; the pilot is inaccessible; `cachedLessonPackKeys` throws `source_unreviewed` | IMPLEMENTED, blocked |
| **B-3** | Identity is local/demo-only | Hardcoded `localUsers` (`local-teacher-1..3`, `local-teacher-empty`), SQLite `teacher_local_session`, loopback-only `isLocal()`, optional local account switcher | NOT IMPLEMENTED |
| **B-4** | Provider reliability on the current path is unproven | 3 successes / 11 usage rows; `NETWORK_ERROR`, `invalid_output`, `invalid_assessment_quality`; 4 replays | IMPLEMENTED BUT UNPROVEN |
| **B-5** | Attempt-level observability is incomplete | 3 usage rows without diagnostics; primary DB 0 attempt rows; log/usage/diagnostic ledgers disagree | PARTIAL |
| **B-6** | Cost holds are not reconciled | 1 terra + 1 luna `uncertain`; reserved/actual ≈ 3.1×; no reconciliation worker | PARTIAL |
| **B-7** | Concurrency guard is in-memory | `cachedTeachers` is process-local; no cross-process lock | PARTIAL |
| **B-8** | No restore drill / scheduled backup | 10 ad-hoc files in `data/backups`; backups are manual and unverified | PARTIAL |
| **B-9** | Readiness is not surfaced as capability in the UI | `hasSource` filtering is dev-aware; non-dev users see lesson_plan and daily/final cards that cannot succeed; errors appear at submit | PARTIAL |
| **B-10** | Flags are scattered and default-dependent | 17+ `ALLOW_*`/`VITE_*`/`TEACHER_*`; route reads `process.env` directly in places; the effective path depends on `.env.local` | PARTIAL |

**Not Gate B:** real payments, public deployment, 230-book coverage. They are Gate C.

---

## 5. PAID-LAUNCH BLOCKERS

Gate C = money, scale, legal, and operations.

| ID | Blocker | Evidence | Status |
| --- | --- | --- | --- |
| **C-1** | Payments are fake | Only `FakePaymentAdapter`; checkout returns `fake:true`; `/api/local/fake-payment` accepts client-posted `payment_succeeded`; subscription can be fabricated | NOT IMPLEMENTED |
| **C-2** | No production deployment | No container/proxy/TLS/managed DB/process supervision; `vite` dev server is the runtime | NOT IMPLEMENTED |
| **C-3** | Coverage at scale | 1/230 books reviewed; full-tree subject/grade reconciliation unfinished | PARTIAL |
| **C-4** | Rights are unresolved | `rightsStatus: unverified_for_commercial_ai_use` on every generated artifact and source | NOT IMPLEMENTED |
| **C-5** | Operations are absent | No metrics/tracing/alerting, no rate limiting/login lockout verification, no incident runbook | NOT IMPLEMENTED |
| **C-6** | Quality assurance at scale | One calibration run, `empiricallyValidated: false`; no sampling/audit process; no independent exam review | PARTIAL |
| **C-7** | Document engine under load | Print measurement, history/versioning, and quick edit are implemented but not load-tested; no concurrency proof | IMPLEMENTED BUT UNPROVEN |
| **C-8** | Legacy/demo surface still shipped | `reference/demo` 30+ unindexed docs, root dead scripts, "demo" seeds, legacy 2-grade catalog | LEGACY |

**Rule:** none of C-1…C-8 may be “fixed” by adding a flag. Each needs an owned subsystem and evidence.

---

## 6. FIRST IMPLEMENTATION PHASE (maximum five objectives)

Every objective must **eliminate a divergence** (not add a feature) and must be verifiable without provider spend. Do not start content expansion until all five are closed.

### Objective 1 — One generation dispatcher, one gate order, truthful provenance

**Divergence removed:** A-1, A-2, A-9 (normal vs dev vs pilot engine; artifacts that claim validation they did not receive).

**DoD**
- One server-side pipeline: `resolveDocumentType → plan(route) → requireGrounding(READY) → validate(stack) → generate → persist`.
- Legacy engine becomes a renderer/compatibility layer; every route runs the same ordered gates; no route skips `runAssessmentValidationGates` where it applies.
- Persisted artifact carries `route`, `engineVersion`, `gateVersion`, `groundingMode`, `sourceReviewStatus`, and `devOverride` (boolean).
- `VALIDATED_CACHED_PACK` can only be written when readiness returned `READY`; dev-override artifacts are labelled and cannot be reported as production.
- `assessmentEngineApplies` is no longer keyed on `lesson-01-01`.

**Regression protection**
- Contract test enumerating every reachable route × document type, asserting engine and gate set.
- Persistence test that rejects an artifact missing route/gate metadata.
- Snapshot test that a dev artifact is labelled and a normal artifact is not.
- The 7 skipped E2E files are replaced by active route tests or deleted with an explicit waiver list.

### Objective 2 — One grounding authority and one pack lifecycle

**Divergence removed:** A-3, A-4, B-1 (readiness vs execution; fresh-DB loss; pilot-pinned monthly readiness).

**DoD**
- `inspectGenerationReadiness` and `cachedLessonPackKeys` share one identity/validity function; no second copy.
- Exactly one pack-preparation path (audited command or authenticated route), used by both dev and normal flows; dev override is explicit and cannot satisfy a normal request.
- Normal monthly plans receive a real per-lesson readiness lookup (no `grade8ScienceMonthlyReadiness` default in the request path).
- Switching `LOCAL_TEACHER_DB` produces an explicit “no validated packs” state; it never silently degrades to dev.
- The pilot's current VALID pack is reproducible from source, not an accidental DB artifact.

**Regression protection**
- Table-driven tests for `READY`, `MISSING_GROUNDING_PACK`, `INVALID_PACK`, `SOURCE_UNREVIEWED`, `BOOK_UNCONFIRMED` on both endpoints.
- A test that starts from an empty DB and asserts `cached_grounding_pack_missing` (not 200).
- A test that a pack from another edition/assignment/pdf hash is rejected.
- A restore/copy test proving pack identity survives the move.

### Objective 3 — One idempotency contract and one attempt ledger

**Divergence removed:** A-5, A-6, B-5 (409 replay with no artifact; usage/diagnostic/attempt ledgers disagree).

**DoD**
- `REQUEST_ALREADY_COMPLETED` returns the prior artifact when it exists; otherwise returns `REPLACEMENT_ID_REQUIRED` with a recoverable client action.
- Every generation route writes `provider_attempt_diagnostics` and `grounding_attempt_diagnostics`, including early failures and cached hits.
- Diagnostics, usage, and attempt rows share one request id and are reconciled by a test.
- Uncertain cost holds are reconciled or explicitly surfaced.

**Regression protection**
- Replay tests built from the four beta `REQUEST_ALREADY_COMPLETED` cases.
- A test asserting 1 usage row = 1 diagnostic row = N attempt rows for success and failure.
- A test that a failed request still writes the ledger.

### Objective 4 — One catalog, one resolver, one document-type contract

**Divergence removed:** A-7, A-8 (two catalogs; science fallback; NaN grades; dropped branch; lesson_plan/daily/final dead ends).

**DoD**
- `TEACHER-LIBRARY-TREE.json` is the only catalog; `content/palestine/catalog.json` is deleted or moved under `tests/fixtures`.
- One resolver returns `{profileId, source}` or rejects; no `"science"` fallback; grade parsing is validated; branch/specialization flow into validation.
- One `DocumentType` union; `Artifact.type` is an explicit projection; question types are persisted losslessly.
- Every UI card maps to a route that can succeed for the selected book, or is disabled with a reason. `lesson_plan` is implemented or removed; daily/final are hidden until proven.
- The injected Grade 11 practical subject is either promoted into the canonical tree or explicitly marked local-only in the UI and data.

**Regression protection**
- Tree-vs-ingestion agreement test over ids, grade, subject, status.
- Resolver test over every subject id in the tree (including hashed ids) that asserts no fallback.
- Route-capability test: for each UI card × book state, assert success or a typed, user-facing block — never `unsupported_document_type` from a visible card.

### Objective 5 — One verification gate (CI) for this application

**Divergence removed:** A-10, B-9 (green tests that never execute the real routes; no application CI).

**DoD**
- CI job runs `tsc --noEmit`, `npm test`, and a headless smoke against a mock adapter.
- Route contract suite from Objectives 1–4 runs in CI.
- Coverage manifest: adding a route/document type without a contract test fails the build.
- No test is skipped without a tracked waiver entry.

**Regression protection**
- Required status check on the app.
- A “route inventory” test asserting the router table and the test manifest have the same keys.
- A smoke test that boots the server against a temp DB and asserts the blocked/ready states.

**Phase exit criteria:** all five objectives green, zero provider spend required, no artifact can be produced that lacks route/gate/source provenance, and the pilot path is reproducible from an empty database through the single pack-preparation path.
