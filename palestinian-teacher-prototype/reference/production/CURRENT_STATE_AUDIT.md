# CURRENT STATE AUDIT — Palestinian Teacher Prototype

Read-only production audit. No source, test, DB, or configuration file was modified.
No Terra, Luna, payment, or other provider was called. Provider calls for this audit: **0**.

Scope of evidence:

- Git: branch `main`, HEAD `a1048ddbecbc1122ee506ecae9c77e46f463235a`, 85 changed paths under `palestinian-teacher-prototype/`.
- Type gate: `npx tsc --noEmit` exits **0**.
- Databases inspected read-only: `data/teacher-platform.sqlite3`, `data/teacher-platform.sqlite3.artifacts.sqlite3`, `data/real-beta-session-20261207.sqlite3(.artifacts)`.
- Code, tests, migrations, catalog data, and persisted diagnostics only. No status document was trusted as ground truth.

Status vocabulary used throughout:

| Status | Meaning |
| --- | --- |
| **IMPLEMENTED** | Code path exists, is wired into a reachable route, and is exercised by at least one automated or persisted-run artifact. |
| **PARTIAL** | Path exists but only one narrow case is wired, or a critical part is stubbed/disabled. |
| **LEGACY** | Code exists but is superseded by a newer path and/or only referenced by skipped/obsolete tests. |
| **NOT IMPLEMENTED** | No working path; may exist as type, fixture, or dead reference only. |
| **IMPLEMENTED BUT UNPROVEN** | Code path exists and typechecks, but no trustworthy production evidence (real run, non-skipped test, or persisted artifact) proves it works. |

---

## A. Architecture

### A.1 Runtime topology

```
Browser (React 19 + Vite 6, TS 7)
  │  /api/local      → local identity, profiles, usage, checkout
  │  /api/curriculum → catalog, books, preferences
  │  /api/grounding  → readiness, generation, artifacts, review, history
  │  /api/generate   → standalone generation server
  ▼
Node HTTP server (127.0.0.1:8787, server/index.ts → server/http.ts)
  ├── server/local/          identity, SQLite profile DB, sessions, artifacts, ledger
  ├── server/curriculum/     catalog, textbook, grounding packs, generation routes
  ├── server/usage/          quota + cost ledger
  ├── server/payments/       subscription store + FakePaymentAdapter
  └── src/                   shared domain, assessment engine, document engine
  ▼
SQLite
  ├── data/teacher-platform.sqlite3 (+ .artifacts.sqlite3)
  ├── data/real-beta-session-20261207.sqlite3 (+ .artifacts)
  └── 15 migrations (001–015)
```

Facts:

- The server is loopback-only (`listen("127.0.0.1")`, `isLocal()` checks both host and socket address).
- Vite dev proxy routes `/api/local`, `/api/curriculum`, `/api/grounding`, `/api/generate` to `GENERATION_PORT` (default 8787), but the standalone server only owns `/api/generate`; the three curriculum/grounding/local APIs are Vite middleware plugins in dev and are routed through `server/http.ts` in standalone mode.
- There is **no production deployment topology** in this repository: no container, no reverse-proxy config, no managed DB, no object storage, no process supervision.
- `.github/workflows/ci.yml` at the OpenMontage repo root is a Python-only pipeline (`make install-dev`, `make lint`, `make test`). It **does not** run any `palestinian-teacher-prototype` typecheck, unit test, or Playwright suite.

### A.2 Layer responsibilities

| Layer | Directory | Responsibility |
| --- | --- | --- |
| UI | `src/features/`, `src/main.tsx` | Dashboard, creation wizard, editor, document workspace, books library, onboarding, plans |
| Shared domain | `src/types.ts`, `src/lib/` | Artifact, Question, Scope, Config, generation contract, request canonicalization |
| Assessment engine (new) | `src/assessment-generation/` | Prompt compiler, schemas, response gates, validators, live-route dry runs |
| Assessment style | `src/assessment-style/` | Blueprint, grade bands, subject profiles, school assessment schemes |
| Document engine | `src/document-engine/` | Adapters, renderers, print/presentation, marks, headers, comparison |
| Server orchestration | `server/curriculum/` | Catalog access, textbook repository, grounding, generation routes, readiness |
| Identity / persistence | `server/local/` | Sessions, profiles, artifacts, preferences, history, ledger |
| Quota / billing | `server/usage/`, `server/payments/` | Entitlement, cost reservation, subscription lifecycle |
| Curriculum ingestion | `curriculum-ingestion/`, `official-recovery/` | Offline pipeline that emits `curriculum-final/TEACHER-LIBRARY-TREE.json` and lesson spans |

### A.3 Data sources of truth (there are several)

1. `curriculum-final/TEACHER-LIBRARY-TREE.json` — 12 grades, 258 assignments, 230 books. Used by server (`books.ts`, `textbook.ts`, `profile-db.ts`).
2. `curriculum-data/catalog/assignments.json` — 361 raw assignment records, the ingestion-side source.
3. `content/palestine/catalog.json` — a **separate legacy mini-catalog**: 2 grades (`g7`, `g8`), 2 subjects, 2 book editions, 1 semester. Imported by `src/data/curriculum.ts`.
4. `curriculum-data/catalog/lesson-spans/<edition>/` — lesson spans and page text. **Only one edition exists**: `ps-edition-af90ad4f440bab1d9789` (Grade 8 Science pilot).
5. `textbook-grounding/pilot.json` — pins assignment `official-375efc827963afb6f9` / edition `ps-edition-af90ad4f440bab1d9789` / 108 pages / sha256 `4c343a5e…`.

This is a five-way catalog surface with two independently maintained "catalog JSON" shapes. Section B and F quantify the divergence.

---

## B. Domain model

### B.1 Canonical (intended) model

```
Grade → Branch → Specialization → Semester → Subject → BookEdition → Assignment → Unit → Lesson → Page
Teacher → Profile → TeachingScope(+Subjects) → Session
Artifact (worksheet | exam | lesson_plan) → Sections[] / Questions[]
GroundingPack(per lesson) → GenerationRequest → ProviderAttempt → CostReservation
DocumentHistory → Version[] → Review[] → CalibrationEvidence
```

`src/types.ts` defines the persisted artifact shape: `Artifact` with `type: Task`, `scope: Scope`, `questions: Question[]`, `sections: Section[]`, `generationMeta` (mode/provider/model/quality/visualGrounding/coveragePages/cachedGrounding), `sourceSnapshot`, `curriculumSnapshot`, `documentHeader`, `printSettings`, `printReadiness`.

### B.2 Competing types for the same concepts

| Concept | Canonical type | Competing definitions | Loss / risk |
| --- | --- | --- | --- |
| Task / document type | `Task = "worksheet" \| "exam" \| "lesson_plan"` (`src/types.ts`) | `DocumentTypeId = "worksheet" \| "quiz" \| "monthly_exam" \| "midterm_exam" \| "final_exam"` (`assessment-style/types.ts`); `schoolAssessmentTypes = "daily_exam" \| "monthly_exam" \| "daily_exam_2" \| "final_exam"` (`school-assessments.ts`); `LiveDocumentType` (`generation-contract.ts`) | `quiz`, `midterm_exam`, `daily_exam*` have no `Task` equivalent; `exam` collapses all exam variants; `lesson_plan` has no assessment profile. |
| Question type | `QuestionType = "mcq" \| "true_false" \| "short" \| "problem"` (`src/types.ts`) | `QuestionKind` (10 values, `document-engine/types.ts`); `blueprintQuestionTypes` (30+ values, `assessment-style/types.ts`) | Artifacts must down-convert rich blueprint kinds (`proof`, `experiment`, `oral_response`, `parsing`, …) into 4 persisted kinds; semantics lost at persistence. |
| Selection | `Selection = {gradeId, subjectId, semesterId, unitId, lessonId}` (`src/types.ts`) | `CurriculumCoordinates` (13 optional fields: branchId, specializationId, assignmentId, unitIds, lessonIds), `Scope` (labels + bookEdition), `AssessmentScope` (`path: academic\|vocational`, `industrial`, `vocationalSubject`) | Three coordinate systems with different required fields; router accepts a superset and silently ignores unknowns. |
| Subject | Curriculum `subjects: Label[]` from tree | `SubjectId` union of 9 (`science`, `mathematics`, `arabic`, `english`, `islamic`, `social_studies`, `technology`, `vocational`, `practical_training`) + `subjectProfileAliases` for `subject-specialization-mobile-applications` and `subject-practical-training` | Tree subject ids include `biology`, `physics`, `chemistry`, `christian`, `general_science`, plus **~20 hashed ids** (`subject-aad37fef…`) and Arabic-named ids (`العلوم الحياتية`, `العلوم المهنيّة \| نظري`). Aliasing is required, and unaliased ids fall back to `science` in `gradeAndSubjectFromScope`. |
| Grade | Tree `grade-01 … grade-12` | `GradeBandId = "grades-1-4" \| "grades-5-7" \| "grades-8-10" \| "grades-11-12"`; UI `g7`/`g8` in legacy catalog | Grade identity is parsed with `String(...).replace(/^grade-0?/i,"")`; legacy `g7`/`g8` parse to NaN. |
| Source provenance | `VisualGroundingProvenance` | `CurriculumSnapshot` (`Assignment["provenance"]`), `SourceSnapshot`, `GroundedSnapshot` | Four provenance shapes; `sourceSnapshot` and `curriculumSnapshot` can disagree. |

### B.3 Aliases and silent normalization

- `subjectProfileAliases` maps curriculum ids to profile ids; anything else is cast directly (`raw as SubjectId`) with no runtime validation.
- `gradeAndSubjectFromScope` defaults a missing subject to `"science"`.
- `cleanArabic` strips shadda (`\u0651`) on every label; the same function is applied to catalog labels, so comparisons are only safe if both sides use it.
- `canonicalizeTeacherGenerationRequest` rewrites practical-training payloads before validation; this is the only request shape that is canonicalized.
- Identity aliases: `local-teacher-1..3`, `local-teacher-empty`, plus `demoTeacherId` and `vocationalFixture`; `localUsers` is hardcoded.

### B.4 Known data loss points

1. **Question down-conversion** to 4 persisted types (B.2).
2. **Exam-type collapse**: server resolves only `worksheet` and `monthly_exam`; a bare `task="exam"` is rejected as `unsupported_document_type`.
3. **Subject fallback** to `science` on unknown ids hides catalog gaps.
4. **Grade parsing** by regex silently accepts malformed ids.
5. **Branch/specialization** exist in `CurriculumCoordinates` and in `teacher_teaching_scopes`, but the assessment engine receives only grade + subject (`gradeAndSubjectFromScope`), so vocational specificity is dropped before validation.
6. **Practical-training detection** is by subject id equality only, not by branch/specialization.

---

## C. Generation path

### C.1 Reachable entry points

| Route | Handler | Notes |
| --- | --- | --- |
| `POST /api/grounding/readiness` | `books.ts` | Read-only pack inspection; no provider calls. |
| `POST /api/grounding/generate` | `books.ts` | Main generation entry. |
| `POST /api/generate` | `server/http.ts` | Standalone generation server for mock/real provider. |
| `GET/POST /api/grounding/artifacts[/:id]` | `books.ts` | List/update artifacts. |
| `GET/POST /api/grounding/artifacts/:id/review` | `books.ts` | Dev-only review calibration. |
| `GET/POST /api/grounding/artifacts/:id/history` | `books.ts` | Save/finalize/restore/duplicate. |
| `GET/POST /api/curriculum/preferences` | `books.ts` | Teacher preference memory. |

### C.2 Actual `/api/grounding/generate` trace

```
1. Content-type + origin + local-only checks
2. If subjectId === practical_training → canonicalizeTeacherGenerationRequest
3. Development-generation branch (local dev only):
     - developmentSelectionAllowed(capability, selection, ownerId)
     - resolve DevelopmentGrounding
     - assertPracticalAssessmentRequest(input)
     - schoolPolicyForScope
     - inspectGenerationReadiness(developmentOverride)
     - prepare missing packs via prepareDevelopmentLessonPacks
     - plan monthly exam dry run (if monthly/practical)
     - generateCachedOpenAI(singleGenerationAttempt:true, legacyWorksheetPilotQuality:false,
         normalizeEvidencePages:true, targetedEvidenceRepair:true, maxEvidenceRepairs:5)
     - withSchoolAssessment → record artifact
4. Production-ish branch:
     - monthlyEnabled = ALLOW_MONTHLY_EXAM_LIVE_GENERATION
     - resolveLiveDocumentType(payload)
     - reject bare task="exam"
     - reject monthly when disabled
     - canTeacherAccessAssignment(selection)
     - require local request + configured provider + authorized external use
     - x-generation-request-id (UUID) required
     - claimLogical(teacher, token, fingerprint) → CONFLICT / IN_PROGRESS / COMPLETED / FAILED
     - concurrency: cachedTeachers set; >3 concurrent teachers → 429 backend_busy
     - resolveGrounding(payload) (textbook repository)
     - if monthly/practical: cachedLessonPackKeys + planMonthlyExamLiveRouteFromScope, require READY
     - generateCachedOpenAI(...)
     - withSchoolAssessment (practical only)
     - record artifact, finishLogical
```

### C.3 Provider path

- `openAIResponses(key)` uses OpenAI Responses API, `store:false`, `maxRetries:0`, 85 s timeout, `redirect:"error"`.
- Models: `gpt-6-luna` (generation), `gpt-6.1-terra` (grounding), fallback `gpt-6.1-terra`.
- Every call must carry `generationRequestId`; otherwise `PILOT_COST_ESTIMATE_UNAVAILABLE`.
- Cost guard: `executeGuardedOpenAIRequest` + `openAIPilotStore` reserve max cost before call and settle after.
- `teacherCostAdapter` labels calls `terra` or `luna` by comparing `call.model` to the grounding model.
- Response validation: strict JSON schema (`json_schema`, `strict:true`), `incomplete`/`max_output_tokens` → `OUTPUT_LIMIT_EXCEEDED`, non-JSON → `invalid_output`.
- Grounding packs are cached in `lesson_grounding_cache` and validated against assignment/edition/sha256/lesson/pages/provider/model/schema/prompt version.

### C.4 Non-mock provider proof

No code path in this repository proves a successful end-to-end real-provider generation from a clean slate. The only persisted real attempts are in `data/real-beta-session-20261207.sqlite3` (Section H). Provider attempts in the primary DB are **0**.

### C.5 Generation modes

| Mode | Switch | Behavior |
| --- | --- | --- |
| mock | `VITE_GENERATION_MODE=mock` (default in `.env.example`) | No provider; fixture output. |
| local ollama | `AI_PROVIDER=ollama` | Loopback only, `OLLAMA_NO_CLOUD=1`. |
| development OpenAI | local Vite dev + `developmentGeneration` capability | Bypasses human-review gate; still requires `ALLOW_EXTERNAL_TEXTBOOK_AI`. |
| real OpenAI | `OPENAI_API_KEY` + `ALLOW_EXTERNAL_TEXTBOOK_AI=true` | Requires cached grounding packs + human-reviewed source. |

---

## D. Capability inventory

Legend: **I** IMPLEMENTED, **P** PARTIAL, **L** LEGACY, **N** NOT IMPLEMENTED, **U** IMPLEMENTED BUT UNPROVEN.

### D.1 Curriculum and selection

| Capability | Status | Evidence |
| --- | --- | --- |
| 12-grade / branch / specialization catalog tree | I | `TEACHER-LIBRARY-TREE.json`: 12 grades, 258 assignments, 230 books |
| Teacher→scope persistence | I | migrations 001, `teacher_teaching_scopes`, `teacher_scope_subjects` |
| Content-first selection UI | I | `src/main.tsx` + `tests/e2e/new-teacher-journey.spec.ts` |
| Per-lesson page spans | P | exactly **1** edition has lesson spans (`ps-edition-af90ad4f440bab1d9789`) |
| Book availability / rights display | I | `unavailable[]`, `rights`, `validUrl` host allowlist |
| Legacy 2-grade catalog | L | `content/palestine/catalog.json` used only by `src/data/curriculum.ts` |

### D.2 Grounding

| Capability | Status | Evidence |
| --- | --- | --- |
| Grounding pack schema + cache | I | `grounding-pack.ts`, `lesson_grounding_cache` (7 rows in both DBs) |
| Readiness inspection | I | `generation-readiness.ts`, `/api/grounding/readiness` |
| Pack identity/version validation | I | `packIdentity`, `validatePack`, provider/model/schema/prompt checks |
| Human-review fail-closed gate | I | `SOURCE_UNREVIEWED`, `BOOK_UNCONFIRMED` |
| On-demand pack preparation | P | dev branch only (`prepareDevelopmentLessonPacks`); requires external-use authorization |
| Multi-lesson pack union | P | used by monthly exam dry-run; multi-lesson monthly exam **explicitly disabled** (`MULTI_LESSON_MONTHLY_EXAM_NOT_YET_ENABLED`) |
| Terra→Luna fallback | I | `fallback` model + `cachedGrounding.fallbackUsed` metadata |

### D.3 Assessment generation

| Capability | Status | Evidence |
| --- | --- | --- |
| Worksheet generation (pilot lesson) | U | only `assignment official-375efc827963afb6f9` + `lesson-01-01` is wired to the new engine (`assessmentEngineApplies`) |
| Worksheet generation (general) | P | legacy route works for other selections, but no pinned evidence |
| Monthly exam generation | P/U | route exists; live generation off by default; beta DB: 1 success, 4 failures |
| Practical training monthly exam | P | dedicated blueprint + validators; only dev/practical branch bypasses monthly flag |
| Daily exam / daily_exam_2 / final exam | N | declared in `schoolAssessmentTypes`, no live route |
| Quiz / midterm exam | N | declared in `DocumentTypeId`, no route |
| Lesson plan | L | `Task` includes it; beta diagnostic shows `lesson_plan` failed `source_missing` |
| Prompt compiler + structured schema | I | `compileAssessmentPrompt`, `tests/assessment-prompt-quality.test.ts` |
| Targeted evidence repair | I | `repairEvidenceDraft`, max 5 repairs in dev branch |
| Idempotent request claim | I | `claimLogical`; beta shows `REQUEST_ALREADY_COMPLETED` on retry |
| Cost reservation / settlement | I | `teacher_cost_usage`, guarded OpenAI store |

### D.4 Document engine

| Capability | Status | Evidence |
| --- | --- | --- |
| Adapter from assessment response → Artifact | I | `structured-adapter.ts`, `adapter.ts` |
| Student/teacher render modes | I | `RenderMode`, `printSettings.showAnswers` |
| Print readiness / measurement | P | `printReadiness` with `measured` flag; layout overflow logic exists but measurement depends on client |
| Presentation view | I | `presentation.ts`, `practicalPartTitles` |
| Comparison rendering | I | `comparison.ts` |
| Monthly exam document | I | `monthly-exam-document.ts`, `monthly-exam-preview.ts` |
| Visual resources | P | `visual-resource.ts`; `visual_artifacts` = 3 in beta DB, 0 in primary |
| Version history | I | `document-history.ts`, 5 versions in beta DB |
| Teacher review / calibration | P | 2 reviews in beta DB; review route is dev-only |
| Quick edit | I | `quick-edit.ts`, `QuickEditPanel.tsx` |

### D.5 Identity, quota, billing

| Capability | Status | Evidence |
| --- | --- | --- |
| Local session auth | I | `teacher_local_session` cookie, scrypt, `teacher_login_attempts` |
| Registration + profile + onboarding | I | migrations 001, `OnboardingV1.tsx` |
| Demo / fixture accounts | I | `localUsers`, `demoTeacherId`, `vocationalFixture` |
| External identity (SSO/OAuth) | N | none |
| Trial/monthly quota | I | `usageConfig`, `teacher_document_usage` (3 rows primary) |
| Cost ceiling | I | `teacher_cost_usage`, reservation + settlement |
| Subscription lifecycle | I | migrations 011–012, `resolveSubscription` |
| Payment checkout | U | `FakePaymentAdapter` only; redirects to success URL, `fake:true` |
| Real payment provider | N | no Stripe/PayPal/… |
| Beta quota override | P | env-gated, disabled in production |

### D.6 Operations

| Capability | Status | Evidence |
| --- | --- | --- |
| Generation diagnostics | I | migration 013, `teacher_generation_diagnostics` |
| Provider attempt diagnostics | P | migration 014; primary DB has **0** rows; beta has rows |
| Grounding attempt diagnostics | P | migration 015; primary DB has **0** rows |
| Cost hold reconciliation | P | `cost_hold_reconciliations` table; no scheduled job found |
| Backup | I | `db:backup`, `data/backups/` |
| CI for this app | N | root CI is Python-only |
| Production deployment | N | none in repo |
| Observability (metrics/tracing) | N | only SQLite diagnostics + stdout canary log |

---

## E. Subject / grade special cases

1. **Pilot pin**: the new assessment engine applies only to
   `scope.provenance.assignmentId === "official-375efc827963afb6f9"`,
   exactly one lesson, `lessonId === "lesson-01-01"`, and `task === "worksheet"` (`assessmentEngineApplies`).
2. **Grade 8 Science UI special case**: `src/main.tsx` enables the monthly pilot only for
   `gradeId === "grade-08" && subjectId === "science" && lessonId === "lesson-01-01"`.
3. **Practical training**: `subject-practical-training` is mapped to profile `practical_training`; it has its own Kotlin blueprint, its own `validatePracticalTraining` (placeholder-code detection), and is allowed to run monthly generation regardless of the monthly flag.
4. **Vocational / mobile applications**: `subject-specialization-mobile-applications` → `vocational`. Branch/specialization are otherwise dropped before validation.
5. **Subject alias fallbacks**: any unknown curriculum subject silently becomes `science`.
6. **Grade-band mapping**: `grades-1-4`, `grades-5-7`, `grades-8-10`, `grades-11-12`. Grade 11/12 readiness/canary artifacts exist under `reference/demo/GRADE11-*` but are fixtures and manual-review docs, not a live route.
7. **Legacy g7/g8 catalog** (`content/palestine/catalog.json`) does not use `grade-XX` ids and is incompatible with `gradeAndSubjectFromScope`.
8. **Christian education** (`christian`, 21 assignments) has no `SubjectId` profile; it falls back to `science`.
9. **Biology / physics / chemistry** are separate curriculum subjects but have no `SubjectId`; they fall back to `science`.
10. **General science** (`general_science`) likewise falls back.

These are correctness hazards, not cosmetic: several catalog subjects will be validated against the wrong subject profile.

---

## F. Contract divergence

### F.1 Two generation contracts

| Aspect | Legacy (`src/lib/generation.ts` + `server/service.ts`) | New (`src/assessment-generation/`) |
| --- | --- | --- |
| Input | `GenerationInput` (scope/config/selection) | `StructuredGenerationRequest` + `LiveRouteDryRun` |
| Validation | `validateDocument` / `validateCitedDocument` | `runAssessmentValidationGates` (schema → evidence → quality → document) |
| Question model | 4 persisted types | 30+ blueprint types |
| Grounding | page text + citations | `GroundingPack` per lesson + evidence catalog |
| Repair | document-level regeneration | targeted single-question/section repair |
| Version | implicit | `assessment-validation-gates-v2.1`, blueprint `monthly-exam-blueprint-v1` |
| Used by | `/api/generate`, general worksheets | pilot worksheet, practical monthly, dev branch |

Both are live depending on selection. There is no single dispatcher with an explicit compatibility contract; `books.ts` branches inline.

### F.2 Request canonicalization gaps

- Only practical-training payloads go through `canonicalizeTeacherGenerationRequest`.
- `resolveLiveDocumentType` accepts `documentType` from the client verbatim when it is a live type, so `worksheet` and `monthly_exam` only.
- `task:"exam"` is rejected; clients must send `documentType`.
- `x-generation-request-id` is required only on the non-development branch; the dev branch uses a hash of provenance.
- `sameOrigin` uses `req.headers.origin`; requests without an Origin header are rejected on POST but accepted on GET readiness? (readiness explicitly requires origin).

### F.3 Persistence contract divergence

- `Artifact.type` cannot represent `quiz`/`midterm_exam`/`daily_exam`.
- `Question.questionType` is free-form string while `Question.type` is the 4-value union; persistence keeps both but renderers read different fields.
- `GenerationMeta.cachedGrounding` is optional; consumers assume it for cache diagnostics.
- `visual_artifacts` stores `original` + `draft` JSON and reassembles by spread; removed fields are not deleted, only overridden.

### F.4 Quota / cost contract divergence

- `usageConfig` limits are **document counts**; `teacher_cost_usage` limits are **micro-USD**.
- `reserved` and `actual` are both stored; primary DB shows `terra reserved=134,964 / actual=45,890` and `luna reserved=24,171 / actual=4,351`, i.e. reservations are ~3–6× actual and are settled, but there is no automated reconciliation worker.
- Subscription quota (`subscription_records`) and cost ceiling are separate gates; `hasGenerationEntitlement` checks subscription, `usageStore` checks count, the OpenAI layer checks cost. A request can pass one gate and fail later.

---

## G. Validation

### G.1 Ordered gate pipeline (new engine)

`runAssessmentValidationGates`:

1. **Schema** — local JSON-Schema subset (`type`, `enum`, `minLength`, `minimum`, `minItems`, `maxItems`, `required`, `additionalProperties`, `anyOf`). Failure short-circuits.
2. **Evidence** — every assessable node must have `evidenceRefs` that exist in the grounding catalog; unsupported refs → FAIL.
3. **Pedagogical quality** — `validatePedagogicalQuality`, `validateQuestionQuality`, `validateAssessmentCoverage`, `validateCrossMajorDuplication`, `validatePracticalTraining`.
4. **Document** — `documentType`, `totalMarks`, `durationMinutes`, `sourceLessonIds`, section count/order/ids/marks, section-mark reconciliation, non-empty assessable nodes, requested-count warning.
5. **Complete** — WARNING does not block; FAIL blocks before persistence.

Version `assessment-validation-gates-v2.1`.

### G.2 Practical training validators

- Placeholder-code regex: `TODO|FIXME|YOUR_CODE|INSERT_CODE|IMPLEMENT_ME|اكتب_الحل_هنا|ضع_الحل_هنا|...`.
- Kotlin program task shape, tested answer keys, per-part marks.
- Request invariant via `assertPracticalAssessmentRequest` (subject separation).

### G.3 Grounding validation

`validatePack` + `inspectGenerationReadiness` enforce:

- assignment / edition / sha256 / lesson id match
- cache row `VALID`
- pack `key === cache_key`
- provider `openai`, model `gpt-6.1-terra`
- schema version, prompt version
- physical pages identical
- (dev override) title/unit match

Fail-closed statuses: `INVALID_PACK`, `MISSING_GROUNDING_PACK`, `BOOK_UNCONFIRMED`, `SOURCE_UNREVIEWED`.

### G.4 Validation gaps

- Legacy `/api/generate` path does **not** run `runAssessmentValidationGates`.
- `ValidationGateVersion` is not persisted on artifacts, so a stored artifact cannot prove which gate version accepted it.
- Schema validator does not support `pattern`, `minProperties`, `allOf`, `oneOf`, `$ref`; compiled schemas must avoid them (not enforced).
- `requestedQuestionCount` mismatch is a WARNING, not a FAIL.
- Coverage validator is advisory in some paths (`validateAssessmentCoverage` produces findings; whether they block depends on gate wiring).
- No validation of `questionType` against `Question.type` at persistence.
- No validation that `subjectId` resolved to a real profile (fallback hides it).

---

## H. Reliability and persisted diagnostics

### H.1 Primary DB — `data/teacher-platform.sqlite3`

| Table | Rows |
| --- | --- |
| `teacher_generation_diagnostics` | 1 |
| `provider_attempt_diagnostics` | 0 |
| `grounding_attempt_diagnostics` | 0 |
| `teacher_document_usage` | 3 |
| `teacher_cost_usage` | 3 (settled) |
| `visual_artifacts` | 0 |
| `document_versions` | 0 |
| `document_teacher_reviews` | 0 |

Only diagnostic: `task=lesson_plan`, `outcome=failed`, `failure_reason=source_missing`.

Cost ledger: `terra` 1 row (reserved 134,964 µUSD, actual 45,890), `luna` 2 rows (reserved 24,171, actual 4,351).

Interpretation: the primary database has essentially **no successful generation history**. It is a seed/dev DB.

### H.2 Beta DB — `data/real-beta-session-20261207.sqlite3`

Generation diagnostics (8):

| task | document_type | outcome | failure_reason | terra | luna |
| --- | --- | --- | --- | --- | --- |
| worksheet | — | failed | `REQUEST_ALREADY_COMPLETED` | 1 | 0 |
| worksheet | — | succeeded | — | 4 | 1 |
| worksheet | — | failed | `invalid_output` | 0 | 1 |
| exam | monthly_exam | succeeded | — | 0 | 1 |
| exam | monthly_exam | failed | `REQUEST_ALREADY_COMPLETED` | 0 | 0 |
| exam | monthly_exam | failed | `NETWORK_ERROR` | 0 | 1 |
| exam | monthly_exam | failed | `REQUEST_ALREADY_COMPLETED` | … | … |
| (remainder) | | failed | `REQUEST_ALREADY_COMPLETED` | | |

Failure taxonomy: 1 network error, 1 invalid output, 4 idempotency replays, 1 worksheet replay. **2 successes out of 8 attempts**, and the 4 `REQUEST_ALREADY_COMPLETED` rows are not true generation successes — they prove idempotency masking, not reliability.

Artifacts DB (`…artifacts.sqlite3`):

| Table | Rows |
| --- | --- |
| `visual_artifacts` | 3 |
| `document_versions` | 5 (3 GENERATED, 2 FINAL) |
| `document_teacher_reviews` | 2 |
| `visual_generation_log` | 3 |
| `lesson_grounding_cache` | 7 VALID |

Primary artifacts DB: 6 VALID + 1 INVALID cache rows, 0 artifacts, 0 versions, 0 reviews.

### H.3 Reliability observations

- Cost reservations are never reconciled automatically; `cost_hold_reconciliations` exists but no worker was found.
- `provider_attempt_diagnostics` being empty in the primary DB means attempt-level observability is effectively absent where it matters.
- `NETWORK_ERROR` and `invalid_output` have no automatic retry policy at the route level (max retries 0 at the SDK; `singleGenerationAttempt:true` in dev).
- Concurrency guard is an in-memory `Set` (`cachedTeachers`), not distributed; a restart loses it and two processes could exceed the cap.
- `REQUEST_ALREADY_COMPLETED` returns 409 without the prior artifact if the artifact is missing, producing an unrecoverable teacher experience.
- No timeouts/rate limiting on `/api/local` register/login beyond password hashing; `teacher_login_attempts` records but no lockout policy was verified.

---

## I. Test architecture

### I.1 Inventory

- 88 top-level `tests/*.test.ts` / `*.test.mjs` files (Node `--test`).
- 17 Playwright E2E specs in `tests/e2e/`; **10 fully active**, 7 contain `test.skip(true, …)` legacy blocks.
- 11 demo specs in `tests/demo/`.
- 9 fidelity specs in `tests/fidelity/` (many viewport-gated).
- Fixtures: `grade11-*`, `practical-four-scenarios.json`, `monthly-exam-ui-body.json`, `review-output.ts`, `local-profile-server.ts`, `http.ts`.

### I.2 What is genuinely covered

- Assessment style/blueprint generation.
- Prompt quality, output budget, Arabic text review.
- Document header, block/figure layout, presentation, comparison.
- History/versioning, review, quick edit, workspace.
- Curriculum catalog, storage, final tree, cached lesson source.
- Budget heartbeat/lease.
- Practical problem statement and validation.

### I.3 Coverage gaps

- No test executes a real provider; `tests/e2e/real-provider.spec.ts` exists but is not in the active set and requires credentials.
- 7 E2E files are fully skipped as "legacy"; they are not replaced by equivalent coverage for the removed flows (e.g. `verified-teacher-curriculum` cascading selectors, `premium-review` DOM).
- No test asserts `REQUEST_ALREADY_COMPLETED` recovery.
- No test asserts the two catalogs agree.
- No test asserts subject/grade alias completeness.
- No test asserts `reserved` vs `actual` reconciliation.
- No CI job runs any of these suites.
- `npm test` only runs `tests/*.test.ts` and `tests/*.test.mjs` — it excludes `tests/e2e`, `tests/demo`, and `tests/fidelity`, so the default test command cannot catch UI regressions.

### I.4 Test-to-claim risk

A green unit suite is **not** evidence of production readiness here:

- The real generation path (`books.ts` non-dev branch) has no unit coverage.
- The monthly-exam route is covered by dry-run/blueprint tests, not by a successful real call.
- CI does not run the prototype at all.
- The beta DB is the strongest evidence and shows a 25% success rate (2/8) with 4 idempotency replays.

---

## J. Production matrix

Full machine-readable matrix: `reference/production/PRODUCTION_MATRIX.json`.

Summary by status (capability rows, not test rows):

| Status | Count | Representative capabilities |
| --- | --- | --- |
| IMPLEMENTED | 26 | catalog, grounding cache, readiness, prompt compiler, document engine, local auth, quota, cost ledger, diagnostics schema, backup |
| PARTIAL | 12 | per-lesson spans (1 of 230 books), multi-lesson packs, on-demand preparation, print measurement, visual resources, reconciliation, beta override |
| LEGACY | 2 | 2-grade catalog, lesson_plan route |
| NOT IMPLEMENTED | 11 | daily/final/quiz/midterm routes, external identity, real payments, CI, production deploy, observability |
| IMPLEMENTED BUT UNPROVEN | 8 | general worksheet generation, monthly exam generation (real), practical generation at scale, real-provider end-to-end, payment settlement, review calibration at scale, provider cost accuracy, multi-teacher concurrency |

---

## K. Blockers

### P0 — Cannot ship

1. **Curriculum grounding coverage is 1/230 books.** Only `ps-edition-af90ad4f440bab1d9789` (Grade 8 Science) has lesson spans, page text, and a validated pilot. Every other book can be listed but cannot be generated from.
2. **Real provider path is unproven and demonstrably unreliable.** Beta DB: 2 successes / 8 attempts; `NETWORK_ERROR`, `invalid_output`, and 4 idempotency replays. The primary DB has zero provider attempts and zero artifacts.
3. **Payments are fake.** `FakePaymentAdapter` is the only adapter; `checkout` returns `fake:true` and redirects to the success URL. No real money can be collected, and subscription state can be fabricated by a client event.
4. **Identity is local/demo-only.** Hardcoded `localUsers`, SQLite sessions, loopback-only enforcement. There is no external identity provider, email verification, or production auth boundary.
5. **Two parallel generation/validation engines with divergent contracts.** `src/lib/generation.ts` + `server/service.ts` vs `src/assessment-generation/`. The route branches inline; the legacy path skips the new gates.

### P1 — Blocks production confidence

6. **Monthly exam live generation is disabled by default** and multi-lesson monthly exams are explicitly not enabled (`MULTI_LESSON_MONTHLY_EXAM_NOT_YET_ENABLED`).
7. **Idempotency masking**: `REQUEST_ALREADY_COMPLETED` returns 409 without a guaranteed artifact; 4/8 beta attempts are this state.
8. **Attempt-level observability absent in the primary DB** (`provider_attempt_diagnostics` = 0, `grounding_attempt_diagnostics` = 0).
9. **No CI for this application.** The only workflow is Python-only.
10. **No reconciliation job for cost reservations**; `reserved` is 3–6× `actual`.
11. **Subject aliasing is incomplete and fails open to `science`** (biology, physics, chemistry, christian, general science, hashed ids).
12. **Test suite masks regressions**: 7 E2E files fully skipped, `npm test` excludes browser suites, no real-provider test in the active set.

### P2 — Correctness and maintainability

13. **Two incompatible catalogs** (`curriculum-final/TEACHER-LIBRARY-TREE.json` vs `content/palestine/catalog.json`).
14. **Question type down-conversion** loses blueprint semantics at persistence.
15. **Grade parsing by regex** silently produces `NaN` for legacy `g7`/`g8`.
16. **Branch/specialization dropped** before assessment validation.
17. **UI hardcodes the pilot** (`grade-08` + `science` + `lesson-01-01`).
18. **Arabic normalization** (`cleanArabic` strips shadda) is applied inconsistently across comparison paths.
19. **`documentType` must be explicit**; `task:"exam"` is rejected, but the client and docs still speak in tasks.

### P3 — Polish / hygiene

20. `reference/demo/` has 30+ documents with no index or freshness marker.
21. Environment flag sprawl (17+ `ALLOW_*`, `VITE_*`, `TEACHER_*` variables) with inconsistent defaults.
22. Dead/copy-paste scripts at repo root (`fix_comma.py`, `fix_line424.py`, `check_line.py`, …).
23. Legacy `content/palestine/catalog.json` still shipped and imported.
24. Canary log on every server start (`[assessment-canary]`) without a structured logger.

---

## L. Target consolidation

### L.1 One domain model

Define a single `DocumentType` union that covers worksheet, quiz, daily/monthly/midterm/final exam, and lesson plan; make `Artifact.type` a projection of it. Delete `schoolAssessmentTypes` and `DocumentTypeId` as independent unions, or explicitly define a two-way mapping with a test.

Define one `QuestionType` registry with renderer capability metadata. Persist the blueprint type and derive the 4-value legacy kind at render time, never at persistence time.

Define one `Coordinates` type derived from `CurriculumCoordinates`, and pass branch/specialization through to validation.

### L.2 One catalog

Make `curriculum-final/TEACHER-LIBRARY-TREE.json` the only catalog. Remove `content/palestine/catalog.json` and `src/data/curriculum.ts` usage, or convert it to a fixture under `tests/fixtures/`. Add a test that asserts the tree and the ingestion assignments agree on ids, grade, subject, and status.

### L.3 One generation dispatcher

Replace the inline branches in `books.ts` with:

```
resolveDocumentType(payload) → plan(route) → requireGrounding(plan) → validate(plan) → generate(plan) → persist(plan)
```

Both legacy and assessment engines run the same gate order; the legacy engine becomes a renderer/compatibility layer, not an independent validation path.

### L.4 One subject resolver

Replace `subjectProfileAliases` + cast with a validated resolver that returns `{profileId, source}` and rejects unknown subjects at the request boundary. Add tests over every curriculum subject id in the tree.

### L.5 One grounding capability

Expose per-book readiness in the catalog (`grounded: boolean`) and disable generation UI for non-grounded books instead of failing at request time. Extend lesson spans from 1 to N books as a data task, not a code task.

### L.6 One observability plane

Persist `provider_attempt_diagnostics` and `grounding_attempt_diagnostics` on every route, including dev and mock. Add a reconciliation job for cost holds. Add a CI job that runs `tsc`, `npm test`, and a headless smoke.

### L.7 One idempotency contract

Return the prior artifact for `REQUEST_ALREADY_COMPLETED` when it exists; when it does not, return `REPLACEMENT_ID_REQUIRED` with a recoverable client action. Add a beta regression test.

---

### CURRENT REAL STATE

The application is a **single-book, single-lesson, development-mode prototype**, not a production service.

- What works end to end: local identity, catalog browsing, Grade 8 Science pilot grounding, one worksheet lesson (`lesson-01-01`), document rendering, history, review, and quick edit in local/dev.
- What is proven with persisted data: 3 artifacts, 5 document versions, 2 reviews, 7 valid grounding packs in the beta DB; 2 successful generations out of 8 attempts.
- What is not proven: real-provider reliability, monthly exam at scale, any subject/grade outside the pilot, payments, external auth, deployment, CI.
- What is not implemented: daily/final/quiz/midterm routes, real payments, external identity, production deployment, observability, reconciliation.
- Typecheck is green (`tsc --noEmit` exit 0), but the default test command excludes browser suites and the root CI does not run this app.
- Provider calls during this audit: 0. No source, test, DB, or config changes were made.

**Verdict: NOT PRODUCTION-READY.** It is a valid pilot for Grade 8 Science worksheet generation with human-reviewed grounding. It must not be described as production-ready for any other subject, grade, document type, or payment flow.

### SYSTEMIC CAUSES OF REGRESSION

1. **Duplicated truth.** Two catalog files, two generation contracts, two validation stacks, three coordinate types, and multiple question-type unions. Every feature is implemented against whichever copy the author found first.
2. **Flag-gated code paths.** `developmentGeneration`, `ALLOW_MONTHLY_EXAM_LIVE_GENERATION`, `VITE_MONTHLY_EXAM_LIVE`, `VITE_GENERATION_MODE`, `ALLOW_EXTERNAL_TEXTBOOK_AI`, `GROUNDING_REQUIRE_HUMAN_REVIEW`. The default path and the tested path are not the same path.
3. **Fail-open normalization.** Unknown subjects silently become `science`; legacy grade ids silently become `NaN`; bare `exam` is rejected but `worksheet` is inferred. Errors surface late, often inside the provider response.
4. **Pilot hardcoding that was never removed.** `official-375efc827963afb6f9`, `lesson-01-01`, `grade-08`/`science`, and the practical-training subject check are embedded in UI, routes, and validators.
5. **Test theater.** Green unit tests and skipped E2E specs coexist with an unexercised real path and no CI. Status documents in `reference/demo/` describe intended flows, not verified ones.
6. **Idempotency used as error handling.** Four of eight beta attempts are `REQUEST_ALREADY_COMPLETED`; retries look like failures and failures look like replays.
7. **No single owner for grounding coverage.** Ingestion, server, and UI each decide independently whether a book is usable, so coverage is discovered at request time.

### DO NOT TOUCH

- `src/assessment-generation/validators/validatePracticalTraining.ts` placeholder detection and Kotlin task contract — it is specific, tested, and prevents a real quality failure.
- `server/curriculum/grounding-pack.ts` identity/version checks and `inspectGenerationReadiness` fail-closed statuses — these are the strongest safety property in the system.
- `server/local/visual-artifacts.ts` history/version append logic and `src/lib/document-history.ts` — persisted history semantics are used by review and print.
- `tests/fixtures/practical-four-scenarios.json`, `tests/fixtures/grade11-*`, `tests/fixtures/review-output.ts` — frozen evidence used by multiple suites.
- `curriculum-final/TEACHER-LIBRARY-TREE.json` schema and `db/migrations/001–015` — changing either invalidates persisted data and fixtures.
- `server/openai-responses.ts` cost guard and `server/usage/adapter.ts` reservation/settlement sequence — the only protection against unbounded spend.
- `src/types.ts` `Artifact`/`Question` persisted shape — changing it breaks existing artifacts and history.

### CONSOLIDATE

1. **Catalog**: one tree, one id space, one subject resolver; delete the legacy mini-catalog.
2. **Document type**: one union + explicit mapping to `Artifact.type`.
3. **Question type**: one persisted type + renderer metadata; stop down-converting at write time.
4. **Generation**: one dispatcher; legacy engine becomes a renderer adapter, not a second validator.
5. **Grounding**: one readiness source surfaced in the catalog and the UI; one pack-preparation path.
6. **Observability**: one attempt ledger written on every route.
7. **Idempotency**: one recoverable contract.
8. **Flags**: one server config object; no route reads `process.env` directly.
9. **Tests**: one gate runner (`tsc` + unit + headless smoke) used locally and in CI.

### MISSING

- Grounding data for 229 of 230 books.
- Live routes for `daily_exam`, `daily_exam_2`, `final_exam`, `quiz`, `midterm_exam`.
- A working `lesson_plan` route (only a failed `source_missing` diagnostic exists).
- Real payment adapter and webhook verification.
- External identity / production auth.
- CI job for `palestinian-teacher-prototype`.
- Production deployment artifacts (container, proxy, TLS, managed DB, backups, process supervision).
- Automated cost-hold reconciliation.
- Provider attempt/grounding diagnostics on the primary route.
- Recovery path for `REQUEST_ALREADY_COMPLETED` with a missing artifact.
- Subject/grade alias completeness tests.
- A test that the two catalogs agree.
- Observability (metrics, tracing, structured logs, alerting).
- Rate limiting / login lockout verification.
- Multi-teacher concurrency proof (guard is in-memory).

### RECOMMENDED EXECUTION ORDER

1. **Freeze and label**: mark the repo as pilot-only; add a `PRODUCTION_STATUS.md` that states the single supported path (Grade 8 Science / `lesson-01-01` / worksheet / human-reviewed grounding). No new features until steps 2–4 land.
2. **Add a real CI gate**: `tsc --noEmit`, `npm test`, and a headless smoke against mock mode. Make the 7 skipped E2E files either pass or be deleted with a replacement note.
3. **Prove the real provider path**: run a controlled beta with one teacher, one lesson, real OpenAI, and verify artifacts, provider attempts, grounding attempts, and cost settlement in the primary DB. Target ≥ 10 consecutive successes with zero unexplained failures.
4. **Fix idempotency**: return prior artifacts for `REQUEST_ALREADY_COMPLETED`; return `REPLACEMENT_ID_REQUIRED` only when no artifact exists. Add a regression test from the beta failure set.
5. **Unify subject resolution**: validated resolver + tests over every tree subject id; remove the `science` fallback.
6. **Unify catalog**: delete `content/palestine/catalog.json` usage; add a tree-vs-ingestion agreement test.
7. **Unify generation dispatch**: single gate order for legacy and new engines; persist the gate version on every artifact.
8. **Extend grounding coverage**: add lesson spans for the next priority books (one grade/subject at a time), with readiness surfaced in the catalog before generation is enabled.
9. **Enable monthly exam live generation** only after steps 3–8; add multi-lesson support behind a tested flag and remove `MULTI_LESSON_MONTHLY_EXAM_NOT_YET_ENABLED` when the test lands.
10. **Implement real payments and external auth** last: these are independent subsystems and should not gate the grounding/generation proof.
11. **Add operations**: reconciliation job, structured logs, metrics, alerting, backup restore drill.
12. **Only then** consider a production matrix re-audit; do not upgrade any status from UNPROVEN to IMPLEMENTED without persisted, primary-DB evidence.
