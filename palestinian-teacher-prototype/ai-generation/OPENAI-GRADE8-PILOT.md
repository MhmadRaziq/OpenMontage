# Cached OpenAI Grade 8 pilot

## Purpose

This implementation is a server-only, opt-in path for the existing approved Grade 8 Science pilot. It does not broaden curriculum availability, alter teacher selections, or call a provider in mock mode.

## Safety gate

The route accepts `AI_PROVIDER=openai` only when all of these conditions hold:

- The local server has `OPENAI_API_KEY`.
- `ALLOW_EXTERNAL_TEXTBOOK_AI=true` is explicitly set.
- The caller is the local authenticated teacher.
- The request has same-origin JSON headers and a permitted Grade 8 Science scope.
- The selected source pages are already the approved visual-grounding pages.

Without the key, the adapter is absent. Without authorization, the API returns `external_use_not_authorized` before pages, reconstructed text, or rendered images leave the machine. `AI_PROVIDER=mock` remains the default.

## Request design

1. A selected lesson is turned into a `LessonGroundingPack` with Terra using only its allowed PDF pages, optional reviewed or reconstructed text, and rendered page images.
2. Packs are validated locally for Arabic content, page citations, concept IDs, notation, question opportunities, schema version, prompt version, PDF checksum, edition, and page scope.
3. Luna receives the compact structured packs, never a whole textbook. It produces one strict JSON artifact.
4. The server validates question types, counts, marks, answer/rubric linkage, lesson IDs, source pages, evidence IDs, Arabic fields, notation, and lesson-plan timing.
5. A structured quality failure gets one Luna repair. A second structured failure gets one Terra fallback. Provider/network failures do not trigger an unbounded retry.

Packs are SQLite-cached privately by PDF SHA-256, edition, lesson, exact physical pages, page text state, pack schema version, pack prompt version, and grounding model. Invalid or suspect packs are moved to `NEEDS_REVIEW` and are never reused.

## Models and price assumptions

| Operation | Model | Role |
| --- | --- | --- |
| Visual grounding | `gpt-6.1-terra` | Build reusable cited lesson pack |
| Normal generation | `gpt-6-luna` | Generate worksheet, exam, or plan |
| Structured fallback | `gpt-6.1-terra` | One bounded fallback after Luna repair |

Price estimates are local estimates from `ai-generation/pricing/openai-pricing.json`, checked 2026-11-26. The ledger stores provider token usage when supplied, estimated USD cost, cache-hit savings, model response identifier, duration, request ID, teacher ID, and artifact ID. It never stores a secret.

## Preflight and live procedure

1. Add the server-only values to `.env.local`:

   ```text
   AI_PROVIDER=openai
   OPENAI_API_KEY=...
   ALLOW_EXTERNAL_TEXTBOOK_AI=true
   OPENAI_GENERATION_MODEL=gpt-6-luna
   OPENAI_GROUNDING_MODEL=gpt-6.1-terra
   OPENAI_FALLBACK_MODEL=gpt-6.1-terra
   ```

2. Start the local app with the Grade 8 pilot and use the developer status endpoint to check configuration.
3. Run connectivity only:

   ```bash
   npm run test:ai-openai-pilot -- --connectivity
   ```

4. After a human explicitly approves transmission, run the four controlled cases once:

   ```bash
   npm run test:ai-openai-pilot
   ```

   The cases are one worksheet, the same worksheet with changed settings to prove cache reuse, a two-lesson exam, and one lesson preparation. Raw responses and private packs remain under ignored `.ai-cache/`.

5. Audit Arabic, mathematical notation, citations, answer/rubric alignment, and print usability before enabling any wider teacher access.

## Current result

| Check | Result |
| --- | --- |
| External provider request | Not run |
| Connectivity request | Not run |
| Worksheet live generation | Not run |
| Exam live generation | Not run |
| Lesson preparation live generation | Not run |
| Reason | No configured `OPENAI_API_KEY` and no explicit external-textbook authorization in this workspace |

## LIVE PILOT RESULTS

- `.env.local` is ignored by Git; the key is configured and the external textbook flag is enabled.
- `.env.example` currently has an empty key. No committed history for that file was found in the enclosing repository.
- The authorized connectivity check was attempted without textbook content. The provider returned a rejection classified as `provider_unconfigured`. The adapter currently combines HTTP 401, 403, and 404 into this classification, so credential validity and model availability remain undetermined.
- The requested $1 pilot spending guard is not implemented. A hard guard must be implemented and tested before further paid pilot requests.
- No textbook grounding or generation was performed. Token usage, cost, cache effectiveness, content quality, and model recommendation are unavailable. No natural fallback trigger occurred.

## Budget migration integration

- Migration `002_openai_pilot_budget.sql` owns the reservation schema; the ledger no longer creates that table ad hoc. The migration preserves the earlier development table and backfills identity fields.
- Fresh and pre-migration databases passed; the upgrade preserved a teacher profile, teaching scope, saved resource, and legacy reservation. Reopening and re-running migrations preserved reservations and user data.
- The focused migration, profile, and OpenAI cache tests passed; lint and typecheck passed. The full unit suite passed 82 tests.
- Schema search found one migration definition and one intentionally old-schema test fixture.
- OpenAI network calls in this task: 0. Moving the table does not integrate the spending guard into provider calls.

## Local vision request cost estimator

`server/local/vision-cost-profile.ts` version 1 reads WebP dimensions locally using `webpinfo`. The existing renderer outputs WebP with a maximum dimension of 2400 pixels; actual page dimensions depend on aspect ratio. Patch count is `ceil(width/32) × ceil(height/32)`, limited to 30,000 patches per image. The 3.0 multiplier is an application-side budgeting assumption, not a claim about exact provider billing. The estimator adds a caller-provided text bound, a configurable 1,024-token framing allowance, and the explicit output limit. It reads uncached-input and output rates from the versioned pricing file, computes integer microUSD with upward rounding, and omits local paths from results.

Synthetic WebP tests cover 1024×1024 patch arithmetic, 1200×1600 metadata, seven images, missing/unsupported files, unknown models, patch limits, and exact cost. Lint, typecheck, focused tests, and all 84 unit tests passed. OpenAI requests: 0. Textbook pages transmitted: 0. This estimator is deliberately not connected to the provider in this phase.

## Vision estimator → guarded Terra grounding integration

`server/curriculum/cached-openai.ts` passes the exact rendered WebP paths with the high-detail image request. `server/openai-responses.ts` verifies each local file matches the submitted image bytes, calls `estimateVisionRequestMaxCost`, and reserves the resulting estimate through `executeGuardedOpenAIRequest` before invoking the SDK. Paths remain internal and are not sent in the provider payload.

With synthetic images and a fake transport, the guarded provider reached the callback once, reconciled a lower actual cost, and rejected an over-budget request, missing/mismatched images, and an unknown model before any callback. Lint, typecheck and all 84 unit tests passed. OpenAI network requests: 0. Textbook pages transmitted: 0.

## Budget concurrency and idempotency verification

Reservations and expiration updates use `BEGIN IMMEDIATE`. The guarded executor now reports distinct in-progress, completed, and replacement-ID states for duplicate IDs. A local fake-provider test verifies one in-flight execution, completed-ID rejection, and expired-row recovery after reopening the database. Expiration is set to 600 seconds. Lint, typecheck, unit tests, curriculum check, and build passed; no OpenAI requests or textbook transmissions were made.

This is not a complete concurrency certification: cross-process active ownership is not tracked before expiry cleanup, the feature layer assigns fresh IDs to provider calls, and the requested simultaneous separate-process and Terra-path race tests have not been completed. Do not treat expiration alone as proof that a provider request cannot still be in flight.

## Logical generation idempotency

Cached generation provider attempt IDs now derive from the logical request ID, operation, and selected physical pages instead of a random UUID. Lint, typecheck, unit tests, curriculum check, and build passed without OpenAI network calls.

This change alone does not establish end-to-end idempotency: browser resubmissions still generate a fresh ID, logical and provider attempt identities are not stored separately, and the grounding retry loop can encounter the existing replacement-ID policy after an upstream failure. The requested real-service duplicate/repair/fallback tests have not been performed. Do not treat this as certification.

## Provider retry attempt identities

The logical request ID remains unchanged. Grounding passes an explicit ordinal, producing `:1` for the initial attempt and `:2` for its retry; generation, repair, and fallback default to `:1` per operation. A local unit test verifies deterministic IDs. Lint, typecheck, unit tests, curriculum check, and build passed; OpenAI network calls: 0.

End-to-end transient retry and non-transient rejection with separate reservations remain unverified. In particular the current OpenAI classifier emits `PROVIDER_UNAVAILABLE`, while the grounding loop retries `provider_temporarily_unavailable`; this mismatch requires separate resolution before a real retry can be certified.

## Grounding transient retry contract

The grounding loop recognizes the classifier's `PROVIDER_UNAVAILABLE` code. Its permitted retry has ordinal `:2`, distinct from initial attempt `:1`; a second failure is not retried. A synthetic SDK 503 classification test passes, as do lint, typecheck, unit tests, curriculum check, and build. OpenAI network calls: 0.

The requested end-to-end fake-transport retry with two separate reservation rows and non-transient no-retry checks has not yet been verified.

## Grounding retry budget reservation verification

A synthetic WebP and fake SDK transport exercised the actual grounding service, vision estimator, provider classifier, guard, and SQLite ledger. The IDs were `logical:ground:8:1` and `logical:ground:8:2`. After a simulated 503, the first reservation was RELEASED; the second completed with positive cost derived from fake usage. Neither remained RESERVED. A separate two-503 test produced exactly two callbacks and two RELEASED rows, with no third attempt. The optional budget-block-on-retry case was not tested. Lint, typecheck, all 89 unit tests, curriculum check, and build passed. OpenAI network calls: 0. Textbook pages transmitted: 0.

## Logical request idempotency from browser to provider

The textbook client can now accept a caller-supplied request ID; a synthetic transport test confirms that explicitly passing the same ID sends it on both attempts. Lint, typecheck, unit tests, curriculum check, and build passed without OpenAI network calls.

This does not complete the workflow: the calling UI does not yet retain and supply the ID across unresolved retries, and the server does not yet persist a canonical fingerprint or reject reuse with a changed payload. End-to-end duplicate and conflict tests remain outstanding. The logical request path is not certified.

## Browser-to-server logical generation idempotency

The generation component retains one ID in memory after network errors, busy responses, or an in-progress response when the serialized intent is unchanged. A changed intent or successful result creates a new ID on the next submission. Existing in-flight click suppression remains in place. Lint, typecheck, unit tests, curriculum check, and build passed; OpenAI requests and textbook pages transmitted: 0.

This is not end-to-end certification: retention does not survive a reload, the server still hashes the payload into the request ID instead of separately persisting a canonical fingerprint, and the requested conflict and client/server integration tests remain outstanding.

## Server logical request fingerprint binding

Migration 003 adds teacher-scoped logical request records. The server hashes a recursively key-sorted representation of teacher identity and request payload, claims it atomically, and stores completed or failed status and artifact ID. A local repository test covers duplicate, conflict, distinct IDs, teacher isolation, and reopen persistence. Lint, typecheck, the existing unit suite, curriculum check and build passed before the additional focused test; that test also passed. OpenAI requests and textbook transmissions: 0.

Service-level fake-provider tests and material-field fingerprint tests have not been completed. The current in-memory teacher concurrency check can return `backend_busy` before a duplicate reaches the persistent claim; therefore the requested in-progress response semantics are not yet verified.

## Service-level logical request semantics

The cached generation route now checks the persistent claim before the local teacher concurrency gate. Existing claims return duplicate, conflict, completed, or replacement-ID states; a newly claimed request rejected by the local gate has its unstarted claim removed. Owned requests mark failures and release the local lock in `finally`. Lint, typecheck, unit tests, curriculum check, and build passed; OpenAI network calls and textbook transmissions: 0.

The requested fake-provider service-level race, completed-artifact, conflict, failure, and teacher-isolation tests were not added in this pass. These route semantics are not yet certified by those tests.

## Synthetic renderer test seam

The server-only `booksHttp` options accept an optional `renderPage` dependency and forward it to `generateCachedOpenAI`; omitting it retains the existing production renderer. The synthetic renderer lives in `tests/synthetic-renderer-route.test.ts` and creates valid blank WebP fixtures. The smoke test received pages 8–14 (seven synthetic renderer calls), reached the fake provider through the real image byte check, vision estimator and budget guard, and created a released reservation. The injected renderer replaces the real renderer for that invocation; no real PDF page image was rendered.

The test uses the installed pilot catalog and grounding metadata rather than a fully synthetic curriculum repository; it therefore is not evidence that the route avoids reading local textbook-derived text. It makes no external request and transmits no textbook pages. Lint, typecheck, focused tests, unit tests, curriculum check and build passed.

## Fully synthetic real-route test seam

The server-only `booksHttp` dependency options now allow a grounding resolver override; absent that override, the previous repository and resolver remain the production default. The route smoke test injects synthetic lesson metadata, synthetic page text, and seven synthetic WebP renders for pages 8–14. It calls the synthetic resolver once, never invokes the production grounding resolver or PDF renderer on that path, reaches the fake provider through the real vision estimator and budget guard, and persists a logical claim and reservation. Authorization still uses the installed teacher catalog's generic scope metadata; no real lesson/page text or grounding metadata is supplied to this test's generation path. Lint, typecheck, focused test, unit tests, curriculum check, and build passed. OpenAI calls: 0; textbook pages transmitted: 0.

## Service-level idempotency acceptance matrix

The real route test uses synthetic grounding and WebP rendering with a paused fake provider. It observes one provider call and verifies an in-progress duplicate, changed-payload conflict, a different-ID busy response, removal of that busy claim, and a FAILED request rejecting its same-ID retry. The stored terminal status was FAILED. Generic installed scope metadata is still used for authorization.

| Scenario | Result |
| --- | --- |
| In-progress duplicate | PASS |
| Completed duplicate | NOT TESTED |
| Same ID + changed payload | PASS |
| Failed request same-ID retry | PASS |
| Different ID while busy | PASS |
| Busy-created claim cleanup | PASS (record removal; later reclaim not tested) |
| Teacher isolation | NOT TESTED at route level |
| Same payload + new ID | NOT TESTED at route level |
| Authorization short-circuit | NOT TESTED in this scenario |
| Lock cleanup after success | NOT TESTED |
| Lock cleanup after failure | NOT TESTED |
| Completed request survives DB reopen | NOT TESTED at route level |

Lint, typecheck, focused route test, unit tests, curriculum check and build passed. OpenAI calls: 0. Textbook pages transmitted: 0. The full acceptance matrix remains incomplete.

## Success, cleanup and reopen lifecycle

| Scenario | Result |
| --- | --- |
| Completed duplicate | NOT TESTED |
| Busy-created claim reclaim | PASS after first request fails |
| Lock cleanup after success | NOT TESTED |
| Lock cleanup after failure | PASS |
| Completed request survives reopen | NOT TESTED at route level |

The synthetic route test observed two fake-provider calls: the first failed and an independent request previously rejected as busy subsequently acquired the route and also reached the provider. Both logical records reached FAILED. Lint, typecheck, focused route test, unit tests, curriculum check and build passed. OpenAI calls: 0; textbook pages transmitted: 0. A successful synthetic artifact fixture is still needed to exercise the remaining cases.

## Successful synthetic artifact fixture

`tests/fixtures/synthetic-success.ts` supplies a synthetic concept with page evidence, a matching short-answer worksheet, and synthetic grade, subject, semester, unit, lesson, edition, and source snapshot fields. The real pack, document, citation and evidence validators and artifact assembly are exercised. The fake transport returns grounding and generation responses in sequence. The real route returned a worksheet, persisted it, marked its logical request COMPLETED with artifact linkage, and reconciled both reservations as COMPLETED with none active. Generic installed scope metadata is used for authorization only. Lint, typecheck, focused test, all 93 unit tests, curriculum check and build passed. OpenAI calls: 0; textbook pages transmitted: 0.

## Successful request idempotency and reopen verification

| Case | Result |
| --- | --- |
| Completed duplicate | PASS |
| Lock cleanup after success | PASS |
| Completed request survives DB reopen | PASS |

The synthetic route test recorded two fake SDK calls before the duplicate and two after it; reservation count stayed at two. After reopening the store through its migration path, the duplicate returned the same artifact ID, remained COMPLETED, and added no provider calls or reservations. An independent request then completed with one additional fake generation call (grounding was cached). The generated artifact IDs are ephemeral test values and are asserted equal across reopen. Lint, typecheck, focused test, all 93 unit tests, curriculum check, and build passed. OpenAI network calls: 0. Textbook pages transmitted: 0.

## Final service-level idempotency matrix

| Case | Result |
| --- | --- |
| In-progress duplicate | PASS |
| Completed duplicate | PASS |
| Same ID + changed payload | PASS |
| Failed request same-ID retry | PASS |
| Different ID while busy | PASS |
| Busy-created claim cleanup/reclaim | PASS after failure |
| Teacher isolation | PASS |
| Same payload + new ID | PASS |
| Authorization short-circuit | PASS |
| Lock cleanup after success | PASS |
| Lock cleanup after failure | PASS |
| Completed request survives DB reopen | PASS |

The synthetic success test observed four fake SDK calls: two for the initial request (grounding and generation), one for a new ID with cached grounding, and one for the second teacher with cached grounding. Three independent completed logical rows and separately owned artifacts were recorded. An unauthorized teacher reusing the ID caused zero additional calls or reservations and no logical row. Lint, typecheck, focused tests, all 93 unit tests, curriculum check, and build passed. OpenAI calls: 0; textbook pages transmitted: 0.

## Budget lease repository foundation

Migration `004_budget_reservation_lease.sql` adds owner ID, lease token, expiry in epoch milliseconds, and lease version. Lease-aware reservations acquire ownership inside the reservation transaction. Refresh requires matching owner, token, version, active status, and an unexpired lease; recovery atomically releases expired or unowned legacy reservations. `reconcileOwnedBudget` requires owner and token for completion or release and records actual cost even when it exceeds the estimate. Two independent SQLite connections verified active-lease protection, refresh and stale-version/token rejection, expired recovery, and rejection of foreign or recovered-owner mutations. Fresh, migration-003 upgrade, and reopen paths passed; existing cost reconciliation tests passed.

This is a repository foundation only: existing provider execution has not yet been wired to supply ownership or refresh leases. It does not yet protect live provider reservations across processes. Lint, typecheck, focused tests, unit tests, curriculum check and build passed. OpenAI calls: 0; textbook pages transmitted: 0.

## Budget lease heartbeat integration

The guarded executor uses one random owner ID per process and a unique token per reservation. After the reservation succeeds it starts an unreferenced heartbeat every 15 seconds for a renewable 45-second lease. The synchronous SQLite refresh checks owner, token, and version, so refreshes cannot overlap. Each successful refresh advances the version and expiry.

A missed refresh stops the heartbeat and causes the guard to report `BUDGET_RESERVATION_LEASE_LOST` when the provider callback settles. Completion and failure release require the matching owner and token and a live lease. Known usage is reconciled even if the callback fails after reporting it. Failure without known usage releases the reservation, and an estimate underrun still records the actual cost. Settlement always clears the timer in `finally`.

```text
Heartbeat starts after reservation                PASS
Heartbeat extends active lease                    PASS
Multiple refreshes advance version                PASS
Heartbeat stops after success                     PASS
Heartbeat stops after failure                     PASS
Lease loss detected during provider callback      PASS
Stale owner cannot reconcile after lease loss     PASS
Stale owner cannot release after lease loss       PASS
Successful actual-cost reconciliation preserved   PASS
Normal failure release preserved                  PASS
Budget rejection starts no heartbeat              PASS
Provider callback still executes exactly once     PASS
```

All six focused fake-provider tests and all 101 unit tests passed. Lint, typecheck, curriculum check, and build passed. OpenAI calls = 0. Textbook pages transmitted = 0.

## Budget lease refresh-vs-cleanup race verification

Two independent SQLite repository connections shared one temporary database and exercised both commit orders with explicit timestamps. Recovery checks the current status and expiry in one SQL update. In the cleanup-first case, the recovered row stayed byte-for-byte unchanged at the field level after stale refresh, completion, and release attempts, even when those attempts supplied a timestamp from before expiry.

The guarded-executor tests used a fake clock to run foreign cleanup at the original expiry while the refreshed lease was still valid. The legitimate owner completed and recorded actual cost. In the cleanup-first runs, the guard reported lease loss after the callback settled and made zero reconciliation attempts. Each of the five guarded execution scenarios invoked its fake provider callback once. The budget rejection invoked it zero times. The underrun test confirmed that the recorded actual cost counts toward subsequent reservation limits. Only tests and this report changed.

```text
Refresh wins → foreign cleanup blocked              PASS
Cleanup wins → stale refresh rejected               PASS
Stale version writer rejected                       PASS
Failed stale refresh preserves current lease        PASS
Old owner cannot complete after cleanup             PASS
Old owner cannot release after cleanup              PASS
Heartbeat refresh protects active provider call     PASS
Cleanup-wins lease loss detected by guard           PASS
No reservation resurrection                         PASS
Exactly one valid terminal winner                   PASS
Existing cost reconciliation preserved              PASS
```

All 17 focused tests and all 102 unit tests passed. Lint, typecheck, curriculum validation, and build passed. OpenAI calls = 0. Textbook pages transmitted = 0.

## First guarded OpenAI connectivity probe

The explicit connectivity command sent one synthetic Responses API request to `gpt-6-luna` with a 32-token output limit and a strict Boolean `ok` schema. Textbook access was disabled for the probe process.

| Field | Observed result |
| --- | --- |
| Model requested | `gpt-6-luna` |
| HTTP status | 403 |
| Canonical classification | `PERMISSION_DENIED` |
| Provider error code / type | `model_not_found` / `invalid_request_error` |
| OpenAI request ID | `req_9314cea8eaf144f382b3cc573de8e2cc` |
| Reservation ID | `c5fe5df7-9a4e-4e5e-9394-b66002067c16` |
| Reservation | 183 microUSD ($0.000183), with an ownership lease |
| Final state | `RELEASED`, with no active reservation for the probe |
| Actual cost, token usage, structured result | No data returned |
| Network attempts | 1 |
| Textbook pages transmitted | 0 |

Lint, typecheck, all 103 unit tests, curriculum validation, and build passed before the probe.

OPENAI CACHED TEXTBOOK PILOT HAS BLOCKERS

## Controlled Grade 8 Science grounding attempt — 2026-11-27

The single authorized run stopped during Terra GroundingPack validation. One `gpt-6.1-terra` Responses request returned provider usage successfully, but the local validator rejected the result as `invalid_grounding_pack`. The application therefore made no Luna worksheet-generation request, saved no artifact, and marked the logical generation request `FAILED`. No retries or further inference requests were made.

The request was limited to the selected Grade 8 Science pilot lesson `lesson-01-01` (`المجاهر`), synthetic pilot edition `ps-edition-af90ad4f440bab1d9789`, physical PDF pages 8–14. The existing context builder included seven page images and page-aware reconstructed text for those same seven pages (15,545 source characters total); it did not include any other lesson. Rights remain `unverified_for_commercial_ai_use`. The persistent external-textbook setting was left disabled; the required pilot overrides were process-only.

| Field | Observed result |
| --- | --- |
| Worksheet configuration | Balanced; 10 questions; 13 marks (4 MCQ × 1, 3 true/false × 1, 3 short answer × 2) |
| Provider call | One `gpt-6.1-terra` grounding request; no Luna call |
| Grounding result | `invalid_grounding_pack`; rejected before worksheet generation |
| Input / cached input / output tokens | 25,416 / 0 / 2,458 |
| Duration | 35,199 ms |
| Reserved / actual cost | $0.190857 / $0.037706 |
| Budget reservation | `COMPLETED` with actual usage reconciled; no active reservation remains |
| Logical generation request | `FAILED`; no artifact created |
| OpenAI request ID | Not recorded in the local usage event |
| Provider inference attempts | 1 total (Terra); Luna worksheet-generation attempts: 0 |
| Textbook content sent | Yes: the selected pilot pages 8–14 only, as page images and reconstructed page text |
| Prior completed usage + this request | $0.037717 actual total; $0.962283 remains under the $1.00 ceiling |

The local database was backed up to `data/backups/teachers-2026-11-26T22-37-23-351Z.sqlite3` before applying the existing migrations needed for local sign-in. The Grade 8 Science teaching assignment remained present. `.env.local` was not edited. Preflight lint, typecheck, 103 unit tests, curriculum check, and production build passed before the live request. No test suite or generation command was run afterward.

**Outcome:** the run did not produce a worksheet and must not be treated as a successful pilot. Stop here; inspect the grounding-pack validation failure before any separately authorized future live run. No automatic retry was made.

## INVALID_GROUNDING_PACK offline diagnosis

**REAL_TERRA_RESPONSE_AVAILABLE = NO.** The saved usage event contains provider/model, operation, selected edition/pages, token counts, duration, cost, and the generic status `invalid_grounding_pack`; it contains no output JSON. The grounding cache row for this attempt is `INVALID` with no payload. The transient render directory was removed by the production `finally` block. Searches of the project and local cache found no response/debug capture. Therefore the exact field rejected by that real response, its page citations, IDs, and missing fields cannot be reconstructed or counted offline.

The trace is: `openAIResponses` checks the completed Responses result, obtains `output_text`, and `JSON.parse`s it; `cached-openai.ts` then passes the parsed value into `validatePack(value, physicalPages)`. The stored status is assigned from the thrown `GenerationError` code, so the failure happened after the adapter returned and the value reached the production validator. The prior implementation reduced every semantic failure in `validatePack` to the same code and retained no path-level diagnostic. Exact raw-object and per-field validity are unavailable.

### Provider schema vs production validator

The schema was sent as strict JSON Schema. It declares all nine top-level semantic properties as required arrays; nested property names, basic string/integer/array types, and the `suggestedType` enum align with the validator. The production validator additionally enforces these nine semantic constraints not represented in the provider schema:

| # | Field | Provider contract | Production validator |
| --- | --- | --- | --- |
| 1 | `concepts` | Any array length | At least one concept |
| 2 | All content collections | Any array length | Maximum 24 items per collection; objectives capped at 12 |
| 3 | `*.sourcePages` | Array of integers | Non-empty, unique, and contained in the exact physical page allowlist |
| 4 | Content strings | String only | Non-empty and at most 320 characters (objectives at most 220); only `tables[].title` may be empty |
| 5 | `*.id` | String only | 1–30 ASCII letters/digits/underscore/hyphen and unique within collection |
| 6 | `concepts[].label` | String only | Must contain Arabic characters |
| 7 | `learningObjectivesSuggested[]` | String array | Every item bounded, non-empty, and Arabic |
| 8 | `questionOpportunities[].conceptIds` | String array | Non-empty, unique, and references existing concept IDs |
| 9 | Opportunity page support | Independent integer array | Every cited page must also be supported by one of that opportunity’s referenced concepts |

No server-known identity/provenance fields are requested from Terra. `packIdentity` constructs assignment, edition, checksum, unit/lesson, page lists, schema/prompt versions, provider/model, and grounding mode server-side; `generatedAt`, response model, usage, and estimated cost are also added by the server. Server metadata being model-generated is not supported as a cause.

### Prompt review and classification

The Terra instruction says to use the supplied lesson, treat page content as data, paraphrase in Arabic, cite exact physical pages, preserve notation, and suggest opportunities by concept ID/type. It does not explicitly specify the accepted ID syntax/uniqueness, explicit empty arrays for unused collections, that citations must be restricted to the enumerated `physicalPages`, or that every opportunity page must overlap its referenced concept’s pages. Some of those requirements exist only in code; the exact output’s compliance is unknown.

**Primary root cause category: F. MULTIPLE_ROOT_CAUSES (contract/prompt mismatch is proven; the specific failing response field is unknown).** The strict provider schema does not encode nine downstream semantic rules, while the concise prompt does not explain several reference and empty-collection constraints. There is no evidence of a JSON parser/adapter defect or of Terra being asked to produce server-authoritative metadata. It is not possible to determine whether Terra violated a sound requirement, whether omitted instructions contributed, or which semantic guard fired in this particular run.

| Requested offline finding | Result |
| --- | --- |
| Real Terra response recoverable | NO |
| Structured response / JSON parse | Completed response and parsed JSON reached `validatePack`; raw JSON not retained |
| Top-level shape | Sent schema requires the expected object and all top-level fields; actual parsed field inventory unavailable |
| Exact production validator | `validatePack` in `server/curriculum/grounding-pack.ts` |
| Validation error count / paths | Not retained for original run; cannot determine |
| Out-of-scope page references | Unknown; no output retained |
| Duplicate / invalid IDs | Unknown; no output retained |
| Broken references | Unknown; no output retained |
| Missing fields / collections | Unknown; provider schema requires all top-level properties, but actual output unavailable |
| Server-authoritative metadata mismatch | No such fields are part of Terra’s output schema |
| Offline regression fixture for real response | NO; only a synthetic diagnostic test case was added |
| OpenAI calls / additional provider cost in diagnosis | 0 / $0 |
| Textbook pages transmitted in diagnosis | 0 |

### Safe diagnostics for a future authorized run

Without changing acceptance criteria, `validatePack` now attaches the first field-level failure’s path, validator code, expected shape/rule, and a content-safe actual-value summary to the existing `invalid_grounding_pack` error. The local usage event persists only that diagnostic; text values are never copied into it. A synthetic test verifies the diagnostic path and verifies that sample text is not retained. This is diagnostic instrumentation only; it does not repair this run, weaken validation, alter cache/budget/idempotency behavior, or trigger another request.

Focused diagnostic tests: 3 passed. Lint, typecheck, full unit suite (105 passed), curriculum check (4 spans), and build passed. No OpenAI request was made during diagnosis.

## Terra GroundingPack contract alignment

This is an offline contract update following the rejected Terra result. The provider schema now uses the production validator's shared limits and request-specific physical page allowlist. `validatePack(...)` remains authoritative and retains its previous strictness. The Terra request path uses the same `packSchema(physicalPages)` and `packInstructions(physicalPages)` builders tested below.

Validator semantic rules identified: 9

Rules encoded into provider schema:
- Required top-level collection properties, including the supported `suggestedType` enum.
- `concepts` minimum 1; content collections maximum 24; question opportunities maximum 24; learning objectives maximum 12.
- Non-empty bounded text content up to 320 characters; objectives up to 220 characters; `tables[].title` retains its empty-string allowance and 320-character maximum.
- Grounding ID syntax: 1–30 ASCII letters, digits, underscore or hyphen.
- Non-empty source-page arrays whose values are integers from the exact request's physical-page allowlist.
- Non-empty concept-reference arrays with IDs matching the grounding ID syntax.

Rules remaining validator/prompt-only:
- Unique IDs within each collection and unique page values within each source-page array (the prompt states these explicitly; `validatePack` enforces them).
- Concept references must resolve to IDs in the returned concepts collection; references may not repeat.
- Each opportunity source page must also be supported by a concept referenced by that opportunity.
- Concept labels and learning objectives must contain Arabic; this is explicit in the prompt and enforced by `validatePack`.
- Whitespace-only strings are rejected by `validatePack`; bounded patterns constrain character count, while the semantic validator remains authoritative.

Schema patterns use bounded, lookaround-free forms; Arabic presence remains a prompt/validator rule so the provider contract does not rely on regex features that may be unsupported by the structured-output grammar.

Dynamic page allowlist schema: PASS — schema generated for `[8,9,10,11,12,13,14]` and `[50,51,52]` contains only the respective request pages.
Prompt contract completeness: PASS
Synthetic valid GroundingPack: PASS

Out-of-scope page rejection: PASS
Duplicate-ID rejection: PASS
Broken-reference rejection: PASS
Arabic-content rejection: PASS
Unsupported opportunity-page rejection: PASS

Safe future diagnostic retained: YES — failure code and field-level path/rule plus a content-safe value summary; source text is not persisted.

Grounding prompt version before: 1
Grounding prompt version after: 2

Schema version before: 1
Schema version after: 2

Old invalid cache isolation: PASS — the prior invalid cache identity does not match or satisfy the new versioned pack identity.

Unit tests: PASS — 112 passed, 0 failed.
Focused grounding/provider tests: PASS — 18 passed, 0 failed.
Lint: PASS
Typecheck: PASS
Curriculum check: PASS — 4 curriculum source spans validated.
Build: PASS

OpenAI calls: 0
Additional provider cost: $0
Textbook pages transmitted: 0

**Result:** the Terra GroundingPack contract is aligned offline. No live retry was made; the prior pilot result remains invalid and no artifact was produced.

## Terra v2 controlled grounding retry

Preflight: PASS — lint, typecheck, 112 unit tests, curriculum check (4 spans), and production build all passed.
External textbook gate: NOT ENABLED — `.env.local` remains unchanged; its persistent gate is unset. No process-local external-use override was applied because the selected source failed the readiness gate below.
Visual grounding review gate: BLOCKED — `ALLOW_VISUAL_AI_GROUNDING` is unset, and the exact source pages are currently marked `UNREVIEWED`.
Rights status: `unverified_for_commercial_ai_use`

Lesson: `lesson-01-01` / `المجاهر`
Edition: `ps-edition-af90ad4f440bab1d9789`
PDF SHA: `4c343a5e21d34a558e94ca775904c9a49b309664f932042874492d13bc3ce567`
Physical pages: `[8,9,10,11,12,13,14]` (exact scope confirmed locally)
Page text state: reconstructed text exists for the seven selected pages, but none is human-reviewed.
Lesson approval: absent; no review record exists for this lesson.

Schema version: 2
Prompt version: 2
Cache before Terra: MISS for the exact v2 identity; no existing valid pack found.
Cache key: `7c37672e22980aebbde2b3c015b9b1112528413920fbad76153fd80b520bd811`

Terra model: `gpt-6.1-terra` (not called)
OpenAI request ID: N/A
Input tokens: N/A
Cached tokens: N/A
Output tokens: N/A
Reserved cost: $0
Actual cost: $0
Reservation state: no reservation created

Grounding validation: NOT RUN
Diagnostic if failed: N/A
GroundingPack persisted: NO
Cache status: MISS; no v2 pack written

Concept count: N/A
Fact count: N/A
Definition count: N/A
Relationship count: N/A
Notation count: N/A
Table count: N/A
Figure count: N/A
Objective count: N/A
Question-opportunity count: N/A

Out-of-scope page refs: N/A
Duplicate IDs: N/A
Broken references: N/A
Arabic validation failures: N/A
Unsupported opportunity-page refs: N/A

Luna requests: 0
Worksheet artifact created: NO
Total OpenAI requests in this task: 0
Textbook pages transmitted: 0

Prior pilot actual cost (ledger): $0.037717
New grounding cost: $0
Cumulative actual pilot cost: $0.037717
Remaining under the $1.00 ceiling: $0.962283; no active reservation remains.

**Outcome:** no live Terra call was made. The task’s expected approved-page state does not match the local source records: all seven selected pages are `UNREVIEWED`, and `lesson-01-01` has no human approval. Proceeding would require enabling the separate unreviewed-page visual-grounding override. That override was not enabled, and no textbook content left the machine. Review and approve the selected pages and lesson through the existing review flow before a new controlled Terra attempt.

## Human review of Terra v2 pilot source

Review UI inspected locally at `/dev/grounding` for edition `ps-edition-af90ad4f440bab1d9789`, lesson `lesson-01-01` / `المجاهر`. The UI maps physical PDF pages 8–14 to printed pages 4–10. The neighboring boundary preview shows prior page 7, first lesson page 8, final lesson page 14, and next lesson page 15; the next lesson begins with `عالم الخلية`. The selected lesson is in unit `الخلية والحياة`.

| Physical page | Printed page | Review state in UI | Inspection notes |
| --- | ---: | --- | --- |
| 8 | 4 | `UNREVIEWED`; `NEEDS_LAYOUT_REVIEW` | Text extraction `PARTIAL`, 24 glyph errors, replacement character present. Printed page shows the lesson opening and microscope-history material; reconstructed Arabic order is visibly disrupted. |
| 9 | 5 | `UNREVIEWED`; `NEEDS_NOTATION_REVIEW` | Text extraction `PARTIAL`, 24 glyph errors, replacement character present. Printed page has microscopy questions and images; reconstructed text visibly contains corrupted glyphs and ordering defects. |
| 10 | 6 | `UNREVIEWED`; `NEEDS_NOTATION_REVIEW` | Text extraction `PARTIAL`, 17 glyph errors, replacement character present. UI flags notation review; page includes a magnification relationship and an activity. |
| 11 | 7 | `UNREVIEWED`; `NEEDS_LAYOUT_REVIEW` | Text extraction `PARTIAL`, 12 glyph errors, replacement character present. Page continues activity/questions with microscopy imagery; layout/order comparison remains required. |
| 12 | 8 | `UNREVIEWED`; `NEEDS_NOTATION_REVIEW`, `NEEDS_LAYOUT_REVIEW` | Text extraction `PARTIAL`, 15 glyph errors, replacement character present. Page includes more microscope activity instructions and images; both notation and layout checks remain open. |
| 13 | 9 | `UNREVIEWED`; `NEEDS_LAYOUT_REVIEW` | Text extraction `PARTIAL`, 26 glyph errors, replacement character present. Page includes electronic microscope material and questions; layout/order check remains open. |
| 14 | 10 | `UNREVIEWED`; `NEEDS_LAYOUT_REVIEW` | Text extraction `PARTIAL`, 8 glyph errors, replacement character present. Printed page contains a project activity and images. The next lesson starts on physical page 15. |

Inspection outcome: **not approved**. This inspection found concrete reconstruction defects on pages 8–9 and unresolved notation/layout flags across the span. The UI reports `0/7` lesson pages reviewed, `0/13` lessons approved, and no lesson approval record. No reviewer name was entered, no page/lesson decision was saved, and no existing review state was changed. The visual inspection did not produce a line-by-line human transcription approval; an authorized human reviewer must compare and decide each page and confirm the lesson boundary in the review UI.

Disposition recommendation: `NEEDS_CORRECTION` for pages 8–14 because all seven stored reconstructions are `PARTIAL` and contain the replacement character. This is a report-only recommendation; persisted page states remain `UNREVIEWED` pending the human reviewer’s actual decisions.

Read-only local gate evaluation: `activationReady = false`; `activeSourceCount = 0`; `lesson-01-01` approval `UNREVIEWED`; physical pages 8–14 each have `extractionQuality = PARTIAL` and a replacement character. No activation or database write was performed.

Activation gate: **BLOCKED** — the seven pages remain `UNREVIEWED`, the lesson remains `UNREVIEWED`, and source activation is not ready. No visual-grounding override or external-textbook setting was enabled. No Terra request or other OpenAI request was made; no textbook content was transmitted. No budget reservation was created.

**Human-review result:** source correction and human sign-off are still required before the controlled Terra test.

## Grade 8 Science pages 8–14 reconstruction repair

Physical pages: 8–14. Printed pages: 4–10. Lesson boundary: `lesson-01-01` / `المجاهر`, 8–14; next lesson `عالم الخلية` starts at 15. Boundary unchanged.

Correction to the preceding inspection: the earlier `PARTIAL` / replacement-character counts came from the preserved normalized source, not the reconstructed candidate. The review UI displayed a diff containing deleted characters under its reconstructed-text heading. The candidate now displays directly; the audit diff remains available in a collapsed, explicitly labelled panel. No textbook paragraph or raw extraction was overwritten.

The existing font reconstruction already removes 126 traced empty continuation placeholders using font/context mappings. No new glyph substitutions were required in this pass. Each removal is validated against the normalized source and hash. The diagnostic inventory is `curriculum-data/catalog/lesson-spans/ps-edition-af90ad4f440bab1d9789/font-recovery/pilot-pages-8-14-diagnostic.csv` (one row per occurrence; source font/glyph coordinates remain in `GLYPH-POSITIONS.csv` and `FONT-GLYPH-MAP.csv`). Classification: `EXACT_FONT_MAPPING`, empty continuation, HIGH confidence. No private-use characters remain in these candidates. These are technical mappings, not human approvals.

| Physical / printed | Replacement chars before | After | Notation flags remaining | Layout flags remaining | Reconstruction status |
| --- | ---: | ---: | ---: | ---: | --- |
| 8 / 4 | 24 | 0 | 0 | 1 | NEEDS_LAYOUT_REVIEW |
| 9 / 5 | 24 | 0 | 1 | 0 | NEEDS_NOTATION_REVIEW |
| 10 / 6 | 17 | 0 | 1 | 0 | NEEDS_NOTATION_REVIEW |
| 11 / 7 | 12 | 0 | 0 | 1 | NEEDS_LAYOUT_REVIEW |
| 12 / 8 | 15 | 0 | 1 | 1 | NEEDS_NOTATION_REVIEW; NEEDS_LAYOUT_REVIEW |
| 13 / 9 | 26 | 0 | 0 | 1 | NEEDS_LAYOUT_REVIEW |
| 14 / 10 | 8 | 0 | 0 | 1 | NEEDS_LAYOUT_REVIEW |

Replacement chars before: 126 (normalized baseline).
Replacement chars repaired: 126 by existing deterministic reconstruction; new substitutions this pass: 0.
Replacement chars unresolved: 0.
Notation issues resolved: 0; remaining: 3 page flags (9, 10, 12). In particular the magnification formula on physical page 10 still needs comparison against the image.
Layout issues resolved: 0; remaining: 5 page flags (8, 11, 12, 13, 14). Do not interpret zero replacement characters as correct reading order. The page 14 candidate still splits/reorders text fragments across lines, including the opening sentence and final question. A scoped layout reconstruction is still needed before claiming full text fidelity.
Visual information: `VISUAL_INFORMATION_PRESENT` throughout; no figure prose was invented.

Technical reconstruction ready for human review: candidates are available for inspection on all seven pages, but full text-corruption resolution is NOT certified. Pages still requiring layout investigation: 8, 11, 12, 13, 14. Notation remains unapproved on 9, 10, 12.

Human page approvals saved: 0.
Page decisions saved: 0.
Lesson approval saved: NO.
Reviewer identity entered: NO.
activationReady: false.
activeSourceCount: 0.

Checks: lint PASS; typecheck PASS; unit tests 113/113 PASS; focused reconstruction/normalization tests 6/6 PASS; curriculum check PASS (4 spans); build PASS. New regression test verifies all seven candidate hashes, zero replacement/private-use characters, counts, printed/physical mappings, unchanged lesson boundaries, and absent approvals. Playwright reopened `/dev/grounding`; candidate text is displayed directly and local page renders load. All remaining notation/layout flags are preserved.

OpenAI calls: 0.
Textbook pages transmitted externally: 0.
Additional provider cost: $0.

GRADE 8 SCIENCE RECONSTRUCTION BLOCKED:
14 — reconstructed Arabic reading order still fragments/reorders the opening sentence and final question; layout review remains unresolved (also flagged on 8, 11, 12, 13).

## Physical page 14 Arabic reading-order repair

Page 14 root cause: Poppler layout segmentation splits same-baseline Arabic into multiple lines because detached vowel marks have different vertical extents. It also emits the separated fragments out of visual order. This affects the opening sentence, paragraph continuation, instruction and last question. No multi-column body, Latin scientific run, table, superscript formula or missing OCR region was found on this page.

A page-14-only deterministic geometry candidate now groups the PDF bounding-box word spans by vertical proximity inside explicit heading/body/questions regions, sorts fragments geometrically, and converts visual Arabic runs to logical reading order while keeping numeric/Latin runs atomic. This is line-local ordering, not whole-page string reversal. The original font reconstruction remains untouched. The loader overlays the layout candidate only after validating its base hash, text hash and a bijective source-character index map: every non-whitespace source character must appear exactly once. Only whitespace and order may change. The existing candidate fingerprint changes, invalidating stale local drafts/sign-offs normally.

Diagnostic/reproducible generator: `scripts/page14-layout.py`.
Local span diagnostic, candidate, source indices and provenance: `curriculum-data/catalog/lesson-spans/ps-edition-af90ad4f440bab1d9789/reconstructed/page14-layout.json`. Contains local source text; no full paragraphs are duplicated here.

Replacement chars before: 0.
Replacement chars after: 0.
Text spans: 188 bounding-box word spans, retained in the diagnostic.
Extracted nonblank instructional line fragments before: 18.
Visual lines after grouping: 11.
Fragment/order issues before: five of the eleven visual lines split into multiple Poppler line fragments; opening and last question visibly emitted in wrong order.
Fragment/order issues after: 0 detected line-sequence splits in the geometry candidate. Heading, six body lines, instruction and three questions now follow the printed order.
RTL line grouping: top-to-bottom, right-to-left logical line reconstruction; 8-point vertical tolerance is scoped to this pinned page.
Mixed LTR/RTL handling: Latin/numeric runs remain atomic; synthetic `H2O` and `123` fixtures pass. No such scientific token is present in the instructional text of page 14.
Figure/table/caption handling: the four-image panel remains visual information, not invented prose. The folio outside the instructional frame is excluded from text as before. Semantic-region separation is tested.

Pages 8–13 regression check: original reconstructed hashes unchanged; replacement count remains 0; physical/printed mapping unchanged. Source extraction, previous font candidate, lesson boundaries and human-review files unchanged.
Page 15 boundary check: `المجاهر` remains 8–14 (printed 4–10); `عالم الخلية` starts 15.

Playwright comparison: reopened `/dev/grounding` at page 14 and inspected rendered PDF beside the new candidate. Opening sentence, body-line sequence, heading, instruction and final question now match the visible sequence. The deleted-glyph audit stays collapsed. Existing PDF tatweel and detached-diacritic spacing are retained for human comparison, not rewritten as fresh prose.

Page 14 technically ready for human review: YES, as an inspectable layout candidate; this is not a human fidelity approval.
Automatic blockers remaining: none detected for replacement characters or visual line ordering on page 14.
Human-review blockers remaining: all page decisions and lesson approval; existing notation/layout/visual-dependency review checks remain unchanged, including page 14 `NEEDS_LAYOUT_REVIEW`.

Page approvals saved: 0.
Lesson approval saved: NO.
Reviewer identity entered: NO.
activationReady: false.
activeSourceCount: 0.

Focused tests: 8/8 PASS (font, geometry, normalization and approval separation).
Total tests: 115/115 PASS.
Lint: PASS.
Typecheck: PASS.
Curriculum check: PASS (4 source spans).
Build: PASS (existing Lucide `use client` bundler warnings only).

OpenAI calls: 0.
Textbook pages transmitted externally: 0.
Additional provider cost: $0.

GRADE 8 SCIENCE PAGES 8–14 READY FOR HUMAN APPROVAL

## Arabic grapheme and diacritic reconstruction

This pass supersedes the prior seven-page readiness claim: page 14 line ordering was improved, but combining-mark ownership was not verified by that repair. The code-point reversal could move marks to the wrong base or leave them separated by whitespace.

New local implementation: `scripts/pilot-graphemes.py` groups base+marks before visual-to-logical ordering, normalizes NFC without stripping marks, and preserves numeric/Latin runs. `scripts/repair-pilot-graphemes.py` uses the pinned local PDF and native Poppler glyph trace to rebuild page 14. Mark-only glyphs attach to same-font base glyphs by geometry before sorting; ties and distant candidates fail explicitly. Coincident elongation overprints and known placeholder continuations are excluded, and the complete non-whitespace character inventory is required to equal the original font candidate before saving. No prose is transcribed or invented.

Page 14 diagnosis: 30 mark-only glyph records, 31 combining code points, including a shadda+damma record. All have same-font geometric attachment candidates under the threshold, with no tie at the configured ambiguity tolerance. The candidate preserves every source combining mark; 27 detached sequences become 0. The opening text, instruction, shadda/vowel combinations and final question now retain base ownership; e.g. the short cluster `صمّمْ` is regression-tested. No diacritic removal policy is applied to textbook content.

Original font reconstruction and geometry candidate remain preserved. Previous layout candidate: `reconstructed/page14-layout-before-graphemes.json`. New candidate and exact base/mark glyph IDs, coordinates, font identity and Unicode: `reconstructed/page14-layout.json`. Seven-page glyph inventory: `reconstructed/grapheme-diagnostic.json`. Paths are relative to the pinned edition folder. These private diagnostics contain source text and are not duplicated into this report.

| Physical page | Detached sequences before | After | Misattached mark ownership |
| --- | ---: | ---: | --- |
| 8 | 51 | 51 | Not fully verified; unchanged |
| 9 | 58 | 58 | Not fully verified; unchanged |
| 10 | 72 | 72 | Not fully verified; unchanged |
| 11 | 36 | 36 | Not fully verified; unchanged |
| 12 | 31 | 31 | Not fully verified; unchanged |
| 13 | 36 | 36 | Not fully verified; unchanged |
| 14 | 27 | 0 | 31 marks geometrically attached; no ambiguous ties detected |

Detached combining-mark sequences total before: 311; after: 284.
Misattached marks total before/after: UNKNOWN across pages 8–13; cannot honestly claim zero. Detached sequence counts use a combining code point at the beginning of text or following whitespace, not a count of all marks.
Grapheme normalization: NFC, Unicode mark categories grouped with bases; multi-mark clusters retained. RTL reconstruction regression: page 14 remains 11 lines; scientific LTR synthetic runs preserved. Pages 8–13 candidates and hashes unchanged, zero replacement characters retained. Their mark attachment is still unresolved and not automatically changed from geometry alone because their source spans/figures need independent ownership verification.

Review UI: invalidated reviewed text no longer overrides the new reconstruction by default. Existing human reviewer identity and notes were observed in browser state; they were retained, not entered or edited by this task. Page 14 is REVIEW_REQUIRED_AGAIN because the candidate fingerprint changed. All human, notation, layout and lesson flags remain untouched. Human approvals saved by this task: 0.

Local gate: activationReady=false; activeSourceCount=0; lesson approval UNREVIEWED. Lesson boundary remains 8–14; next lesson begins on 15.

Checks: lint PASS; typecheck PASS; 116/116 normal tests PASS; 9/9 focused font/grapheme/RTL/normalization tests PASS; curriculum check PASS (4 spans); build PASS. Synthetic tests cover fatha, kasra, damma, tanween, sukun, superscript alif, shadda+vowel, detached PDF mark spans, Arabic+numbers and Arabic+Latin.

OpenAI calls: 0. Human approvals saved: 0. Textbook content transmitted externally: 0. Additional provider cost: $0.

GRADE 8 SCIENCE DIACRITIC RECONSTRUCTION BLOCKED:
8–13 — 284 detached combining-mark sequences remain in the preserved reconstructed candidates; their PDF base-glyph ownership has not yet been verified. Page 14 has been repaired, but seven-page fidelity is not certified.

## Physical page 8 Arabic grapheme repair

Physical page 8 / printed page 4 only. Baseline reproduced before candidate creation: 51 detached sequences. This is measured as a combining mark at the start of text or immediately following whitespace.

Detached sequences before: 51.
Detached sequences after: 0.
Combining marks before: 69.
Combining marks after: 69.
Mark-only glyph records: 69.
Multi-mark records: 0 on this page; the shared implementation continues to support and test multi-mark clusters.
Same-font candidate bases: 69 selected base owners.
Geometrically attached: 69 combining marks.
Ambiguous: 0 under the existing geometry threshold (0.1 point distance margin).
Unresolved: 0.
Misattached marks detected in the new geometry assignment: 0; no linguistic inference is used to choose owners.
Character inventory preserved: YES — every non-whitespace character is mapped exactly once from the preserved font candidate, including every mark. NFC is applied without stripping tashkeel. No superscript-alif/hamza sequence was invented.

Implementation reuses `scripts/pilot-graphemes.py`: same-font base selection, compatible vertical region (<6 points), bounded horizontal distance (<=6 points), explicit failure on ties/distant candidates, and mark attachment before ordering. `scripts/repair-page8-graphemes.py` checks the pinned PDF checksum and produces only `reconstructed/page8-graphemes.json`. This private diagnostic retains native glyph IDs, Unicode, font ID, x/y and advance width, all base/mark assignments, candidate hashes and per-character source indices.

The geometry stream identifies each marked base. Unique local base-character contexts transfer that identity into the existing candidate, requiring one unambiguous match in both streams. Context lengths are recorded; ambiguous transfers fail closed. This transfer does not select ownership from adjacent logical characters: ownership is established first from PDF geometry. It preserves the existing base-letter, punctuation and numeric sequence. Full source/raw/font reconstruction is retained; the previous page-8 candidate remains unchanged in `reconstructed/pages.jsonl`. No old candidate or extraction is overwritten.

Layout/reading-order regression: none introduced. Existing line/block sequence and line breaks are retained. Numbers such as 250 and 1674 are untouched rather than regenerated from reversed glyph runs. Images remain separate; no figure prose is added. Existing layout concerns are not certified by this mark-only repair, and NEEDS_LAYOUT_REVIEW remains set. The source-index bijection is checked again by the server loader before the new candidate is exposed.

Page 8 technically ready for human review: YES for the repaired combining-mark candidate; this is not page/lesson approval or a certification of the older layout order.
Pages 9–13 unchanged: YES — their loaded hashes still equal the original font-candidate hashes (regression test).
Page 14 verified repair unchanged: YES — its file was not written; loaded candidate hash remains `290262672fc2a3fd9d1cfaecf093c5e2cbe736abb33fdd68bfeaa3334be0776a`, 11 lines, with the grapheme regression tests passing.
Lesson boundary unchanged: YES — المجاهر physical 8–14, printed 4–10; عالم الخلية begins at physical 15.

Playwright reopened `/dev/grounding`, selected physical page 8, and displayed the local PDF image and new candidate directly. Candidate DOM contains 69 marks and zero detached sequences, including the exact small cluster `الدّرس`. Audit/deleted-glyph diff remains separate and collapsed. Marks and combinations were inspected against the image and glyph ownership records. Existing reviewer identity was retained without editing. Page 8 remains UNREVIEWED; lesson remains UNREVIEWED. No approval action was clicked.

Read-only gate: activationReady=false; activeSourceCount=0. Existing human, notation and layout flags remain intact. Remaining pages 9–13 still need their own scoped mark repairs; this result applies only to page 8.

Checks: lint PASS; typecheck PASS; 117/117 unit tests PASS; 10/10 focused reconstruction/grapheme/normalization tests PASS; curriculum check PASS (4 source spans); build PASS (existing Lucide warnings only). The page-8 regression verifies baseline 51, resulting zero detached marks, all 69 marks preserved without duplication, geometry provenance, unchanged base sequence and a small exact Unicode cluster.

Human approvals saved: 0.
Reviewer identity entered by this task: NO.
Lesson approval saved: NO.
OpenAI calls: 0.
Textbook pages transmitted externally: 0.
Additional cost: $0.

GRADE 8 SCIENCE PAGE 8 DIACRITIC RECONSTRUCTION VERIFIED

## Physical page 9 Arabic grapheme repair

Scope: physical page 9, printed page 5 only. The unmodified font candidate reproduced the required baseline of 58 detached sequences before any page-9 candidate was created.

Detached sequences before: 58.
Detached sequences after: 0.
Combining marks before: 75.
Combining marks after: 75.
Mark-only glyph records: 71.
Multi-mark records: 4; each record's marks retain the same base owner.
Same-font selected base candidates: 71 assignments.
Geometrically attached: 75 combining code points.
Ambiguous: 0.
Unresolved: 0.
Misattached detected: 0 under the shared geometry checks; human fidelity review remains pending.
Character inventory preserved: YES — every non-whitespace character appears exactly once, verified by source-index bijection and full character-multiset comparison.
Base-text order preserved: YES — excluding whitespace/marks, before and after are identical. Existing line structure, punctuation, numbers, scientific symbols and LTR runs are not regenerated or reversed.
Notation flag preserved: YES — NEEDS_NOTATION_REVIEW remains set.
Page 9 technically ready for human review: YES for this combining-mark candidate. This does not certify existing layout order or approve notation.

Implementation: the thin `scripts/repair-page8-graphemes.py` wrapper now accepts `--page 9` (default remains 8). It uses the same `scripts/pilot-graphemes.py` ownership algorithm without changing thresholds: same font, vertical distance <6 points, horizontal distance <=6 points, nearest valid base and 0.1-point ambiguity margin. No threshold was loosened. PDF checksum is checked before native glyph tracing. The local neighborhood is restricted to compatible line geometry, preventing attachment into remote caption/activity regions. Unique local source contexts transfer the geometrically identified base into the original candidate; ambiguity at either stage fails closed. NFC preserves all marks and multi-mark clusters; no tashkeel-removal helper is used.

New private candidate/provenance: `curriculum-data/catalog/lesson-spans/ps-edition-af90ad4f440bab1d9789/reconstructed/page9-graphemes.json`. It contains native glyph IDs, Unicode/font identity, x/y and advance geometry, base assignments, source-character indices, unique-context transfer evidence and hashes. Raw extraction and font reconstruction remain unchanged in their original layers. The prior loaded page-9 candidate is retained in `reconstructed/pages.jsonl`.

Playwright: reopened `/dev/grounding` and selected page 9. The actual local PDF render loaded, and the direct candidate pane contained 75 marks and zero whitespace-detached sequences. The rendered questions, activity label, multi-mark words and notation region were inspected alongside the candidate and glyph records. The separate audit/deleted-glyph diff stays collapsed. Scientific numbers/symbols remain exactly in the pre-existing base sequence; notation approval remains human-controlled. No Approve action was clicked and no reviewer field was edited.

Page 8 verified repair unchanged: YES — loaded hash matched the pre-task snapshot.
Pages 10–13 unchanged: YES — all loaded hashes matched the pre-task snapshot.
Page 14 verified repair unchanged: YES — loaded hash matched the pre-task snapshot; its candidate file was not written.
Lesson boundary unchanged: YES — المجاهر physical 8–14, printed 4–10; عالم الخلية starts at physical 15.
Human state: full page-9 audited record and lesson approval compared equal to the pre-task snapshot; page 9 remains UNREVIEWED. Existing reviewer identity and human flags retained.
Read-only gate: activationReady=false; activeSourceCount=0.

Checks: lint PASS; typecheck PASS; 118/118 unit tests PASS; 11/11 focused font/grapheme/normalization tests PASS; curriculum check PASS (4 spans); build PASS (existing Lucide warnings only). Page-9 regression covers baseline 58, 75 marks preserved, 71 ownership records, 75 transfer records, zero ambiguous/unresolved attachments, source-character multiset and base-order equality, and notation flag preservation.

Human approvals saved: 0.
OpenAI calls: 0.
Textbook pages transmitted externally: 0.
Additional cost: $0.

GRADE 8 SCIENCE PAGE 9 DIACRITIC RECONSTRUCTION VERIFIED

## Physical page 10 Arabic grapheme repair

Outcome: fail-closed diagnostic; no page-10 candidate was created or changed.

Detached sequences before: 72 (reproduced before any attempted reconstruction).
Detached sequences after: 72 (existing candidate retained).
Combining marks before: 86.
Combining marks after: 86 (no candidate mutation).
Mark-only glyph records: 81.
Multi-mark records: 5.
Same-font geometric owner assignments: 81, covering 86 combining code points.
Geometrically attached in diagnostic: 86; committed to new candidate: 0.
Ambiguous geometric nearest-base ties: 0 under unchanged thresholds.
Unresolved source-identity transfers: at least 1; processing stops at the first failure, so the full unresolved count is not claimed.
Misattached detected: not certified; original detached-mark candidate remains unchanged.

Exact blocker: `AMBIGUOUS_MARK_ATTACHMENT: candidate base identity 809`. This is U+0636 (ض) with U+0650 (kasra). Native mark glyph 11961 lies at x=481.664, y=551.050, and the shared geometry selects base glyph 11962. The current source candidate splits/reorders this word across fragments. No unique 5–34-character source context identifies that geometry-backed base in the original candidate. `candidateMatches=[]`. This is a source-identity transfer failure, not a reason to relax the same-font/6-point/0.1-point geometry rules. No arbitrary logical neighbor was selected.

Reproducible read-only command: `python3 scripts/diagnose-page10-graphemes.py`. Private diagnostic: `curriculum-data/catalog/lesson-spans/ps-edition-af90ad4f440bab1d9789/reconstructed/page10-grapheme-blocker.json`. It retains PDF glyph IDs, Unicode, fonts, x/y, advance geometry and proposed geometric attachments without writing a new candidate or approval. The shared transfer helper now optionally returns safe failure metadata; successful page-8/9 behavior is unchanged. The original font candidate remains the loaded page-10 candidate.

Character inventory preserved: YES, unchanged.
Base-text order preserved: YES, unchanged.
Numeric tokens preserved: YES, unchanged.
Operators preserved: YES, unchanged.
LTR notation order preserved: YES relative to the existing candidate, unchanged; this does not certify its correctness against the PDF.
Notation flag preserved: YES, NEEDS_NOTATION_REVIEW.

Playwright opened `/dev/grounding` at physical page 10 and loaded the actual PDF image. The visible magnification relationship and instruction region were inspected. DOM confirms the original candidate still has 72 detached sequences and the notation-review flag. No new repaired candidate was presented as valid, no formula was edited, no approval action was clicked and no reviewer field was edited. Existing layout must be resolved sufficiently to pin the affected base identity before this mark-only transfer can safely proceed; no general layout rewrite was attempted.

Page 10 technically ready for human review: NO as a fully repaired diacritic candidate; diagnostic evidence is available for review.
Pages 8–9 verified repairs unchanged: YES.
Pages 11–13 unchanged: YES.
Page 14 verified repair unchanged: YES.
All six other loaded candidate hashes compared equal to the pre-task snapshot. Full page-10 audited record and lesson approval also compared equal to their pre-task snapshots.
Lesson boundary unchanged: المجاهر physical 8–14; عالم الخلية starts at physical 15.
Read-only activationReady=false; activeSourceCount=0.

Checks: lint PASS; typecheck PASS; 119/119 unit tests PASS; 12/12 focused font/grapheme/normalization tests PASS; curriculum check PASS (4 source spans); build PASS (existing Lucide warnings only). New regression reproduces baseline 72, checks the exact blocker/base hash, confirms no candidate replacement, keeps the notation flag, and tests rejection of a reordered synthetic owner context.

Human approvals saved: 0.
OpenAI calls: 0.
Textbook pages transmitted externally: 0.
Additional cost: $0.

GRADE 8 SCIENCE PAGE 10 DIACRITIC RECONSTRUCTION BLOCKED:
Kasra glyph 11961 / base ض glyph 11962 — the existing candidate reorders the marked word, preventing unique source-identity transfer at geometry base index 809. No guessed attachment or new candidate was saved.

## Page 10 source-identity transfer repair

Root cause: the old context matcher assumed that the geometry stream's neighboring base-character order also existed in the candidate. Page 10 splits/reorders a marked fragment, so no unique 5–34-character substring identified base glyph 11962. Geometry ownership itself was already unique and remains unchanged.
Old transfer mechanism: unique local textual context around the geometry-selected base.
New stable identity mechanism: the native Poppler tracer temporarily substitutes U+06FF (same Arabic AL bidi class) for one selected base glyph, retaining its native glyph geometry. The emitted page must reproduce the immutable raw extraction exactly when that marker is replaced by the original base. The normalized marker stream must likewise reproduce the existing normalized layer exactly. Its unique offset is therefore the glyph's normalized source identity. Subtracting the existing verified continuation-removal offsets carries that identity into the font candidate. Any failed round trip, nonunique marker or unexpected character fails closed. No candidate substring lookup or Arabic-language inference is used.

Glyph 11961 geometry owner: 11962 (unchanged).
Glyph 11962 candidate transfer: PASS — normalized source code-point index 2145; font-candidate source index 2128. The new candidate's sourceIndices map carries source index 2128 to exactly one ض; the kasra is attached there. All 81 owned base glyph identities passed independent raw and normalized round trips, covering all 86 marks. No new structural blocker appeared.

Implementation: `scripts/pdf-font-trace.cpp` adds opt-in identity-marker tracing and single-page tracing with the original global glyph counter offset. Default extraction/recovery behavior is unchanged. `scripts/pilot-graphemes.py` adds source-index attachment that accepts reordered candidate positions, checks identity uniqueness, and never searches neighboring words. `scripts/repair-page10-identities.py` traces identities and writes only `reconstructed/page10-graphemes.json` for the pinned edition. It retains native glyph/base IDs, source offsets, hashes, attachment provenance and the existing character bijection. The original font candidate and prior failed diagnostic remain unchanged for audit.

Detached sequences before: 72.
Detached sequences after: 0.
Combining marks before: 86.
Combining marks after: 86.
Geometrically attached: 86 combining code points, 81 mark records (including 5 multi-mark records).
Identity-transfer failures: 0.
Ambiguous geometry: 0.
Unresolved geometry: 0.
Character inventory preserved: YES — exact non-whitespace character multiset and a bijective source-index map.
Base-text order preserved: YES — base sequence excluding marks/whitespace is identical to the original candidate. No layout/prose rewrite.
Numeric/operator/LTR notation sequence: unchanged as part of that base sequence; no formula correction or approval is claimed.
Notation flag preserved: YES — NEEDS_NOTATION_REVIEW remains set.

Pages 8–9 verified repairs unchanged: YES.
Pages 11–13 unchanged: YES.
Page 14 verified repair unchanged: YES.
All six loaded hashes matched the pre-repair snapshot. Page-10 audited human record and lesson approval compared equal to that snapshot. Lesson boundaries remain المجاهر physical 8–14 and عالم الخلية beginning at 15. Read-only activationReady=false; activeSourceCount=0.

Focused tests: 13/13 PASS. The synthetic C D A B candidate keeps source indices 2,3,0,1; a mark owned by source B follows B's identity, not its new neighboring text. Duplicate source identities are rejected. The real regression verifies 11961→11962→source index→candidate ض, all 86 marks, no detached sequences, source-character bijection, unchanged base order and notation flag. Previous page-8, page-9 and page-14 tests pass; the earlier blocker remains preserved as historical evidence.
Total tests: 120/120 PASS.
Lint: PASS.
Typecheck: PASS.
Curriculum check: PASS (4 spans).
Build: PASS (existing Lucide warnings only).

Human approvals saved: 0.
Lesson approval unchanged: YES.
Reviewer state unchanged: YES.
OpenAI calls: 0.
Textbook content transmitted externally: 0.
Additional cost: $0.

GRADE 8 SCIENCE PAGE 10 DIACRITIC RECONSTRUCTION VERIFIED

## Physical page 11 Arabic grapheme repair

Physical page 11 / printed page 7 only. Baseline 36 was reproduced from the unchanged font candidate before generating a new candidate.

Detached sequences before: 36.
Detached sequences after: 0.
Combining marks before: 46.
Combining marks after: 46.
Mark-only glyph records: 45.
Multi-mark records: 1.
Valid geometry-owned base assignments: 45, covering all 46 marks.
Stable identity transfers: 45 owned base identities; each independently passed raw and normalized extraction round trips.
Ambiguous geometry: 0 under the existing threshold.
Unresolved geometry: 0.
Identity-transfer failures: 0.
Misattached detected: 0 under the geometry/provenance checks; human fidelity approval is still pending.
Character inventory preserved: YES — non-whitespace character multiset and source-index bijection verified.
Base-text order preserved: YES — before/after base sequence excluding marks and whitespace is identical.
Layout flag preserved: YES — NEEDS_LAYOUT_REVIEW remains set.

Implementation reuses the shared `scripts/pilot-graphemes.py` geometry and source-index attachment primitives. The thin `scripts/repair-page10-identities.py` wrapper now accepts `--page 11`, with baseline 36 enforced; the default remains page 10. Only the page-11 candidate was generated in this task. Font matching, vertical <6-point bound, horizontal <=6-point bound and 0.1-point ambiguity margin are unchanged. No textual-context fallback, linguistic owner inference, OCR or manual prose rewrite was used.

Each mark first receives its same-font owner in compatible local baseline geometry. An Arabic same-bidi-class marker traces that exact base through native Poppler output; replacement must round-trip to the immutable raw source, then to the normalized source. The existing continuation-removal offsets map that source index into the font candidate. The mark attaches through the stable source index regardless of candidate neighbors. Caption/activity/body material is not reordered or merged; local geometry remains bounded to the original compatible baseline, and the whole character inventory is checked before save. NFC preserves marks and multi-mark ownership; none are stripped.

New private candidate: `curriculum-data/catalog/lesson-spans/ps-edition-af90ad4f440bab1d9789/reconstructed/page11-graphemes.json`. It preserves glyph IDs, font/Unicode/x/y/advance geometry, mark/base ownership, stable source indices and candidate hashes. Raw extraction and previous font candidate remain unchanged in their existing layers. The loader applies the new candidate only after validating its base hash, content hash and character bijection.

Page 11 technically ready for human review: YES for the repaired combining-mark candidate; this does not certify the existing layout order. Human layout review is still required.
Playwright: opened `/dev/grounding`, selected physical page 11 and compared the actual local PDF render with the directly displayed candidate, including question text, activity heading and figure captions. Candidate DOM contains 46 marks, zero detached sequences and the existing layout flag. Audit/deleted-glyph information remains separately available and collapsed. No approval control was clicked; no reviewer field was edited.

Pages 8–10 verified repairs unchanged: YES — loaded hashes equal the pre-task snapshot.
Pages 12–13 unchanged: YES — loaded hashes equal the pre-task snapshot.
Page 14 verified repair unchanged: YES — loaded hash equals the pre-task snapshot.
Lesson boundary unchanged: YES — المجاهر physical 8–14, printed 4–10; عالم الخلية starts at physical 15.
Human state: full page-11 audited record and lesson approval compare equal to the pre-task snapshot. Page 11 remains UNREVIEWED; reviewer state is retained.
Read-only gate: activationReady=false; activeSourceCount=0.

Checks: lint PASS; typecheck PASS; 121/121 unit tests PASS; 14/14 focused grapheme/source-identity/normalization tests PASS; curriculum check PASS (4 spans); build PASS (existing Lucide warnings only). Page-11 regression verifies baseline 36, preservation of all 46 marks, 45 source identities/ownership records, exact identity-to-candidate base characters, zero detached marks, full character inventory, unchanged base sequence and retained layout flag. Pages 8, 9, 10 and 14 regressions also pass.

Human approvals saved: 0.
OpenAI calls: 0.
Textbook pages transmitted externally: 0.
Additional cost: $0.

GRADE 8 SCIENCE PAGE 11 DIACRITIC RECONSTRUCTION VERIFIED

## Physical page 12 Arabic grapheme repair

Scope: physical page 12, printed page 8 only. The unchanged font candidate reproduced baseline 31 before a new candidate was written.

Detached sequences before: 31.
Detached sequences after: 0.
Combining marks before: 37.
Combining marks after: 37.
Mark-only glyph records: 37.
Multi-mark records: 0 on this page; shared multi-mark regression coverage remains intact.
Geometry-owned base assignments: 37.
Geometrically attached: 37 combining marks.
Stable identity transfers: 37 owned base glyphs, each independently traced through raw and normalized extraction round trips.
Ambiguous geometry: 0 under the unchanged threshold.
Unresolved geometry: 0.
Identity-transfer failures: 0.
Misattached detected: 0 under geometry/provenance checks; human fidelity review is still pending.
Character inventory preserved: YES — exact non-whitespace character multiset and source-index bijection checked.
Base-text order preserved: YES — base sequence excluding marks/whitespace is identical.
Numeric tokens preserved: YES, exact sequence regression passes.
Operators preserved: YES, exact sequence and full base-text regression pass.
LTR runs preserved: YES, existing Latin/numeric sequence unchanged.
Notation flag preserved: YES — NEEDS_NOTATION_REVIEW.
Layout flag preserved: YES — NEEDS_LAYOUT_REVIEW.

Implementation: the existing `scripts/repair-page10-identities.py` wrapper now supports `--page 12`, guarded by baseline 31. Its default remains page 10. It reuses `scripts/pilot-graphemes.py` without changing ownership thresholds, font matching or source-identity logic. Ownership is established before candidate mapping: same-font glyph geometry, compatible vertical locality (<6 points), horizontal bound (<=6 points), nearest valid base, and explicit 0.1-point ambiguity margin. Stable identity markers must round-trip exactly to pinned raw and normalized source text. Existing continuation-removal offsets carry the proven source identity into the font candidate. No textual-neighbor fallback or language-based guessing is used.

New private candidate and provenance: `curriculum-data/catalog/lesson-spans/ps-edition-af90ad4f440bab1d9789/reconstructed/page12-graphemes.json`. It retains native mark/base glyph IDs, font/Unicode/x/y/advance geometry, stable source indices, character map and hashes. Raw/font layers and prior candidate remain intact. NFC retains source marks; no prose, formula, region or line order was rewritten. The source-index loader independently validates the candidate against the font layer before displaying it. No attachment requires crossing the compatible local glyph neighborhood; paragraph/activity/question/figure content remains in its pre-existing sequence.

Page 12 technically ready for human review: YES for the repaired combining-mark candidate; notation and layout fidelity still require human review.
Playwright: opened `/dev/grounding`, selected physical page 12 and compared the local PDF image with the direct candidate pane around questions, activity instructions, figure material and notation. Candidate DOM shows 37 combining marks, zero detached sequences and both review flags. Audit/deleted-glyph material remains separately available and collapsed. No Approve action was clicked and no reviewer field was edited.

Pages 8–11 verified repairs unchanged: YES — loaded hashes equal the pre-task snapshot.
Page 13 unchanged: YES — loaded hash equals the pre-task snapshot.
Page 14 verified repair unchanged: YES — loaded hash equals the pre-task snapshot.
Lesson boundary unchanged: YES — المجاهر physical 8–14; عالم الخلية begins at physical 15.
Human state unchanged: full page-12 audited record and lesson approval compare equal to pre-task snapshots. Page 12 remains UNREVIEWED; reviewer state retained.
Read-only gate: activationReady=false; activeSourceCount=0.

Checks: lint PASS; typecheck PASS; 122/122 unit tests PASS; 15/15 focused grapheme/source-identity/normalization tests PASS; curriculum check PASS (4 spans); build PASS (existing Lucide warnings only). Page-12 regression verifies baseline 31, 37 preserved marks, 37 stable owner mappings, zero detached marks/identity failures, exact candidate base identities, character inventory, base order, numeric/operator/Latin sequence and both retained flags. Verified-page regressions also pass.

Human approvals saved: 0.
OpenAI calls: 0.
Textbook pages transmitted externally: 0.
Additional cost: $0.

GRADE 8 SCIENCE PAGE 12 DIACRITIC RECONSTRUCTION VERIFIED

## Physical page 13 Arabic grapheme repair

Outcome: blocked by the unchanged geometry rule; no new page-13 candidate was created. Physical page 13 / printed page 9 baseline was reproduced as exactly 36 before attempting reconstruction.

Detached sequences before: 36.
Detached sequences after: 36 (existing candidate retained).
Combining marks before: 46.
Combining marks after: 46 (unchanged).
Mark-only glyph records: 43.
Multi-mark records: 3.
Geometry-owned bases: two records pass before processing stops at the first unresolved mark; the rest of the page is not claimed verified.
Geometrically attached in a saved candidate: 0.
Stable identity transfers: 0 (geometry stage stops before identity tracing).
Ambiguous geometry encountered before stop: 0.
Unresolved geometry: at least 1, glyph 14455; processing stops at the first failure, so this is not a full-page unresolved count.
Identity-transfer failures: NOT RUN; no identity result is claimed.
Misattached detected: not certified; no guessed attachment was accepted.
Character inventory preserved: YES, original candidate unchanged.
Base-text order preserved: YES, unchanged.
Layout flag preserved: YES — NEEDS_LAYOUT_REVIEW remains open.

Exact issue: fatha U+064E glyph 14455, font 6481, x=447.255, y=107.993, zero advance width. Nearby same-font ي glyph 14456 is at x=444.765, y=101.590. Horizontal separation is 2.490 points, but vertical separation is 6.403 points, outside the established <6-point vertical bound. Thus the shared pipeline returns `Unresolved mark 14455` / diagnostic status UNRESOLVED_MARK_ATTACHMENT. The nearby base is recorded as a candidate for inspection, not accepted as an owner. No geometric threshold, region rule or ambiguity margin was loosened; no linguistic inference was substituted.

The existing stable-identity wrapper supports the scoped `--page 13` attempt with enforced baseline 36; it fails before writing a candidate. Reproducible read-only diagnostic: `python3 scripts/diagnose-page13-graphemes.py`. Private glyph evidence and failure metadata: `curriculum-data/catalog/lesson-spans/ps-edition-af90ad4f440bab1d9789/reconstructed/page13-grapheme-blocker.json`. It retains font/Unicode/x/y/advance information, nearest candidate geometry and the unchanged base hash. Original raw/font layers remain untouched. No new grapheme candidate is presented as valid.

Page 13 technically ready for human review: NO as a completed diacritic repair; failed-geometry evidence is available for human inspection.
Playwright: opened `/dev/grounding`, selected physical page 13 and inspected the actual local PDF render. DOM confirms the original candidate still has 36 detached sequences and 46 marks, with layout review open. The upper question block contains the unresolved geometry. No approval control was clicked and no reviewer identity was edited. Audit/deleted-glyph panel remains separate.

Pages 8–12 verified repairs unchanged: YES — loaded hashes equal the pre-task snapshot.
Page 14 verified repair unchanged: YES — loaded hash equals the pre-task snapshot.
Human state unchanged: full page-13 audited record and lesson approval compare equal to the pre-task snapshot. Page 13 remains UNREVIEWED.
Lesson boundary unchanged: المجاهر physical 8–14; عالم الخلية begins at physical 15.
Read-only gate: activationReady=false; activeSourceCount=0.

Checks: lint PASS; typecheck PASS; 123/123 unit tests PASS; 16/16 focused grapheme/source-identity/normalization tests PASS; curriculum check PASS (4 spans); build PASS (existing Lucide warnings only). New regression reproduces baseline 36, exact fatha/base geometry, fail-closed rejection outside the verified vertical bound, retained original candidate hash and layout flag. Previously verified page regressions pass.

Human approvals saved: 0.
OpenAI calls: 0.
Textbook pages transmitted externally: 0.
Additional cost: $0.

GRADE 8 SCIENCE PAGE 13 DIACRITIC RECONSTRUCTION BLOCKED:
Fatha glyph 14455 — nearest same-font base glyph 14456 is 6.403 points away vertically, outside the verified <6-point bound. No ownership was guessed or candidate saved.

## Page 13 glyph 14455 geometry-bound diagnosis

Classification: **B — slightly outside the origin-distance bound, but visually and outline-bbox consistent**. The current origin metric rejects a valid fatha. The base's actual Unicode is U+064A (ي), not ض; diagnosis follows native glyph data, not the earlier prose description.

| Measurement | Mark 14455 | Base 14456 |
| --- | --- | --- |
| Font object | 6481, Scheherazade | 6481, Scheherazade |
| Unicode | U+064E fatha | U+064A ي |
| Origin / baseline x,y (pt) | 447.254517, 107.993164 | 444.765503, 101.590149 |
| Advance width (pt) | 0 | 8.721 |
| Font size | 19 pt | 19 pt |
| Native font glyph index | 907 | 509 |
| Exact ink bbox x0,y0,x1,y1 | 446.799927, 96.637695, 449.796509, 98.734375 | 445.563354, 100.421204, 454.293335, 109.253235 |
| Ink width / height (pt) | 2.996582 / 2.096680 | 8.729980 / 8.832031 |
| Text object / visual region | 17, upper question block | 17, same question block |

Current vertical metric: 6.403015 pt, absolute difference between glyph origins; the fatha's origin is not its visible ink position.
Current horizontal metric: 2.489014 pt origin separation.
Bounding-box vertical gap: 1.686829 pt, mark above base ink.
Horizontal overlap: 100% of the mark's ink width (34.33% of the base width).
Mark center: (448.298218, 97.686035), horizontally inside base bounds and 2.735168 pt above the base's top edge.
Distance from mark center to nearest point of base ink box: 2.735168 pt.
Baseline-relative distance: mark origin 6.403015 pt below base origin, while the visible mark lies above the base; this explains why raw origin distance is a weak discriminator for this font accent placement.
Same-font: YES.
Same visual region: YES (native text object 17).
Visual ownership: CONFIRMED from a 6x local PDF crop; no word-based inference.

Alternative candidate count: four other local Arabic bases plus one neighboring-line base measured. Base 14456 is uniquely compatible. Local م 14458 has 0% horizontal overlap and mark-center distance 4.438756 pt; ا 14453, ل 14452 and س 14460 also have 0% overlap, with center distances 9.005493, 11.796783 and 11.527477 pt. Neighboring-line ن 14553 has only 7.91% overlap, a 28.187012-point gap and a different region. None qualifies for the fallback. Full safe geometry is retained in `font-recovery/page13-fatha-geometry.json`.

Verified fatha distance distribution (19 exact-fatha records across pages 8,9,10,11,12,14):
- Origin vertical min/median/p95/max: 0.645996 / 3.096985 / 4.446014 / 4.446014 pt.
- Origin horizontal min/median/p95/max: 0 / 1.177994 / 5.015991 / 5.015991 pt.
- Exact ink vertical gap min/median/p95/max: 0 / 1.766113 / 3.619659 / 3.619659 pt.
- Mark-width horizontal overlap min/median/p95/max: 0.931889 / 1 / 1 / 1.
Verified same-font fatha distribution: identical — all 19 exact-fatha records use font object 6481. Multi-mark glyph records are excluded from this exact-mark calibration; their existing ownership is unchanged. No verified origin-distance example exceeds 6; the evidence for the fallback is outline consistency, not a larger origin cutoff.

Root cause: **valid mark rejected by simplistic origin metric**.
Geometry algorithm changed: YES.
Old rule: same font, vertical origin separation <6 pt, horizontal origin separation <=6 pt, nearest base with 0.1-point ambiguity margin.
New rule: retain the old rule first, preserving every previous decision. Only when it yields no acceptable base, an exact fatha in the calibrated font may use exact native ink outlines: same font, same native text object, Arabic-letter base, mark above base, overlap >=0.93188854 of mark width, and ink gap between 0 and 3.61965942 pt. Exactly one compatible base is required; multiple matches fail closed. No glyph-ID special case and no `<6`→`<7` change. Bounds are calibrated from verified same-font ink measurements (rounding only at the last displayed decimal), not chosen to force this case through.

Evidence generation: `scripts/diagnose-fatha-geometry.py`, using local PyMuPDF glyph outlines rather than typographic font-wide boxes. It renders only a local PDF crop, extracts native outlines by font glyph index, and records geometry. The optional diagnostic dependency was installed only in `tmp/pdf-geometry-env`; no runtime/package dependency was changed. Native ink-box evidence is checksum-pinned in `font-recovery/page13-ink-boxes.json`. Crop: `font-recovery/evidence/page13-14455-crop.png`.

Page 13 retry: only 14455→14456 requires the fallback; no unrelated geometry class failed. All other page-13 marks use the unchanged origin rule. Stable source-index tracing then resolves all 43 owned bases covering 46 marks. New candidate: `reconstructed/page13-graphemes.json`; raw/font layers and prior blocked diagnostics remain untouched.

Pages 8–12 regression: PASS — every previously stored mark/base ownership was recomputed and compared equal; every loaded candidate hash unchanged.
Page 14 regression: PASS — all prior owners and loaded hash unchanged.
Synthetic edges: valid ink attachment beyond 6-point origin bound accepted; poor-overlap base rejected; equal compatible bases rejected; different-font and different-region false candidates rejected.

Detached sequences before: 36.
Detached sequences after: 0.
Combining marks before: 46.
Combining marks after: 46.
Ambiguous: 0.
Unresolved: 0.
Identity-transfer failures: 0.
Character inventory preserved: YES.
Base-text order preserved: YES.
Layout flag preserved: YES, NEEDS_LAYOUT_REVIEW.
Human audited state, reviewer state and lesson approval compare equal to the pre-repair snapshot. Lesson boundaries remain 8–14 and next lesson begins at 15. Read-only activationReady=false; activeSourceCount=0.
Playwright reopened the local review pane; page 13 displays 46 marks, zero detached sequences and the retained layout flag. No approval control was clicked.

Checks: lint PASS; typecheck PASS; 124/124 unit tests PASS; 17/17 focused geometry/grapheme/source-identity/normalization tests PASS; curriculum check PASS (4 spans); build PASS (existing Lucide warnings only).
Human approvals saved: 0.
OpenAI calls: 0.
Textbook content transmitted externally: 0.
Additional cost: $0.

GRADE 8 SCIENCE PAGE 13 DIACRITIC RECONSTRUCTION VERIFIED

## Final human review — Grade 8 Science lesson المجاهر

Outcome: BLOCKED; no human review was impersonated or saved. An automated assistant cannot supply the actual human review decisions required by this task. The existing UI was opened for a fidelity precheck, and a concrete page-8 mismatch stops the approval sequence under the task's mismatch rule.

Page 8 decision: persisted UNREVIEWED; report-only disposition NEEDS_CORRECTION (not a saved human decision).
Page 9 decision: UNREVIEWED; no new decision saved.
Page 10 decision: UNREVIEWED; no new decision saved.
Page 11 decision: UNREVIEWED; no new decision saved.
Page 12 decision: UNREVIEWED; no new decision saved.
Page 13 decision: UNREVIEWED; no new decision saved.
Page 14 decision: REVIEW_REQUIRED_AGAIN. A historical APPROVE entry exists on disk but is not valid for the current candidate; it was preserved, not newly saved or treated as current approval.

Notation review page 9: PENDING human inspection.
Notation review page 10: PENDING human inspection, including magnification relationship.
Notation review page 12: PENDING human inspection.
Layout review page 8: FAILED automated fidelity precheck; remains open for human review/correction.
Layout review page 11: PENDING human inspection.
Layout review page 12: PENDING human inspection.
Layout review page 13: PENDING human inspection; technical ink-bounds evidence does not replace human approval.
Layout review page 14: RE-REVIEW REQUIRED for current candidate; historical layout verification does not establish a current sign-off.

Exact page-8 issue: the reconstructed main candidate retains fragmented/reordered base text. At the end of the introduction, the PDF's continuous final sentence is split mid-word in the candidate, and the questions clause precedes earlier sentence text. The short fragments `نص الرسالة` and `ثم أجب` are broken across different candidate lines with portions of their words separated. The lesson/activity heading is also split across lines. This is visible in the direct candidate pane, not the raw-text or deleted-glyph diff. Technical mark ownership and zero replacement/detached-mark counts did not repair this pre-existing base-text layout. The task stops here rather than presenting later pages as newly fidelity-reviewed.

Playwright opened `/dev/grounding`, selected lesson-01-01 / المجاهر and physical page 8 / printed page 4, and inspected the actual local PDF image beside the final candidate. The remaining pages' states were read from the existing repository; they were not falsely labelled as a completed human review. No correction, rejection, approval or flag-clearing control was clicked.

Lesson start confirmed: existing working mapping is physical 8; no new human confirmation saved.
Lesson end confirmed: existing working mapping is physical 14; no new human confirmation saved.
Next lesson starts page 15: existing mapping preserved; no new human confirmation saved.
Lesson boundary approved: NO.
Reviewer identity recorded: existing UI identity retained; no identity entered or impersonated by this task.
Lesson human approval saved: NO.
Human page approvals saved by this task: 0.

activationReady: false.
activeSourceCount: 0.
The repository's activationReady is a whole-book gate requiring 13 reviewed lesson sources; approving this one lesson alone must not be assumed to make that whole-book gate true. Its semantics were not changed.

No code, candidate, boundary or review-state changes were made in this pass. Only this report section was added. Required next work is a scoped page-8 base-text layout correction, followed by genuine human comparison and decisions in the existing UI. No approval request can substitute for actually reviewing the pages.

OpenAI calls: 0.
Textbook pages transmitted externally: 0.
Additional provider cost: $0.

GRADE 8 SCIENCE HUMAN REVIEW BLOCKED:
8 — final introductory sentence remains split/reordered in the reconstructed base text; page must be corrected and reviewed by an actual human before approval.

## Physical page 8 introductory layout repair

Scope: the introductory body block on physical page 8 / printed page 4 only. Heading/activity title, image, later quotation, questions and folio are outside this repair and were not rewritten.

Root cause: the PDF layout extractor emits parts of the same Arabic visual line in different source fragments. The first printed line was split after its first word; the second line's initial word was split and its prefix emitted late; the last line's sentence fragments were emitted out of RTL order, splitting two words. Whitespace was also inserted inside visually contiguous words. This is layout/source-order damage, separate from the already repaired mark ownership.

Intro visual lines: 4.
Block glyph-origin/advance envelope (PDF points): x=56.672–524.403, baseline/origin y=194.665–257.460. Baseline grouping is confined to the introduction; heading above and image below are excluded.
Fragments before: 6 nonempty extracted candidate lines for this 4-line paragraph.
Fragments after: 4 geometry-ordered visual lines.
Split words before: at least 3 explicit mid-word ordering fractures confirmed in the original candidate (including the small fragments `نـصّ` and `أجـبْ`); 21 visual token groups were affected by whitespace or fragment displacement under the diagnostic definition below.
Split words after: 0 detected in the repaired introduction against the rendered PDF.
Out-of-order groups before: 2 visual lines with out-of-order fragment groups.
Out-of-order groups after: 0 detected in this introduction.
Detached sequences before: 0.
Detached sequences after: 0.
Combining marks before: 69 across page 8.
Combining marks after: 69, unchanged.
Character inventory preserved: YES — exact non-whitespace multiset and source-index bijection.
Stable source identities preserved: YES — every original grapheme cluster retains the identical sequence of source indices after movement, regression-tested across the whole page.

Implementation: `scripts/repair-page8-intro.py` reads the authoritative page-8 grapheme candidate and its existing sourceIndices. Native Poppler identity markers trace all 323 non-mark glyphs in the introduction back to exact candidate positions. Each trace must round-trip to immutable raw and normalized extraction, then through the existing font-removal offsets and grapheme source-index map. Coincident elongation glyph overprints are traced together. No context search or paragraph transcription is used. Marker bidi class is preserved for Arabic, numeric and punctuation runs; native trace round trips must prove identity before the candidate is written.

The layout stage takes the existing base+mark cluster at each proven position, groups glyphs into four visual baselines, orders RTL glyphs geometrically, and preserves the internal order of numeric runs such as `(250)`. Inter-word whitespace comes from actual native space-glyph positions; false extraction whitespace inside a word is not retained. Existing marks are moved atomically, never regenerated or reassigned. The introduction's source span is replaced; prefix and suffix are copied unchanged. Its 21 affected visual token groups are those whose mapped original source substring differed because of whitespace or fragment movement, including punctuation-bearing tokens; this is not presented as 21 linguistic word errors.

Private artifacts: `reconstructed/page8-intro-identities.json` (native glyph positions and exact parent-candidate identities); `reconstructed/page8-intro-layout.json` (scope, source-index permutation, new candidate and parent hash). Both are inside the pinned edition directory. Original raw/font/grapheme layers remain untouched. The server loader validates the parent hash, unchanged external prefix/suffix, source-index uniqueness and character bijection before displaying the new layer.

Non-intro page content unchanged: YES, byte-for-byte prefix/suffix equality verified. Concatenated non-intro SHA-256: `1c3506bf5d2a70def59f2d1a49953a8093675497ade08e3caef4e3e5ea651ef7`.
Pages 9–14 unchanged: YES — their candidate files were not written, and loaded hashes match their previously persisted candidates.
Lesson boundary unchanged: YES — المجاهر physical 8–14; عالم الخلية begins at physical 15.
Page-8 diacritic ownership unchanged: YES — full cluster source-index membership comparison passes.
Layout-review flag retained: YES — NEEDS_LAYOUT_REVIEW remains open. Page 8 remains UNREVIEWED; no reviewer identity or human decision was entered.

Visual comparison: reopened `/dev/grounding` at physical page 8 and inspected the direct new candidate. A local PDF crop confirms the introduction's four printed lines, word order, punctuation and numeric placement. The final introductory sentence now follows the PDF continuously. Audit/deleted-glyph information remains separate. The heading and later quotation still retain their pre-existing layout because they were explicitly excluded; this scoped result is not a claim of whole-page fidelity or human approval.

Page 8 technically ready for renewed human review: YES for the repaired introductory block. Full-page human review and existing layout checks are still required.
Read-only gate: activationReady=false; activeSourceCount=0.
Checks: lint PASS; typecheck PASS; 125/125 unit tests PASS; 18/18 focused RTL/layout/grapheme/source-identity tests PASS; curriculum check PASS (4 spans); build PASS (existing Lucide warnings only). New regression covers four-line ordering, the small split-word fragments, `(250)`, unchanged non-intro bytes, character inventory, identical source-owned grapheme clusters and retained review flag.

Human approvals saved: 0.
OpenAI calls: 0.
Textbook content transmitted externally: 0.
Additional cost: $0.

GRADE 8 SCIENCE PAGE 8 INTRO LAYOUT RECONSTRUCTION VERIFIED

## Final human review — physical page 8

Outcome: BLOCKED by a remaining visible mismatch. This is an automated visual fidelity precheck, not a fabricated human attestation. No human decision or reviewer identity was entered by the assistant.

Introduction fidelity: visually consistent with the PDF's four printed introduction lines in the final candidate that combines page-8 grapheme repair and introductory layout repair. This is not recorded as a human approval.
Remaining page fidelity: NOT CONFIRMED. The quotation box beneath the image retains substantial fragment-order and word-splitting errors. In the candidate, `مُوحلة` is split with its ending emitted before the opening quotation; `فشاهدت` and `خضراء` also have displaced word fragments. The printed PDF shows continuous words in ordinary line order. This is the preserved non-introductory text, not an audit/deleted-glyph display.
Diacritics visually confirmed: NO new whole-page human confirmation. Technical mark ownership remains preserved, but zero detached marks does not establish faithful word/layout rendering.
Layout visually confirmed: NO — quotation-block mismatch remains.

Page 8 human decision: UNREVIEWED, unchanged. Report-only recommendation: needs correction in the quotation block. No human rejection/correction state was impersonated or saved.
Reviewer identity recorded: existing UI identity retained; no new identity entered, no actual human attestation captured by this task.
Layout flag resolved by human review: NO — NEEDS_LAYOUT_REVIEW remains open; layoutVerified=false.
Lesson approval saved: NO; lesson remains UNREVIEWED.

The existing `/dev/grounding` page was opened on physical page 8 / printed page 4. The main comparison text was the final reconstructed candidate. It was inspected against the actual local PDF, including a local crop of the full quotation box. No approval or flag-resolution control was clicked. No reconstruction code, source candidate or boundary was modified. Pages 9–14 were not reviewed in this task.

activationReady: false.
activeSourceCount: 0.
Human approvals saved by this task: 0.
OpenAI calls: 0.
Textbook pages transmitted externally: 0.
Additional provider cost: $0.

GRADE 8 SCIENCE PAGE 8 HUMAN REVIEW BLOCKED:
Quotation box beneath the image — reordered line fragments split words including مُوحلة, فشاهدت and خضراء. Page remains unapproved pending correction and genuine human review.

## Physical page 8 quotation layout repair

Scope: physical page 8 / printed page 4, quotation beneath the image only. Native glyph-origin bounds are approximately x=67.901–515.859, y=465.415–608.922 PDF points. The scope is the half-open parent-candidate code-point interval [716, 1699). The image, introduction, heading, following questions and folio are excluded.

Root cause: extraction emitted same-baseline RTL fragments out of logical order and inserted false whitespace/line breaks inside printed words. Twelve native PDF spans became ten nonempty extracted lines rather than the eight printed lines. This included the fragments corresponding to مُوحلة, فشاهدت and خضراء. Three existing alifs are supplied by explicit PDF ActualText while their underlying glyph Unicode is U+FFFD; identity tracing now follows their ActualText group, without inventing characters or changing the font repair.

Repair: `scripts/repair-page8-intro.py --block quotation` groups existing source-owned clusters by native baseline, orders Arabic glyphs right-to-left, keeps numeric runs left-to-right, and places whitespace only at native space geometry. It moves each base together with its already verified marks. No manual quotation transcription or word-specific production replacement is used. The native tracer can identity-mark an existing ActualText group (`T`) as well as a glyph (`I`); all markers must round-trip the authoritative raw and normalized extraction exactly.

Evidence files, relative to `curriculum-data/catalog/lesson-spans/ps-edition-af90ad4f440bab1d9789/reconstructed/`:

- `page8-quotation-identities.json`: 603 non-mark glyph identities and their parent-candidate positions; native glyph IDs span 8503–9367, with gaps because marks/spaces are not base-letter units.
- `page8-quotation-layout.json`: final candidate, full original-source index map, parent hash, bounds and scope. Every non-whitespace character retains exactly one original font-candidate index.
- The original `page8-intro-layout.json` is unchanged and remains the required parent, SHA-256 `5f99f5ea457fd73ff646c2293b70fbcbe32cf3857f338faf519ddb09ce296183`.
- Final page candidate SHA-256: `6a5a958003fe6edfa1f0abe7f00709039adbfbdab9ea7e7763cdd5120d0ad0c7`.

Quotation visual lines: 8, matching the PDF, including the attribution on the last baseline.
Fragments before: 12 native PDF spans; 10 nonempty parent extraction lines.
Fragments after: 8 logical visual-line groups.
Split words before: 34 geometry-defined Arabic letter/mark runs had intervening whitespace in the parent candidate. This is a mechanical source-position measure, not a dictionary-based word count; the three diagnostic anchors are among them.
Split words after: 0 geometrically unsupported internal breaks in the reconstructed quotation.
Out-of-order groups before: 7 of the 8 visual-line groups had a different source-cluster sequence from native geometry order.
Out-of-order groups after: 0 against that geometry order, with numeric runs kept atomic.
Detached sequences before: 0.
Detached sequences after: 0.
Combining marks before: 69.
Combining marks after: 69.
Character inventory preserved: YES — full non-whitespace multiset and unique original-source bijection checked; punctuation included.
Stable source identities preserved: YES — whole-page base/mark cluster source-ID lists remain identical after position-independent comparison.
Introduction unchanged: YES — exact prefix content and parent hash regression assertion.
Other page-8 content unchanged: YES — exact prefix/suffix equality outside the quotation interval.
Pages 9–14 unchanged: YES — all six loaded candidate hashes match the pre-task snapshot.

Visual inspection: Playwright opened `/dev/grounding` on lesson-01-01, physical page 8. The default final candidate was compared with the rendered local PDF quotation. All eight logical lines, intact diagnostic words, punctuation, attached diacritics and the 1674 attribution follow the PDF. The text view reflows within its pane; it does not reproduce the PDF's colored quotation box or attribution styling. Local evidence: `tmp/graphemes/page8-quotation-browser.png` and `tmp/graphemes/page8-final-review-quote.png`. This is a technical comparison, not a human approval.

Page 8 technically ready for renewed human review: YES.
Page 8 human decision: UNREVIEWED, unchanged.
NEEDS_LAYOUT_REVIEW: still open.
Lesson approval: unchanged; not saved.
Human approvals saved: 0.
activationReady: false.
activeSourceCount: 0.

Checks: lint PASS; typecheck PASS; all 126 unit tests PASS; focused font/layout/grapheme/source-identity tests 16/16 PASS; curriculum:check PASS (4 source spans); production build PASS. Regression coverage includes quotation RTL order, intact diagnostic word fragments, all base/mark ownership lists, punctuation inventory, source bijection, the frozen introduction parent, and unchanged external blocks.

OpenAI calls: 0.
Textbook content transmitted externally: 0.
Additional provider cost: $0.

GRADE 8 SCIENCE PAGE 8 QUOTATION LAYOUT RECONSTRUCTION VERIFIED

## Final human decision — physical page 8

Latest candidate loaded: YES. Playwright opened `/dev/grounding`, lesson-01-01 / المجاهر, physical page 8 / printed page 4. SHA-256 of the actual review-pane text is `6a5a958003fe6edfa1f0abe7f00709039adbfbdab9ea7e7763cdd5120d0ad0c7`, exactly matching the latest quotation-layout candidate. It includes the verified grapheme layer, four-line introduction and eight-line quotation; it is not the old candidate.

Introduction human fidelity: NOT ATTESTED BY A HUMAN. Technical visual comparison found the four repaired logical lines in PDF sequence, with no newly observed introduction defect.
Quotation human fidelity: NOT ATTESTED BY A HUMAN. Technical visual comparison found the eight repaired logical lines and intact مُوحلة / فشاهدت / خضراء in the PDF sequence; date 1674 is retained.
Remaining page content fidelity: FAIL in the technical comparison. The unrepaired content has these visible blockers:

- Question 1 beneath the quotation: the candidate begins its logical line with `مختصّاً` and puts `لم يكن (ليفينهوك) عالِماً` after the question's concluding phrase. The rendered PDF begins with `لم يكن (ليفينهوك) عالماً مختصاً` and then continues to the rest of the question. This is a displaced RTL fragment, not merely different wrapping.
- Question 2 beneath the quotation: the candidate has `الح يّة` and `ع يّنة`, inserting spaces inside the printed words الحيّة and عيّنة.
- Activity heading above the introduction: the candidate also has `الح يّة`; its activity-number parentheses are split/misordered in the logical string (`نشاط ( )1اكتشاف`) compared with the PDF's activity label.
- The lesson-number heading's logical string remains `()1`, rather than a correctly enclosed lesson number. It was not changed by either scoped block repair.

Diacritics visually confirmed: NO whole-page human attestation. Technical samples across the introduction and quotation include kasra/sukun in الحِرْفيّ, damma/kasra in مُوحلة, fatha in أصغرَ, tanween in ماءٍ / صافيةٌ and shadda in مخضّرةٌ. Their visible attachment was compared with the PDF, but preserved marks and technical sampling do not resolve the false spaces and question-order defects elsewhere.
Layout visually confirmed: NO — whole-page fidelity fails on the exact blocks above.

Page 8 human decision: UNREVIEWED, unchanged. No APPROVED or NEEDS_CORRECTION human decision was saved by the assistant. Technical recommendation only: correct the remaining heading/question layout before seeking genuine human sign-off.
Layout review resolved: NO; NEEDS_LAYOUT_REVIEW remains open.
Reviewer identity recorded: no new identity or human attestation recorded. The pre-existing reviewer field was not edited or used as the assistant's identity.
Lesson approval saved: NO. Lesson remains UNREVIEWED; textApproved=false and boundaryApproved=false.
activationReady: false.
activeSourceCount: 0.

Evidence: `tmp/graphemes/page8-final-human-check-candidate.png` captures the latest review-pane candidate; `tmp/graphemes/page8-human-check-pdf.png` is the full rendered PDF page and `tmp/graphemes/page8-human-check-questions.png` is its questions crop. This task changed no reconstruction code, candidate, review record, lesson boundary or approval. Pages 9–14 were neither reviewed nor approved. The gate inspection was read-only. No test suite or provider command was invoked.

OpenAI calls: 0.
Textbook pages transmitted externally: 0.
Additional provider cost: $0.

GRADE 8 SCIENCE PAGE 8 HUMAN REVIEW BLOCKED:
Question 1 beneath the quotation has displaced RTL fragments; Question 2 and the activity heading contain false spaces inside الحيّة / عيّنة. Heading-number parentheses also remain misordered. Page remains unapproved pending correction and genuine human review.

## Physical page 8 final question/heading layout repair

Scope: only the remaining question and heading defects on physical page 8 / printed page 4. The two verified prose blocks were not regenerated. Four separately scoped layers follow the immutable quotation candidate: question1 → question2 → activity → number. Each sidecar validates its parent hash and carries a complete original font-candidate source-index bijection. The reader accepts each layer only if its prefix/suffix outside the declared target are unchanged.

### Target geometry and identities

Coordinates are PDF points. Selection uses native baseline windows; the rendered text bounding boxes below include ascenders/marks. Each target has one visual line and one broad PDF text span; those broad spans alone do not establish logical extraction order.

| Target | Rendered text region, approximately x0/y0/x1/y1 | Native baseline | Glyph IDs (range; not all IDs are bases) | Non-mark identities traced | Parent candidate interval [start,end) | Original font-candidate source-index range |
|---|---|---|---|---:|---|---|
| Question 1 | 91.708 / 640.139 / 514.877 / 665.751 | 656.422 | 9369–9449 | 63 | [1462,1556) | 1928–2012; 68 non-whitespace characters |
| Question 2 | 145.054 / 664.186 / 514.984 / 689.798 | 680.469 | 9452–9522 | 59 | [1544,1634) | 2032–2103; 61 non-whitespace characters |
| Activity heading | 296.794 / 149.559 / 524.376 / 177.793 | 166.906 | 7998–8036 | 33 | [207,311) | 271–310; 34 non-whitespace characters |
| Lesson-number heading | 470.053 / 80.543 / 487.552 / 108.777 | 97.890 | 7977–7979 | 3 | [7,111) | 108–110; 3 non-whitespace characters |

Candidate intervals refer to each layer's own parent; earlier whitespace changes shift subsequent positions. Exact glyph/source mappings, including gaps in the ranges, are saved in `reconstructed/page8-{question1,question2,activity,number}-identities.json` and their corresponding `-layout.json` sidecars under this edition's lesson-spans directory. No source characters are assigned by guessed word identity.

Question 1 root cause: a single printed baseline was serialized as two displaced RTL chunks, with the later part of the sentence preceding its beginning. The question number/hyphen was also glued to the beginning chunk in the extraction. Native glyph positions establish the right-to-left sequence; source-owned base/mark clusters are reordered as units. The numeral's explicit ActualText is Arabic `١`, although its underlying glyph Unicode is `1`. The tracer now honors that ActualText identity with a same-bidi marker; it preserves `١`, rather than substituting a Western numeral.
Question 1 ordering repaired: YES. It now begins with the original numbered opening and continues through the original question mark in printed order. No neighboring line or quotation text was included.

False-space root cause: mark-only glyph segmentation caused Poppler's layout extraction to insert spaces inside connected Arabic letter runs. The earlier mark-ownership layer correctly reattached the shadda but retained those existing spaces. Native letter origins/advances show adjoining glyphs of the same font and baseline, with no printed space glyph at the false boundaries. This is not a global Arabic whitespace cleanup or a word-specific substitution.
False spaces repaired: YES — one in the activity heading and two in Question 2. الحيّة is intact in both locations and عيّنة is intact in Question 2. Genuine native spaces remain boundaries. Existing base/mark clusters are never split or reassigned.

Heading-number bidi root cause: raw neutral parentheses and numeric glyphs were serialized independently of their geometric position, yielding `()1` and the malformed activity-number sequence. The PDF has adjacent bracket/digit/bracket groups. `scripts/pdf_layout_order.py` treats only geometrically contiguous, same-font parenthesized digit groups as controlled tokens, retains the original bracket identities, and orders numeric runs internally left-to-right. Arabic text around those tokens remains right-to-left. Nonnumeric parentheses are not converted into numeric tokens; no directional control characters are invented.
Heading-number ordering repaired: YES — lesson number `(1)` and activity number `(1)`. The lesson-number line remains between the lesson label and title; the activity number remains between نشاط and its description. The plain text pane does not reproduce the PDF's decorative heading circles.

### Verification metrics

Question 1 fragments before: 2 displaced extraction chunks on 1 printed baseline.
Question 1 fragments after: 1 logical line.
Question 1 out-of-order groups before: 1 affected visual-line group.
Question 1 out-of-order groups after: 0 against native glyph geometry.
False word-internal spaces before: 3 across activity/Question 2.
False word-internal spaces after: 0 in the target regions against printed-space geometry.
Numeric/parenthesis heading defects before: 2.
Numeric/parenthesis heading defects after: 0.
Detached sequences: 0 → 0.
Combining marks: 69 → 69.
Character inventory preserved: YES — full non-whitespace multiset per layer matches its parent, including all digits and punctuation.
Stable source identities preserved: YES — all source indices remain unique; every non-whitespace original character appears once, and every base+mark source-ID cluster is unchanged.
Introduction unchanged: YES — protected file byte hash and candidate content/order match the pre-task snapshot; four logical lines retained.
Quotation unchanged: YES — protected file byte hash and candidate content/order match the pre-task snapshot; eight logical lines retained.
Other page-8 content unchanged: YES — exact prefix/suffix equality outside each of the four target intervals.
Pages 9–14 unchanged: YES — six loaded candidate hashes match the pre-task snapshot; no reconstruction or review files for those pages were written.

Playwright reloaded `/dev/grounding` on page 8. The actual review-pane text hash is `34a55b401f838f26fd2e639ee658ed043c08869a968355e197367d29f0c2e588`, matching the final number-layer candidate. It visibly shows the corrected question sequence, intact words and bracketed heading numbers. Evidence: `tmp/graphemes/page8-final-layout-browser.png`, compared with `tmp/graphemes/page8-human-check-pdf.png` and `tmp/graphemes/page8-human-check-questions.png`. This is technical verification, not human sign-off.

Page 8 technically ready for renewed human review: YES.
Page 8: UNREVIEWED, unchanged.
NEEDS_LAYOUT_REVIEW: still open.
Lesson approval: unchanged and unset (textApproved=false; boundaryApproved=false).
activationReady: false.
activeSourceCount: 0.
Human approvals saved: 0.

Checks: lint PASS; typecheck PASS; all 129 tests PASS; focused font/layout/grapheme/bidi/source-identity tests 19/19 PASS; curriculum:check PASS (4 source spans); production build PASS. Tests cover question order, mark-preserving span joining, real versus false spaces, numeric versus nonnumeric parenthesis handling, heading/token sequence, whole-page source bijection, protected prose blocks and unchanged human gates.

OpenAI calls: 0.
Textbook content transmitted externally: 0.
Additional provider cost: $0.

GRADE 8 SCIENCE PAGE 8 FINAL LAYOUT RECONSTRUCTION VERIFIED

## Final human approval — physical page 8

Latest candidate confirmed: YES. The live `/dev/grounding` review pane for lesson-01-01 / المجاهر, physical page 8 / printed page 4 has SHA-256 `34a55b401f838f26fd2e639ee658ed043c08869a968355e197367d29f0c2e588`, matching the final candidate. The PDF preview URL also selects physical page 8.
Complete-page fidelity: technical top-to-bottom comparison completed; no additional textual fidelity defect identified in this pass. Genuine human confirmation is PENDING and is not implied by this technical comparison.
Introduction: four source-aligned logical lines; repaired word/fragment sequence retained. Human attestation pending.
Quotation: eight source-aligned logical lines; مُوحلة, فشاهدت and خضراء remain intact and in sequence. Human attestation pending.
Question 1: corrected numbered opening, full sentence sequence and concluding question mark retained. Human attestation pending.
Question 2 / activity heading: الحيّة and عيّنة are intact; no recurrence of the previously identified internal spaces. Human attestation pending.
Heading-number sequences: both logical `(1)` tokens retained; question numerals and date remain in sequence. The plain-text pane is not a replica of decorative PDF placement. Human attestation pending.
Remaining page content: heading/title, two questions, number/date and punctuation compared with the full rendered PDF. The original images remain in the PDF preview; no invented image prose is required or added.
Diacritics visually confirmed: technical samples across the page were compared (including الحِرْفيّ, مُوحلة, أصغرَ, ماءٍ, صافيةٌ, مخضّرةٌ and مختصّاً). No new attachment defect observed. This is NOT a human diacritic attestation; the requested human confirmation remains pending.

Page 8 human decision: UNREVIEWED; approval not saved because no actual human review confirmation has been received.
Layout flag resolved: NO; NEEDS_LAYOUT_REVIEW remains open.
Reviewer identity recorded: NO new identity or attestation recorded. The pre-existing UI name was not reused as the assistant's identity.
Lesson approval saved: NO.
activationReady: false.
activeSourceCount: 0.

The assistant cannot perform or impersonate a genuine human review. The owner must personally compare the final candidate with the PDF and supply their actual review decision and identity, or use the existing UI directly. No visible mismatch is being invented to explain this pending human gate. No approval/flag controls were used; no reconstruction code or candidates changed. Pages 9–14 were not reviewed.

OpenAI calls: 0.
Textbook pages transmitted externally: 0.
Additional provider cost: $0.

Status: AWAITING GENUINE HUMAN REVIEW CONFIRMATION — no approval claimed.

## Page 8 extraction A/B experiment — Poppler vs PyMuPDF

Result: the existing repaired production candidate remains the cleanest output on this page. PyMuPDF offers a substantially simpler native line/mark representation than the earlier uncorrected Poppler extraction, but removing tashkeel adds no measured structural improvement over vocalized PyMuPDF here. Neither experimental candidate is ready to replace the production text.

PyMuPDF version: 1.28.2, already available in `tmp/pdf-geometry-env`. No installation or external request was needed. The local diagnostic dependency is pinned in `scripts/requirements-extraction-experiment.txt`; application/runtime dependencies are unchanged.
Pinned PDF: edition `ps-edition-af90ad4f440bab1d9789`; physical page 8 / printed page 4. SHA-256 `4c343a5e21d34a558e94ca775904c9a49b309664f932042874492d13bc3ce567` was checked against both the expected value and existing source metadata before extraction.

### Candidates and method

Candidate A summary: loaded unchanged from the real `readReconstruction()` path. Hash `34a55b401f838f26fd2e639ee658ed043c08869a968355e197367d29f0c2e588`. Its original font-layer source indices are retained. A has no detected defects in the six assessed regions after the existing repairs.

Candidate B summary: PyMuPDF `rawdict` native line membership, span characters and origins are used. Combining marks are already adjacent to their bases in this logical representation, including the problematic source words. The experiment keeps each existing base+mark cluster together, sorts base clusters by native x position within each native line, keeps numeric runs left-to-right and inserts boundaries from available space-character geometry. It does not use production font substitutions, mark ownership repairs, hand-transcribed text, per-block reconstruction rules or anchor-word replacements. It retains 69 marks, but also 21 U+FFFD placeholders, 3 unexpected U+04D9 (Cyrillic) characters and 1 false internal space in the introduction's English-society adjective. The errors remain visible; they are not silently removed to improve B's score.

Candidate C summary: independently rebuilds from the same PyMuPDF character geometry with vocalization excluded BEFORE clustering/sorting. All 69 page-8 vocalization characters are absent in this semantic representation. The original B/source characters and their IDs are still stored separately. C retains exactly the same unresolved encoding artifacts and false internal space as B. Merely removing tashkeel does not repair bad character mapping or the existing space evidence.

All requested modes were saved: `get_text("text")`, `words`, `dict`, `rawdict`, and supported `get_texttrace()` (72 trace spans). Raw image bytes from dict/rawdict are preserved as checksum-addressed local blobs rather than dropped during JSON serialization. `get_texttrace()` is useful corroborating evidence but is not a clean drop-in semantic stream: underlying draw characters include overlapping tatweel/alif occurrences and Western digit codes where ActualText supplies Arabic question numerals. The experiment does not treat them as extra printed letters or replace validated ActualText with that stream.

The printed folio is excluded consistently with A: exactly one footer-only `4` line in the bottom 10% of the page. Its original record remains in `source-characters.json`; it is not counted as character loss.

Tashkeel removal: `scripts/extraction_experiment.py` removes only combining vocalization in U+064B–U+0652, U+0656–U+065E and U+0670. It performs no Unicode normalization. It preserves structural combining hamza/maddah (U+0653–U+0655), Arabic letters including أ إ آ ؤ ئ ة ى, non-Arabic combining marks, Quranic annotation signs outside that set, numbers, punctuation and Latin/scientific tokens. These boundaries are explicitly tested. This experiment's stripping policy is not a general religious-text policy.

### Known difficult regions and line counts

Counts are native logical lines, not browser wrapping at a particular width. Sequence MATCH checks printed reading order; fidelity PARTIAL acknowledges retained encoding/boundary defects. The PDF was visually compared with the local four-column diagnostic in Playwright.

| Region | Visible PDF lines | A lines / fidelity | B lines / fidelity | C lines / fidelity |
|---|---:|---|---|---|
| Introduction | 4 | 4 / MATCH | 4 / PARTIAL | 4 / PARTIAL |
| Quotation | 8 | 8 / MATCH | 8 / PARTIAL | 8 / PARTIAL |
| Question 1 | 1 | 1 / MATCH | 1 / MATCH | 1 / MATCH without tashkeel |
| Question 2 | 1 | 1 / MATCH | 1 / MATCH | 1 / MATCH without tashkeel |
| Activity heading | 1 | 1 / MATCH | 1 / MATCH | 1 / MATCH without tashkeel |
| Heading-number parentheses | 1 | 1 / MATCH | 1 / MATCH | 1 / MATCH |

Introduction: B/C have correct four-line sequence but 11 encoding artifacts and one false word-internal boundary. Quotation: correct eight-line sequence, but 13 encoding artifacts. The short anchors مُوحلة / فشاهدت / خضراء remain continuous in B, and their unvocalized counterparts remain continuous in C. Question 1 is ordered correctly without the production page-specific repair. Question 2/activity heading keep الحيّة / عيّنة intact in B and الحية / عينة intact in C. Both `(1)` headings and the `(250)` numeric run have the expected logical order.

### Structural defect counts and decision matrix

| Metric | A: current repaired Poppler | B: PyMuPDF vocalized | C: PyMuPDF semantic |
|---|---:|---:|---:|
| Split Arabic words | 0 | 1 | 1 |
| False internal spaces | 0 | 1 | 1 |
| Out-of-order RTL region groups | 0 | 0 | 0 |
| Incorrect native line groups | 0 | 0 | 0 |
| Misordered numeric/parenthesis tokens | 0 | 0 | 0 |
| Detached combining marks | 0 | 0 | N/A |
| Combining marks retained | 69 | 69 | 0, intentionally omitted |
| Replacement characters | 0 | 21 | 21 |
| Other unexpected encoding characters | 0 | 3 | 3 |
| Expected base letters lost | 0 | 0 | 0 |
| Expected base letters duplicated | 0 | 0 | 0 |
| Numbers lost | 0 | 0 | 0 |
| Punctuation lost | 0 | 0 | 0 |
| Retained source identities lost / duplicated | 0 / 0 | 0 / 0 | 0 / 0 after declared vocalization exclusion |

Split-word/false-space values describe the same single defect, not two independent errors. Layout-only sequence comparison omits the 24 extra encoding code points that are absent from A, solely to measure whether the remaining printed characters are ordered correctly. B/C themselves retain these errors, their scores report them separately, and they are NOT treated as validated text. All A base letters/numbers/punctuation are present in B/C, but that inventory result does not make the extra Cyrillic/placeholder characters acceptable.

A — manual repairs currently required: no new repair observed on this already repaired page; it depends on prior font repair, an identity-backed mark layer and six manually scoped layout blocks. This is not a comparison with untouched Poppler output.
B — manual repairs likely required: resolve/validate the font/ActualText encoding family producing 24 artifacts and the one internal space; then review the page. No page-specific introduction, quotation, question or mark-ownership patch was needed for the observed line order. The precise repair effort cannot be predicted from one page.
C — manual repairs likely required: the same encoding and space work as B. Removing 69 vowels does not remove those blockers.

### Geometry and auditability comparison

| Aspect | Observed PyMuPDF evidence on page 8 | Comparison with current approach |
|---|---|---|
| Character boxes | rawdict supplies Unicode, origin, bbox, font and size together | Easier local inspection; no counterfactual glyph trace needed just to inspect boxes |
| Word segmentation | Difficult example words remain joined; one false boundary remains in the introduction | Better initial segmentation than the prior broken extraction; not perfect |
| Line segmentation | Native groups already identify the four introduction/eight quotation lines | Avoids the page-specific grouping needed earlier |
| RTL ordering | Base geometry plus native mark adjacency resolves six assessed regions | Promising simplification, but uncorrected font data still prevents clean text |
| Space detection | Rawdict includes a false space around a bad mapped glyph | Not reliable enough to accept all rawdict spaces automatically |
| Mark/base handling | All 69 marks are attached by native logical adjacency; zero detached sequences | No incremental layout win from C on this page |
| Source identity | Stable per-extraction block/line/span/character IDs plus checksum/version and raw geometry | Auditable, but IDs are extraction-version-local, not substitutes for native PDF glyph IDs |
| Draw trace | Glyph IDs and positions are available, including overlapping draw occurrences | Useful audit evidence; duplicate draw operations/ActualText require care |

Does no-tashkeel reduce extraction/layout complexity: NO measured structural benefit here compared with B; broad cross-book benefit remains INCONCLUSIVE. B and C have identical layout-defect counts.
Does PyMuPDF improve geometry/ordering: YES for initial inspection/native line and mark handling on this page; NO evidence yet that its uncorrected final text beats the repaired production candidate. No claim of global library superiority is made.

Proposed two-layer architecture:

- Technically viable: YES — full vocalized source, raw geometry and source identities coexist with a derived semantic representation.
- Reduces layout complexity: INCONCLUSIVE in general; no incremental tashkeel-removal gain on page 8.
- Preserves auditability: YES when removed-mark IDs, source checksum, extractor version, character mapping and original source are retained.
- Suitable for Grade 8 Science grounding: NO for the current B/C outputs as-is because the unresolved encoding artifacts and internal space remain. The architecture is plausible after those defects are independently addressed and reviewed.

Recommended extraction architecture: retain production A and its existing gates. Keep this diagnostic as evidence for a future simpler native-line source adapter, with a separate optional semantic transformation derived from an immutable vocalized audit layer. Do not replace a source decoder/encoding check with tashkeel removal. No production adapter, cache identity, grounding text, subject policy or AI prompt was changed.

Subject sensitivity: Science, Technology, Social Studies and most Math prose are likely lower-risk candidates for a future no-tashkeel semantic evaluation, not blanket approvals. Arabic language, poetry, Quran/religious text, pronunciation-sensitive material and questions about tashkeel require separate subject-level evaluation. No such policy is implemented in this task.

### Artifacts and reproducibility

Script: `scripts/compare-page8-extractors.py`.
Run locally: `tmp/pdf-geometry-env/bin/python scripts/compare-page8-extractors.py`.
Dependency pin: `scripts/requirements-extraction-experiment.txt`. An alternative diagnostic interpreter can be supplied to tests with `EXTRACTION_EXPERIMENT_PYTHON`.

Private ignored output: `.ai-cache/extraction-experiment/page8/` (confirmed ignored by git), including raw outputs for all five modes, `source-characters.json`, original binary blobs, `candidate-A/B/C.json`, `candidate-A/B/C.txt`, `metrics.json`, `reference.png`, `comparison.html`, and `comparison-browser.png`. No full textbook paragraphs were added to tracked reports or tests. The four-column HTML is a local comparison artifact; its CSS wrapping is not the native line-count metric. It has no external scripts, fonts or assets.

Tests: lint PASS; typecheck PASS; 133/133 unit tests PASS; 4/4 focused diagnostic tests PASS, with zero skipped in this environment; curriculum:check PASS (4 source spans); build PASS. Focused checks cover vowel stripping, structural hamza preservation, numbers/punctuation, scientific tokens, RTL/numeric runs, original source identity bijection, the exact pinned PDF experiment and unchanged production files. Two existing reconstruction tests assumed page 8 was forever UNREVIEWED; they now assert that read-only loading preserves saved review files instead. Text, glyph ownership, scope, mark and source checks remain in place; no validator was weakened.

Review state note: page 8 was already HUMAN_REVIEWED when this experiment read it. This task did not save or impersonate that approval. The script snapshots every file under the pilot lesson-spans directory before/after extraction and asserts exact byte-hash equality; productionUnchanged=true. Lesson approval remains UNREVIEWED, activationReady=false, activeSourceCount=0.

Production code changed: NO.
Human review records changed: NO.
OpenAI calls: 0.
Textbook pages transmitted externally: 0.
External network/provider calls: 0; only loopback browser inspection of the local diagnostic.
Additional provider cost: $0.

PAGE 8 EXTRACTION A/B TEST — CURRENT PIPELINE REMAINS STRONGER

## Final human approval of page 8 after extraction A/B experiment

Production candidate confirmed: YES. The current `/dev/grounding` UI is on lesson-01-01 / المجاهر, physical page 8 / printed page 4. The actual review-pane text hashes to `34a55b401f838f26fd2e639ee658ed043c08869a968355e197367d29f0c2e588`, matching Candidate A/current production and the saved human-reviewed reconstruction. Neither PyMuPDF candidate is loaded into production.

State correction: the request's UNREVIEWED premise is stale. Page 8 already has an existing APPROVE decision saved at `2026-11-27T18:30:09.766Z` by reviewer `محمد`, with note `جيد لقد قمت باستخراج النص بشكل جيد`. This task verified that record rather than creating a duplicate decision. No assistant-generated human attestation was substituted.

Complete-page fidelity: existing human approval applies to the complete current production text; fresh technical confirmation found no candidate change or additional identified textual mismatch. This task is verification of the saved approval, not a new human review performed by the assistant.
Introduction: four repaired logical lines retained; included in the exact approved reconstruction hash.
Quotation: eight repaired logical lines retained, including intact مُوحلة / فشاهدت / خضراء; included in that approved hash.
Question 1: corrected RTL sequence retained in approved text.
Question 2 / activity heading: intact الحيّة / عيّنة and corrected activity token retained in approved text.
Heading-number sequences: corrected `(1)` tokens retained in approved text.
Remaining page content: headings, questions, image-adjacent text, punctuation, number/date and spacing belong to the same approved whole-page candidate. No experimental semantic text or audit diff replaced it.
Diacritics visually confirmed: the existing human decision approves the vocalized reconstruction, with all 69 marks retained; it is not a newly claimed assistant human confirmation. The saved human layout flags are true.

Page 8 human decision: APPROVED (`decision=APPROVE`, `reviewStatus=HUMAN_REVIEWED`), existing record preserved.
Layout flag resolved: YES at the human-review gate (`layoutVerified=true`, `layoutReviewed=true`, `pageApproved()=true`). The UI still displays the literal `NEEDS_LAYOUT_REVIEW` from immutable reconstruction issue metadata, even though the layout checkbox is checked and the page is HUMAN_REVIEWED. This diagnostic label was not deleted or modified; its display should not be confused with an unsatisfied approval gate.
Reviewer identity recorded: YES — existing reviewer محمد. No new identity was entered, fabricated or reused as the assistant's identity.

Saved reconstruction hash equals current production hash: YES.
Saved candidate fingerprint equals current review fingerprint: YES — `e4a24230abb511af099e3d5f532ba9049815600b4bc1e44d92debbd668060b28`.
`approvalIsCurrent(page, sourcePdfHash, fingerprint)`: true, including the PDF checksum, decision, review payload hash and current candidate fingerprint.
`pageApproved(page)`: true.
New human approvals saved by this task: 0; no approval controls were clicked.

Lesson approval saved: NO. Lesson remains UNREVIEWED; no lesson activation or boundary action was performed.
activationReady: false.
activeSourceCount: 0.

All checks were read-only apart from this report update. No extraction code, reconstruction sidecar, source text, review record, flag or database row was edited. Pages 9–14 were not reviewed or approved. No provider or inference action was invoked.

OpenAI calls: 0.
Textbook pages transmitted externally: 0.
Additional provider cost: $0.

GRADE 8 SCIENCE PAGE 8 HUMAN REVIEW VERIFIED

## Final human review — physical page 9

Latest production candidate confirmed: YES. `/dev/grounding` was selected to physical page 9 / printed page 5 in lesson-01-01 / المجاهر. The actual review-pane SHA-256 is `eec99c9ef9813c8b54c81f8ab13dffcc7e7e866fa64fe89c2587b55ffe930794`, matching the current production page-9 grapheme candidate. Its 75 combining marks and zero detached sequences are retained. The page image URL also selects physical page 9. No old candidate or experimental PyMuPDF output was used.

Complete-page fidelity: NOT PASSED. Technical inspection found a visible defect in the first question at the top of the page; review stopped at that blocker as instructed. No claim of a completed human review is made.
RTL/layout fidelity: FAIL at Question 3. The final phrase `ومخضّرة في فصل الصيف؟` is serialized before the opening question fragment. The PDF has a single continuous question beginning with its number and `لماذا تكون مياه` and continuing through the seasonal phrase.
Diacritics visually confirmed: NOT ATTESTED BY A HUMAN. The technical 75/75 result remains supporting evidence only; it does not establish layout fidelity or remove internal word spaces.
Notation visually confirmed: NO. NEEDS_NOTATION_REVIEW remains pending; neither the notation checkbox nor any approval control was used. Full notation evaluation was not completed after the earlier layout failure.

Remaining visible defects: top-of-page Question 3 has reordered same-line RTL fragments and false spaces inside the printed word البِرَك (candidate fragment `ال بِ رَك`). This is a genuine text/order defect, not just wrapping in a narrow pane. No automatic repair was attempted.

Page 9 human decision: UNREVIEWED, unchanged. Technical recommendation only: repair the top question layout before seeking genuine human approval. No human NEEDS_CORRECTION or rejection decision was impersonated or saved.
Reviewer identity: no new identity or attestation recorded; the existing UI reviewer field was not edited or used as the assistant's identity.
Existing approval reused or new approval saved: neither; page 9 has no current valid approval and new approvals saved=0.

Page 8 approval unchanged: YES — exact pre-task page-8 review record comparison passed; it remains APPROVED/HUMAN_REVIEWED for the current production candidate.
Page 9 review record unchanged: YES — exact pre-task comparison passed.
Lesson approval saved: NO. Lesson remains UNREVIEWED; exact pre-task lesson state comparison passed.
activationReady: false.
activeSourceCount: 0.

Local evidence: `tmp/graphemes/page9-review-pdf.png` and `tmp/graphemes/page9-review-candidate.png`. Only page 9 was compared. Pages 10–14 were not reviewed or approved. No reconstruction/source code, candidate text, review record or diagnostic flag was changed. No tests or provider commands were necessary for this read-only check.

OpenAI calls: 0.
Textbook pages transmitted externally: 0.
Additional provider cost: $0.

GRADE 8 SCIENCE PAGE 9 HUMAN REVIEW BLOCKED:
Top-of-page Question 3 — closing seasonal phrase precedes the opening question fragment, with false internal spaces in البِرَك.

## General block-aware Arabic page reconstruction experiment

Implementation: an isolated deterministic layout engine in `scripts/block_layout.py`, driven by `scripts/experiment-block-layout.py`. It consumes the existing font-recovered, grapheme-owned source representation; it does not recover letters, reassign marks, transcribe prose or use a language model. Output is experimental only under the gitignored `.ai-cache/block-layout/` directory.

Pipeline: recovered source-owned clusters → native baseline groups → distant-column fragments → atomic directional runs/words → geometry-derived blocks → ordered text plus structure. Native glyph occurrences are mapped to existing source indices by counterfactual identity traces which must reproduce the authoritative raw and normalized extraction exactly when the marker is removed. This reuses the existing recovery, not a new font decoder. Every original base+mark cluster stays intact.

The bridge retains page, native occurrence IDs, font glyph IDs/character codes, font IDs, transformed font size, baseline/origin, font-metric/advance boxes, mark geometry, original source/candidate indices and any ActualText group. Boxes are font-metric estimates, NOT exact glyph ink outlines. Diagnostic metrics were added to the existing native tracer only under `PDF_TRACE_LAYOUT_METRICS`; its default G/A/text output is unchanged. The reader, font-recovery policy and production reconstruction loader are untouched.

Line grouping uses base baselines with tolerances relative to transformed font size; mark extrema cannot create lines. Word boundaries require native space evidence or a sufficiently large, reliable geometric gap. A zero-advance recovered component cannot justify an inferred space. Atomic numeric, numeric/unit-parenthesized, Latin/scientific and multiplication runs are formed before RTL ordering. Numeric-only bracketed headings preserve their original bracket identities; valid existing numeric/unit source order is preferred within a geometry-confirmed token. Ordinal question prefixes remain RTL. Ending sentence punctuation is not absorbed into a numeric token. The diagnostic HTML uses run-direction metadata without inserting bidi control characters into the source text.

Blocks use vertical gaps, dominant font changes, generic numbered-list transitions, distant columns and intervening image regions. Their type is conservatively `text`; no semantic label such as “أفكّر” is hard-coded into detection.

### PAGE 9

Detected blocks: 7.
Detected visual lines: 19 (19 line fragments).

The detected grouping agrees with the visible PDF: five opening questions; three-line paragraph; compact callout heading; callout statement; activity heading; instructions; seven numbered activity questions. These descriptions are post-inspection explanations, not rules used to construct the result.

| Metric | Existing page-9 production/grapheme candidate | General candidate |
|---|---:|---:|
| Split/displaced Arabic word runs | 64 | 0 observed against PDF geometry |
| Proven false internal whitespace boundaries | 81 | 0 observed in compared output |
| RTL visual groups with reordered Arabic bases | 5 | 0 remaining observed |
| Visual groups interrupted by false line breaks | 4 | 0 remaining observed |
| Numeric/bidi atomic groups requiring changed order | 17 | 0 remaining observed |
| Detached diacritic sequences | 0 | 0 |
| Combining marks | 75 | 75 |
| Lost/duplicated meaningful source characters | 0 / 0 | 0 / 0 |

Metric definitions: a split/displaced run is a geometry-defined Arabic letter/mark run whose source-position interval contains intervening whitespace. A false-space boundary is counted only when two adjacent output characters were separated solely by whitespace in the existing candidate; it is not a count of arbitrary spaces between displaced fragments. RTL counts compare Arabic base-identity order within each visual row. Numeric counts compare atomic run identity order with the previous candidate, including numbered question prefixes and multiplication groups. The measures overlap and must not be added into a total “error count”. The after values are supported by the local PDF/overlay comparison, not a claim of human approval or accuracy on untested pages.

The opening Question 3 is now one properly ordered line with intact البِرَك. Other questions no longer have their number/opening moved to another line. The activity token `(2)`, year `(1665م)`, microscopy multiplication values 10, 40 and 15 and their multiplication signs are retained as directional atoms. The callout heading/statement are separate from the paragraph and next activity. Figure images remain visual evidence; no descriptions were invented or mixed into text.

Character inventory: exact non-whitespace multiset equality with the recovered input; every meaningful source index appears exactly once. Existing normalization's excluded printed folio remains excluded and is documented in the bridge, rather than counted as source loss.
Diacritic preservation: 75/75, zero detached sequences; each original base+mark source-ID list remains contiguous and in the same internal order.

### PAGE 8 REGRESSION

The exact same engine and generic native bridge were run on the unscoped `page8-graphemes.json` representation. No page-8 introduction/quotation/question repair was used to construct the new candidate. The current verified production sidecars were read only AFTER construction as comparison references.

Detected blocks: 6.
Detected visual lines: 18; line fragments: 19. The attribution on the left of the quotation's last baseline is a separate distant-column fragment/block. It shares that existing physical baseline; this is NOT an extra printed quotation line.

Introduction: four baseline-aligned lines; matches verified content and order.
Quotation: eight distinct PDF baselines; repaired diagnostic words and punctuation match the verified candidate. The independently positioned attribution remains traceable as its own fragment.
Question 1: same corrected RTL word/source sequence as the verified candidate.
False spaces: none introduced; normalized whitespace equality with the entire verified production text passes.
Activity heading / Question 2: intact الحيّة / عيّنة; no recurrence of the earlier false internal spaces.
Heading numbers: correct `(1)` tokens; numeric `(250)` stays atomic.
Diacritics: all 69 marks retained; no detached marks; original grapheme ownership preserved.
Source identities: exact ordered non-whitespace source-index sequence equals the verified production candidate, not merely its character histogram.
Match against verified candidate: YES — whole-page text equality after whitespace normalization AND exact ordered source-identity equality. New block separators/indentation differ, as expected for the structured candidate; no wording, punctuation, numeral or mark changed.

For context only, the unscoped page-8 input still had 51 split/displaced Arabic runs, 44 directly provable internal-space boundaries, 9 reordered Arabic visual groups, 4 false line groups and 5 numeric atom order changes. Those are comparisons with the pre-layout grapheme layer, NOT defects attributed to the already-approved production candidate.

### Generality audit

Page-specific production hacks used by general candidate: NO.

- `block_layout.py` contains no page numbers, absolute page coordinates, lesson/edition identifiers, Arabic word dictionaries or diagnostic anchors.
- Its constants are dimensionless ratios of measured font size, ordinary Unicode/script classes and conservative token grammar; there are no page-specific rectangles.
- The diagnostic driver defaults to the requested edition/pages 9 and 8 and requires their existing recovered character layers. This is fixture selection, not engine logic.
- The driver names the existing page-8 production reference only for regression comparison; it does not feed its scoped positions, text, line boundaries or layout rules into construction.
- Previously removed font/normalization artifacts stay governed by the existing recovery layers. Full character bijection is required for all surviving characters.
- Old page-8 and page-14 repair files remain untouched. There is no production switch, fallback routing change, cache-identity change or extractor replacement.

The result establishes reusable behavior on these two pages, not universal table or multi-column-document certification. Complex tables, other reading-direction conventions and other books still need fixtures/evaluation before broad deployment. The engine fails source-identity checks rather than silently dropping an unmapped source character.

### Debug artifacts and checks

Local ignored artifacts: `.ai-cache/block-layout/`:

- `page9-block-layout.json` and `page8-block-layout.json`: blocks, lines, runs, directions, source indices, occurrence/glyph IDs, geometry, final text and hashes.
- `page9-source-geometry.json` and `page8-source-geometry.json`: the auditable native-to-recovered identity bridge and mark records; diagnostic cache signatures bind PDF, recovered input including its mappings/geometry, font record, normalization hash and tracer revision.
- `page9-overlay.svg`, `page8-overlay.svg`: blue block boxes/order arrows, green baseline-line fragments and amber run boundaries over the exact PDF renders.
- `comparison.html`: PDF, structural overlay, general candidate with directional runs, and unchanged production reference for both pages.
- `page9-comparison.png`, `page8-comparison.png`: Playwright captures of those comparisons.
- `comparison-metrics.json`: reproducible mechanical comparison counts.
- `unchanged-source-snapshot.json`: before/after byte hashes for every pilot source/candidate/review file.

Run locally: `tmp/pdf-geometry-env/bin/python scripts/experiment-block-layout.py`.
No new dependency was installed. Existing local PyMuPDF is used only to render reference pages/read image rectangles, not to decode or replace the recovered text. Native text identity comes from the existing Poppler/font/grapheme lineage.

Tests: lint PASS; typecheck PASS; all 138 unit tests PASS; focused block/layout/RTL/grapheme tests 5/5 PASS with no skipped fixtures; curriculum:check PASS (4 source spans); build PASS. Synthetic cases cover multiple Arabic blocks/lines, adjacent spans, real versus false spacing, zero-advance components, font-relative baselines, `(2)`, `100×`, `H2O`, numeric punctuation, owned marks, numbered question groups, vertical heading gaps and an image-separated caption. Real regressions assert expected rows/blocks, token integrity, complete source bijection, leaf/run-tree consistency and exact page-8 equivalence with the verified candidate.

Human records changed: NO. Page 8's existing current approval remains valid; page 9 remains UNREVIEWED. No approval controls or diagnostic flag controls were used.
Production reconstruction changed: NO. New candidates exist only in the ignored diagnostic directory and are not read by `readReconstruction()`.
Pages 10–14 changed: NO; no new candidates, reconstructions or review decisions were produced for them.
Lesson approval saved: NO; lesson remains UNREVIEWED.
activationReady: false.
activeSourceCount: 0.
OpenAI calls: 0.
Textbook pages transmitted externally: 0.
Additional provider cost: $0.

Recommendation: A — GENERAL BLOCK-AWARE RECONSTRUCTION READY FOR PRODUCTION INTEGRATION, scoped to the demonstrated page-8/page-9 behavior and a separately reviewed integration task. This task does not activate it, remove legacy repairs, approve sources or establish broad textbook coverage.

GENERAL BLOCK-AWARE ARABIC RECONSTRUCTION VERIFIED OFFLINE

## General block-aware reconstruction — full lesson validation

This supersedes the earlier two-page scope statement above. The unchanged general
engine and native identity bridge were run offline on physical pages 8–14 of the
same Grade 8 Science lesson. This was an experimental validation only: every
candidate remains in gitignored `.ai-cache/block-layout/`; production source
selection, `readReconstruction()`, source reviews, human approvals, activation
state and teacher-visible text were not changed.

| Physical page | Blocks | Visual lines | Combining marks | Source identity / character inventory | Visual result | Classification |
|---:|---:|---:|---:|---|---|---|
| 8 | 6 | 18 (19 fragments) | 69 | exact | Matches the already verified candidate after whitespace normalization | PASS |
| 9 | 7 | 19 | 75 | exact | Questions, callout and activity sections follow the rendered PDF | PASS |
| 10 | 14 | 26 (27 fragments) | 86 | exact | Heading, activity, image-adjacent material list and procedure remain separate | PASS |
| 11 | 11 | 18 (20 fragments) | 46 | exact | Question group, figure captions, activity and procedure remain separate | PASS |
| 12 | 10 | 21 | 37 | exact | Procedure, question group, activity and image-adjacent sections remain separate | PASS |
| 13 | 7 | 23 | 46 | exact | Comparison questions, electronic-microscope heading, body and research prompt remain separate | PASS |
| 14 | 3 | 11 | 31 | exact | Project heading, body and question group follow the rendered PDF; see limitation below | NEEDS_CORRECTION |

For pages 10–13, the bridge used only their standalone recovered-grapheme inputs
plus the shared glyph diagnostic identity data. Page 14 has no standalone
recovered-grapheme file. Under the explicit authorization for this validation,
the bridge used only `markAttachments` identity records from
`reconstructed/page14-layout.json`; it did not consume that file's text, source
ordering, line boundaries, geometry or layout. All Page 14 bases, source text
and geometry came from the neutral common/font-recovered inputs.

Page 14 must not be integrated yet: the neutral source layer visibly renders a
duplicated vocalization in at least the opening paragraph (for example, the
source sequence corresponding to the Grade-8 ordinal) and in a project prompt.
The general engine correctly retained all 31 source marks and all source IDs, but
that makes the pre-existing duplicated-mark source defect visible. This is a
source/grapheme repair issue, not a geometry or reading-order defect. It requires
a separately reviewed deterministic source-layer repair before this page can be
considered PASS.

Mechanical guarantees for all seven candidates: no replacement characters;
zero detached mark sequences; exact non-whitespace character multiset equality;
every surviving source index appears exactly once; no duplicate/lost source IDs;
and every run-tree leaf reconstructs its containing line. Page 14's permitted
mark ownership metadata is retained as diagnostic provenance without making its
legacy page-specific layout candidate an input.

Artifacts: `.ai-cache/block-layout/page8-block-layout.json` through
`page14-block-layout.json`, their matching `page*-source-geometry.json`, PDF
reference images, SVG block/line/run overlays, and Playwright comparison captures
`page8-comparison.png` through `page14-comparison.png`. The complete comparison
is `.ai-cache/block-layout/comparison.html`; mechanical metrics are in
`.ai-cache/block-layout/comparison-metrics.json`. The byte snapshot confirms all
207 pilot source/review files were unchanged.

Checks: lint PASS; typecheck PASS; all 138 unit tests PASS; `curriculum:check`
PASS (4 spans); build PASS. The real regression test now covers all seven pages,
their expected block/line/mark counts, source bijection and selected visible
anchors. No provider route, model, network call or textbook transmission was
performed.

Human records changed: NO. Page 8 remains the existing approved/HUMAN_REVIEWED
page; pages 9–14 remain unreviewed. Lesson approval saved: NO.
`activationReady=false`; `activeSourceCount=0`.

Recommendation: B — general block-aware reconstruction is validated as an
offline candidate across pages 8–13, but Page 14 needs a targeted source-mark
repair and visual review before any production integration decision. This task
does not activate, approve, or expose any candidate.

OpenAI calls: 0.
Textbook pages transmitted externally: 0.
Additional provider cost: $0.

GENERAL BLOCK-AWARE FULL-LESSON VALIDATION COMPLETE — NO PRODUCTION INTEGRATION

## PaddleOCR-VL Arabic document parsing evaluation

## PaddleOCR-VL-1.6 Arabic OCR — Page 9 gate

## Local OCR benchmark decision

The local engine benchmark is frozen. Nuqta 0.8B GGUF produced the best Arabic
transcription among the successfully tested local engines, with generally good
RTL and useful Markdown. Its measured markdown average was approximately 20.8
seconds/page. Omissions occurred and exact tashkeel is not authoritative.
Surya 2.5 provided stronger block structure and bounding boxes at approximately
38.2 seconds/page, but produced OCR errors and unsupported image descriptions;
page-10 segmentation was too coarse. PaddleOCR-VL was not benchmarked
successfully: the disk threshold was crossed before inference, so no quality
conclusion is possible. The custom glyph reconstruction is frozen and retained
for fallback, audit and diagnostics.

The selected future production direction is Nuqta Markdown as primary OCR,
with the original rendered PDF page as source authority. Grounding input should
contain the exact page image, OCR text and page metadata, subject to automatic
quality checks. Suspicious cases should route to human review, the custom
reconstructed text or optional Surya structural diagnostics. Terra would receive
the exact page image and supporting OCR text; Luna would consume a cached
GroundingPack. OCR is supporting evidence, not the authoritative textbook page.
This records a direction only: it has not been implemented or validated
end-to-end, and does not approve content or authorize a provider request.

Cleanup: removed the disposable Paddle-only experiment directory (approximately
3.1 GiB); free disk increased from 6.5 GiB to 9.6 GiB. Nuqta GGUF, Nuqta and
Surya results, rendered pages, baseline and comparison view were preserved.
Production changed: NO; human records changed: NO; OpenAI calls: 0.

Result: INFERENCE STOPPED — disk safety threshold crossed before model load
completed. Python 3.11.12, PaddlePaddle 3.2.1, PaddleOCR 3.7.0 and PaddleX
3.7.2 were installed in `.ai-cache/arabic-ocr-shootout/paddle/venv` using the
official Apple Silicon native CPU path. The VL model cache is 1.8 GiB and the
layout model is 126 MiB. A SentencePiece protobuf gencode/runtime mismatch
(7.36.1 versus 6.33.4) was resolved within the isolated environment by using
protobuf 7.36.2. The model weights downloaded and began loading, but free disk
fell from 9.9 GiB before installation to 1.5 GiB during loading, below the
explicit 3 GiB stop threshold. The process was interrupted and exited 130.
No page-9 result was produced; load/inference times, Arabic/RTL quality, boxes,
notation and unsupported-generation count remain unknown. No quality comparison
or decision to process more pages is supported. Nuqta and Surya artifacts remain
intact; production and human records unchanged; OpenAI calls 0; external textbook
transmission 0; API cost $0. No files were automatically deleted.

Status: NOT RUN — insufficient local disk space. Preflight reported 1.2 GiB
available on the system volume. PaddleOCR-VL, its isolated dependencies and model
weights were not installed, because exhausting the system disk would be unsafe.
The official Apple Silicon guide supports local PaddlePaddle inference and calls
for PaddlePaddle 3.2.1 or newer; it notes that compatibility beyond its verified
M4 configuration is not yet confirmed. This machine is an M2. The guide is
https://www.paddleocr.ai/v3.7.0/en/version3.x/pipeline_usage/PaddleOCR-VL-Apple-Silicon.html.

Pages 8, 9, 10 and 14: NOT RUN. Arabic quality, layout, diagram labels,
tashkeel, runtime and comparison with Nuqta remain unknown. No engine winner or
hybrid recommendation is supported by this attempt. Nuqta's previously measured
markdown mean remains 20.8 seconds/page. Custom glyph engineering remains frozen.
Production changed: NO; human records changed: NO; OpenAI calls: 0; external
textbook transmission: 0; API cost: $0.

## Surya 2.5 Arabic OCR — Page 9 gate

## Surya 2.5 full Arabic OCR evaluation

Same BF16 Surya 2.5 GGUF, single-slot llama.cpp/Apple M2 Metal configuration;
page 9 was retained from the prior run. Results are local technical comparisons,
not human approvals. Ratings below are qualitative and do not establish exact
character error rates.

| Page | Engine | Arabic | RTL | Structure | Tashkeel | Notation | Diagram labels | Unsupported generation | Burden |
|---|---|---|---|---|---|---|---|---|---|
| 8 | Nuqta markdown | GOOD | GOOD | GOOD | PARTIAL | GOOD | N/A | 0 observed | MEDIUM |
| 8 | Surya | PARTIAL | GOOD | GOOD | PARTIAL | GOOD | N/A | 0 observed | MEDIUM |
| 9 | Nuqta markdown | GOOD | GOOD | GOOD | PARTIAL | GOOD | N/A | 0 observed | MEDIUM |
| 9 | Surya | PARTIAL | GOOD | GOOD | PARTIAL | PARTIAL | N/A | 1 footer description | MEDIUM |
| 10 | Nuqta markdown | GOOD | GOOD | GOOD | PARTIAL | GOOD | NONE | 0 observed | MEDIUM |
| 10 | Surya | PARTIAL | GOOD | PARTIAL | PARTIAL | PARTIAL | PARTIAL | 4 generated image-description instances | HIGH |
| 14 | Nuqta markdown | PARTIAL | GOOD | GOOD | PARTIAL | GOOD | N/A | 0 observed | MEDIUM |
| 14 | Surya | PARTIAL | GOOD | GOOD | PARTIAL | GOOD | N/A | 1 footer icon description | MEDIUM |

Unsupported counts count distinct generated image/decoration descriptions, not
every repeated phrase in an alt/description pair. Counts are observed findings,
not an exhaustive certified absence of every transcription hallucination.

Page 8: Surya retained headings, introduction, quotation and both questions in
order, but misread the muddy-water anchor as `مُوجلة`; Nuqta recognized that
anchor. Page 9: Surya delivered separate ordered boxes but substituted Latin X
for multiplication symbols and invented a foreign-ministry footer description.
Page 10: formula retained; diagram detected, labels PARTIAL and not reliably
separate from prose: they appear in one oversized nested section block alongside
procedure text. The diagram's generated description is unsupported; other icon
descriptions are also generated. Step 6 was misread as step 7, and some words
were misread. Page 14: main text/question order follows the visual sequence;
no adjacent duplicate vocalization sequences observed. Tashkeel differs from the
source and exact missing/changed-mark counts are NOT established; Surya omitted
many visible marks and misread `دور` as `دؤر`. An unsupported smartphone-icon
footer description was also emitted. Nuqta also had imperfect marks but did not
show the duplicate-source-mark bug; neither is certified for exact tashkeel.

Surya elapsed to result write: page 8 ~40 s, page 9 38.7 s, page 10 ~44 s,
page 14 ~30 s; mean ~38.2 s/page, approximately 69 minutes per 108 pages before
retries/review. Nuqta markdown mean ~20.8 s/page. Free disk after: 9.9 GiB.

Best observed Arabic: Nuqta; RTL: comparable; structure: Surya on pages 8–9,
but page 10's nested block is a failure; diagram text: Surya partial, Nuqta
none; tashkeel: neither established as better; lowest observed unsupported
generation risk: Nuqta; manual burden: Nuqta generally lower on this sample.
Surya-generated descriptions must never be treated as source transcription.

Recommendation: NEITHER ready for unattended production. Surya-geometry plus
Nuqta-crop transcription is a plausible research experiment, not yet a
validated hybrid: page 10 block segmentation is too coarse to assume reliable
crops. Keep the custom glyph engine FROZEN as fallback/audit. Test PaddleOCR-VL
before selecting production extraction; keep original images authoritative and
require validation and human review. Raw Surya blocks and bounding boxes are in
`.ai-cache/arabic-ocr-shootout/surya/page-{08,09,10,14}/`; comparison view is
`.ai-cache/arabic-ocr-shootout/comparison.html`. Production, human records and
activation unchanged; OpenAI calls 0; external textbook transmissions 0; API
cost $0. Surya servers stopped after each page.

Surya package: 0.24.0; model `datalab-to/surya-ocr-2.5-gguf`, BF16,
llama.cpp on Apple M2 Metal, single slot. Model cache including vision component:
1.3 GiB. Free disk before: 12 GiB; after: 9.9 GiB. Model server ready after
approximately 1.1 seconds; OCR output written after approximately 38.7 seconds
from start (about 37.6 seconds after server-ready), compared with Nuqta's
21.1-second as-written page 9. Server cleanup took another 10 seconds.

Arabic: PARTIAL; RTL: GOOD; blocks: GOOD; reading order: GOOD; tashkeel:
PARTIAL; numbers/notation: PARTIAL; manual burden: MEDIUM. Surya emitted 16
ordered structured blocks with geometry, including separate list items, text,
section headings, figures and footers. It preserved the major source sequence
through أفكر and نشاط (2). Its output changed the multiplication sign to Latin
`X` in the parenthesized magnification examples, used Persian-form digits in
some numbering, and changed or omitted some diacritics. A footer image was
given a fabricated description identifying a different country's ministry;
such descriptions must not be treated as source facts. Nuqta's markdown kept
the major sequence and multiplication signs but provided no bounding boxes.
Surya has a structural advantage, but its notation and generated image
description require verification; a full quality comparison is limited to one
page.

Recommendation A: Surya is promising enough to test pages 8, 10 and 14 in a
separately authorized run. Do not integrate yet. Raw structured output is in
`.ai-cache/arabic-ocr-shootout/surya/page-09/page-9/results.json`; comparison
view is `.ai-cache/arabic-ocr-shootout/comparison.html`. No other page was run.
Production changed: NO; human records changed: NO; OpenAI calls: 0; external
textbook transmission: 0; API cost: $0. The local server exited after the run.

## Arabic PDF/OCR engine shootout

Status: INCOMPLETE. The pinned PDF checksum was verified, and physical pages 8,
9, 10 and 14 were rendered locally at 300 DPI under
`.ai-cache/arabic-ocr-shootout/`. Existing experimental block-layout candidates
and raw Poppler `pdftotext -layout` outputs were copied there for comparison;
these candidates are not necessarily the current production output.

Hardware: macOS 15.0.1, Apple M2, 8 GB RAM. Nuqta 0.8B/4B,
PDF2Text-Arabic, PaddleOCR and Surya were not found as local executables and
were not installed or benchmarked. Local Tesseract does not have Arabic language
data. No CER, WER, performance or quality ranking is claimed. A comparative
recommendation requires running the requested engines and reviewing their output.

Checks: lint, typecheck, all 138 tests, curriculum:check and build passed.
Production reconstruction and human approvals changed: NO. External textbook
transmission: 0. OpenAI calls: 0. Additional API cost: $0.

## Nuqta Arabic OCR evaluation

### Four-page GGUF pilot (completed)

Backend: Nuqta 0.8B GGUF Q4_K_M, Ollama, Apple M2 Metal; model and vision
component approximately 764 MB. Each mode independently received the original
300-DPI image; all inference was local. These are technical comparisons, not
human source approvals.

| Page | Mode | Arabic | RTL | Structure | Tashkeel | Numbers | Manual burden |
|---|---|---|---|---|---|---|---|
| 8 | as-written | PARTIAL | GOOD | BAD | PARTIAL | PARTIAL | HIGH |
| 8 | markdown | GOOD | GOOD | GOOD | PARTIAL | GOOD | MEDIUM |
| 9 | as-written | GOOD | GOOD | PARTIAL | PARTIAL | GOOD | MEDIUM |
| 9 | markdown | GOOD | GOOD | GOOD | PARTIAL | GOOD | MEDIUM |
| 10 | as-written | GOOD | GOOD | PARTIAL | PARTIAL | GOOD | MEDIUM |
| 10 | markdown | GOOD | GOOD | GOOD | PARTIAL | GOOD | MEDIUM |
| 14 | as-written | PARTIAL | GOOD | PARTIAL | PARTIAL | GOOD | MEDIUM |
| 14 | markdown | PARTIAL | GOOD | GOOD | PARTIAL | GOOD | MEDIUM |

Page 8 as-written omitted both questions after the quotation; markdown included
them and preserved the observed introduction/quotation/question sequence.
Both recognized the evaluated words, although exact diacritics were not fully
verified. Page 9 markdown separated questions, body, أفكر and activity (2),
unlike the flattened as-written output. Page 10 kept the multiplication relation
and procedure numbers; markdown added extra hyphens around list numbers and
neither output separately captured the figure labels. Page 14 markdown followed
the source sequence and question grouping; neither output contained the previously
observed adjacent duplicated mark sequences, but both rendered the opening
phrase with a different diacritic. Visual mark-by-mark fidelity is not certified.
Printed folio digits appear in some outputs and need handling before grounding.

Markdown is preferred for all four pages. Runtime in seconds (as-written /
markdown): page 8 19.0 / 17.7; page 9 21.1 / 17.9; page 10 18.9 / 23.0;
page 14 22.4 / 24.7. Mean for one markdown pass is 20.8 seconds/page,
approximately 37.5 minutes for 108 pages, excluding startup, failures and review.
Overall manual correction burden: MEDIUM. Grounding suitability: PARTIAL pending
validation against page images and downstream checks. Exact transcription
suitability: FAIL for unattended verbatim use due to omissions and imperfect
diacritics. The multimodal grounding architecture is promising but has not been
tested end-to-end here.

Recommendation C: continue comparison with another local OCR engine before
production integration; markdown has promising order but page-8 omissions in
as-written mode, image-label omissions and uncertain exact text require safeguards.
Freeze further custom glyph reconstruction engineering as fallback/audit for now;
do not delete it. Production changed: NO; human records changed: NO; OpenAI
calls: 0; external textbook transmission: 0; API cost: $0. Ollama was stopped.
Raw results and comparison: `.ai-cache/arabic-ocr-shootout/nuqta-gguf/` and
`.ai-cache/arabic-ocr-shootout/comparison.html`.

Nuqta OCR 0.3.0 installed successfully in the ignored isolated environment and
the Nuqta 0.8B weights loaded successfully. Offline processing of physical
pages 8, 9, 10 and 14 in as-written and markdown modes was started; no page
output was available at the time of this status entry. Accuracy, RTL order,
tashkeel, page-14 duplicate marks, correction burden and comparison with the
custom pipeline remain unmeasured. No recommendation to replace either path is
supported yet. The optional 4B model was not run.

Application checks: lint, typecheck, 138 tests, curriculum:check and build
passed. Production reconstruction and human records changed: NO. OpenAI calls:
0. External textbook transmission: 0. API cost: $0.

## Nuqta-first GroundingSourceBundle offline integration

The internal offline bundle keeps the rendered PDF page image authoritative; Nuqta Markdown is supporting transcription, not verified or canonical text. The adapter uses the local Ollama endpoint with remote endpoints and redirects rejected, and only the pinned Nuqta model is allowed. No provider execution is attached to the GroundingPack input adapter. This experiment does not change the teacher-facing flow, review or activation gates.

- Lesson: lesson-01-01, edition ps-edition-af90ad4f440bab1d9789; physical pages 8–14, seven pages in order. PDF SHA-256: 4c343a5e21d34a558e94ca775904c9a49b309664f932042874492d13bc3ce567.
- OCR cache: implemented; key includes PDF SHA-256, physical page, image SHA-256, engine, model, mode, adapter version, normalization version and prompt hash. Raw and normalized text are stored independently of approvals. All seven pages were generated locally (miss), then reproduced as cache hits without OCR. Fixture-provider tests require no Ollama or network. Benchmark files are not runtime dependencies.
- Fallback reconstruction: available independently for all seven pages; never merged into OCR. Page 8 output contains a heading, activity marker and question marker; this is a structural check, not a completeness review. Page 10 requires its image for diagram context. Page 14 has a page-number warning; its tashkeel is not certified.
- Offline provider-ready GroundingPack representation: created in ignored local cache; seven images and seven supporting transcriptions. Each image is 1857 × 2400 pixels. OCR characters: 6939. Conservative existing estimator: image tokens 92925, text tokens 3561, overhead 1024, total 97510; this is a rough upper bound and notably large, not a provider usage measurement.
- Rights: unverified_for_commercial_ai_use. Human review changed: NO. Production execution changed: NO. Provider calls: NO. Budget reservation: NO. OpenAI calls: 0. External textbook transmission: 0. Additional cost: $0.

| Physical page | Image SHA-256 | OCR characters | Lines | Quality flags | Cache on verification | Reconstruction |
|---|---|---:|---:|---|---|---|
| 8 | c132122f80f09cb6c10e43cec1a784647b53f62d84695c9c23fb49d445c1772a | 1148 | 9 | none | hit (initial miss) | available |
| 9 | 722e6cbff87bc224b3fee0ccffd2eca8fe02b1d2679a0a38162c9b8aff489b12 | 1139 | 18 | none | hit (initial miss) | available |
| 10 | 7909e987cae436049783556e0d373ef2b4e5cd89295f3c41937b6a26c64e39d6 | 1247 | 14 | IMAGE_REQUIRED_FOR_DIAGRAM_CONTEXT | hit (initial miss) | available |
| 11 | 7cba58b0cb447f4dddfe6de38f408e63a3b8b65a1e63f7592dde368b5db38fd5 | 927 | 18 | none | hit (initial miss) | available |
| 12 | 10b8eee5e08d0f9afe18619a0872f45afc4ab5fafc4d483d74b99845451ffb94 | 888 | 15 | none | hit (initial miss) | available |
| 13 | daed02bc64d1a73ce8e677bd50349d4170bcdf251426de61e35881708492c1a6 | 1015 | 13 | none | hit (initial miss) | available |
| 14 | 8a78cb667dff62bd05f0e9c5fb11a05ca213798ba3ce0be03834805100f77283 | 575 | 7 | PAGE_NUMBER_MISSING_OR_SUSPICIOUS | hit (initial miss) | available |

## Nuqta-first grounding payload optimization

Original estimate: **97,510**, consisting of 92,925 image tokens, approximately 3,470 OCR tokens, 91 instruction tokens and 1,024 fixed overhead tokens. Original text/instruction rounding was performed jointly; the per-page rounded values sum to 3,472. The prior estimator did **not** count the additional GroundingPack instruction/schema fields in the existing local provider-ready JSON; 97,510 is a comparison baseline, not a complete measured provider request. It used the deterministic grounding renderer at 1,857×2,400 WebP, not the separate 300-DPI OCR benchmark images. No raw and normalized OCR or fallback reconstruction is duplicated in the page data; the previous local representation did include image paths/hashes and audit metadata.

| Page | Dimensions | Format | Bytes | Image token estimate | OCR characters | OCR lines | OCR token estimate* |
|---|---|---|---:|---:|---:|---:|---:|
| 8 | 1857×2400 | WebP | 400490 | 13,275 | 1148 | 9 | 574 |
| 9 | 1857×2400 | WebP | 252776 | 13,275 | 1139 | 18 | 570 |
| 10 | 1857×2400 | WebP | 259370 | 13,275 | 1247 | 14 | 624 |
| 11 | 1857×2400 | WebP | 328968 | 13,275 | 927 | 18 | 464 |
| 12 | 1857×2400 | WebP | 242118 | 13,275 | 888 | 15 | 444 |
| 13 | 1857×2400 | WebP | 266992 | 13,275 | 1015 | 13 | 508 |
| 14 | 1857×2400 | WebP | 287154 | 13,275 | 575 | 7 | 288 |

*Approximate characters/2, rounded per page; not a tokenizer measurement.

All seven resized image sets derive from those exact verified original WebP renders, using the same PDF source; the original images and the existing provider-ready artifact are untouched. Separate content-addressed WebP q90 cache uses PDF SHA, physical page, original image SHA, renderer version, target edge and encoding version; OCR cache is untouched. New JSON candidates have seven image attachments, seven compacted Nuqta transcriptions, a single global authority instruction, and no file paths, fallback text or internal audit metadata. Images remain visual representations of the authoritative PDF; OCR is supplemental.

| Long edge | Dimensions | Image tokens | OCR tokens | Instruction tokens | Fixed overhead | Estimated total |
|---:|---|---:|---:|---:|---:|---:|
| 1024 | 793×1024 | 16800 | 3472 | 154 | 1024 | 21450 |
| 1280 | 991×1280 | 26040 | 3472 | 154 | 1024 | 30690 |
| 1536 | 1189×1536 | 38304 | 3472 | 154 | 1024 | 42954 |
| 1792 | 1387×1792 | 51744 | 3472 | 154 | 1024 | 56394 |
| 2048 | 1585×2048 | 67200 | 3472 | 154 | 1024 | 71850 |

QUALITY = 1792; BALANCED = 1536; COMPACT = 1280. A 1024 comparison was also generated and is not selected. Estimate uses the existing conservative patch estimator and a character-based text estimate. The 1,024 overhead is an allowance, not a separate measured metadata token count; future provider schema, message formatting, pricing, and preprocessing may change actual usage.

Visual review of representative enlarged crops (pages 8, 10 and 14): page 10 diagram labels and × remain visually distinguishable at QUALITY and BALANCED; COMPACT is noticeably softer. Page 14 small diacritics are clearest at QUALITY, still visible but softened at BALANCED, and less distinct at COMPACT; individual marks cannot be certified by this visual check. The 1024 representation is visibly soft and is rejected for this pilot. These are visual observations, not proof a multimodal model will read every character or diagram correctly.

Selected candidate: **BALANCED**, provisionally for a future controlled test, at **42,954 estimated input tokens**, a reduction of **54,556 tokens (56.0%)** versus 97,510. QUALITY retains more detail at 56,394 tokens if further inspection shows BALANCED insufficient. Model-level legibility, correctness, and commercial authorization remain unverified. Original seven images and seven supporting OCR transcriptions remain available; no fallback reconstructed text is sent. Provider call: NO. Budget reservation: NO. Human state changed: NO. Activation changed: NO. OpenAI calls: 0. External textbook transmission: 0. Additional cost: $0.

Comparison: `.ai-cache/nuqta-grounding-source/image-comparison.html`; candidate artifacts and estimates are in the same private directory.

## Physical Page 9 final human review

- Reviewer: no human decision recorded; page opened for the reviewer.
- Page: physical 9 / printed 5; lesson `lesson-01-01`.
- Current candidate fingerprint: `4dd1e0d1d35c841a7bfe23d07553c3ad1ad0d91ac266942abc1e4e782b`.
- Whole-page human visual review: BLOCKED / not completed.
- Arabic word integrity: BLOCKED. In question 3, the review pane splits `البِرَك` into `ال بِ رَك` compared with the printed page.
- RTL / reading order: BLOCKED. In question 3 the candidate displays the ending fragment `ومخضّرة في فصل الصيف؟` before the opening `لماذا تكون مياه...`, unlike the printed page.
- Notation: BLOCKED / no human confirmation recorded.
- Tashkeel visual check: BLOCKED / no human confirmation recorded.
- Existing valid page 9 approval reused: NO. New human approval saved: NO. Page 9 remains UNREVIEWED; diagnostic notation flag remains unchanged.
- Page 8 approval changed: NO; it remains approved. Pages 10–14: unchanged. Lesson approved: NO. activationReady: false. activeSourceCount: 0.
- OpenAI, Terra and Luna calls: 0. Budget reservations: 0. External textbook transmissions: 0. Additional AI cost: $0.

The visible discrepancy is a preliminary technical observation, not a human review decision. No reviewer identity or approval has been fabricated.

## Page 9 review-candidate source alignment

- Former review source: `reconstructed/pages.jsonl` with `reconstructed/page9-graphemes.json`, version `pdf-font-reconstruction-v1` / `page9-graphemes-v1`; former review fingerprint `4dd1e0d1d35c841a7bfe23d07553c3ad1ad0d91ac266942abc1e4e782b`. Question 3 was blocked by reordered fragments and a split word.
- Existing general source: `.ai-cache/block-layout/page9-block-layout.json`, version `general-block-layout-experiment-v1`, text SHA-256 `90245f339334fbfaca613a9c15ce3856aa2eab92f98eb08908e9ddd532ff8793`, 7 blocks, 19 visual lines. It was not regenerated. A review-only copy of the existing text and identity map is in `reconstructed/page9-general-review.json`.
- Question 3, البِرَك integrity and RTL fragment order: PASS in the existing general candidate and in the reloaded review UI when compared with the PDF. Whole-page structural regression: PASS against the existing block/line and source-identity evidence; this is not human approval. The date is represented with Western digits in the candidate, so the reviewer should assess numeral presentation along with the full page, notation and diacritics against the PDF.
- Source identity and combining marks: all source IDs preserved, 75/75 combining marks preserved, no detached marks, no ambiguity or unresolved ownership according to the existing experiment and the review loader's validation. The review-only loader pins the source, text hash and grapheme ownership; normal unreviewed generation reconstruction remains unchanged.
- Page 9 candidate promoted: YES. New review fingerprint `54bdaa6549b9c96c7ac80db681f589e373c7121c488befe0c484951ba0a298a3`. Page 9 remains UNREVIEWED; no approval saved. Page 8 candidate fingerprint remains `e4a24230abb511af099e3d5f532ba9049815600b4bc1e44d92debbd668060b28`, with its existing approval intact. Pages 10–14 unchanged. Lesson UNREVIEWED; activationReady false; activeSourceCount 0.
- Focused tests: 6 passed. Lint, typecheck, 147 unit tests, curriculum check and build passed. OpenAI calls: 0; external textbook transmissions: 0; budget reservations: 0.

## Physical Page 10 final human review

- Reviewer: no human review decision recorded. Page: physical 10 / printed 6. Current candidate fingerprint: `aa0d126f702055f897f00ac36f80220157fb9d6462ed4067a7a7e64d3180f3b9`.
- Whole-page human visual review: BLOCKED / not completed. Arabic word integrity: BLOCKED. The displayed candidate splits the opening paragraph's `المِجهر` as `ال مِجه ـر`, and `عدسة` as `عدس ـ ةٌ`, unlike the continuous words in the rendered page.
- RTL / reading order: BLOCKED pending human review. Notation / × / numbers: BLOCKED pending human review. Diagram-related text: BLOCKED pending human review. Tashkeel visual check: BLOCKED pending human review. These labels do not assert defects in portions not yet reviewed.
- Existing valid approval reused: NO. New human approval saved: NO. Page 10 remains UNREVIEWED. This is a preliminary visible mismatch, not a human review decision.
- Pages 8–9 changed: NO; both remain approved. Pages 11–14: unchanged. Lesson approved: NO. activationReady: false. activeSourceCount: 0.
- OpenAI, Terra, Luna calls: 0. Budget reservations: 0. External textbook transmission: 0. Additional cost: $0.

## Page 10 review-candidate source alignment

- Old review candidate: `reconstructed/pages.jsonl` plus `reconstructed/page10-graphemes.json`, reconstruction version `pdf-font-reconstruction-v1` / `page10-graphemes-v1`; review fingerprint `aa0d126f702055f897f00ac36f80220157fb9d6462ed4067a7a7e64d3180f3b9`, text SHA-256 `c30e0dd2a81ca7783b150ca3ad576df913f87e0559e871c036af0ad60763e6fc`.
- Existing general candidate: `.ai-cache/block-layout/page10-block-layout.json`, `general-block-layout-experiment-v1`, text SHA-256 `88159b940fcde674b2186a99db078322d36f98e087bc9df72d998527936769a8`, 14 blocks, 26 visual lines. It was not regenerated.
- Whole-page comparison: BLOCKED. In work step 4 the general candidate inserts the diagram label `غطاء شريحة` between the first part of the instruction and its continuation `عدم تكوّن فقاعات الهواء`. It also places other diagram labels between steps and inserts `شريحة` between steps 5 and 6. In the PDF these labels belong to the separate diagram; they do not interrupt the prose. This contradicts the earlier whole-page PASS and requires a separate general reconstruction investigation.
- Arabic integrity: BLOCKED overall due to interruption of the prose. The opening paragraph's previously split words are improved. RTL: BLOCKED overall for prose/diagram reading order. Notation: the visible formula retains `×`; whole-page notation is not human-approved. Existing mechanical metrics record 86/86 combining marks and preserved source identities; these do not establish correct semantic grouping or human approval.
- Page 10 promoted: NO. Page 10 approved: NO. Pages 8–9 changed: NO; both remain approved with fingerprints `e4a24230abb511af099e3d5f532ba9049815600b4bc1e44d92debbd668060b28` and `54bdaa6549b9c96c7ac80db681f589e373c7121c488befe0c484951ba0a298a3`. Pages 11–14 and the lesson remain unchanged; lesson UNREVIEWED, activationReady false, activeSourceCount 0.
- Stopped before any code or candidate changes; requested test suite was not run because the required precondition for promotion failed. OpenAI calls: 0; external textbook transmission: 0; budget reservations: 0.


## General diagram-label separation from prose

Root cause: the diagram is a stroked vector rectangle, not a raster image recognized by the previous image-only boundary check. Its labels were ordered by baseline among instruction lines. The experimental `scripts/figure_layout.py` classifies text using figure overlap, horizontal adjacency, distance and alignment to the dominant prose edge. Partial/conflicting overlap is retained as `AMBIGUOUS_FIGURE_TEXT`; no text is discarded. `scripts/diagnose-figure-layout.py` derives candidate vector rectangles from PDF geometry and runs the classifier offline without changing the existing reconstruction engine or review state. Classification uses no textbook vocabulary or page-specific coordinates.

Page 10: two candidate vector regions detected; the relevant diagram region is approximately `[57.2, 572.4, 254.6, 650.8]` PDF points. Five label lines were separated and retained with source IDs. Instruction 4's two lines are adjacent in the diagnostic prose order, followed by instructions 5 and 6. The diagnostic keeps full original PDF imagery authoritative. Figures and prose are independent structures; all source IDs and 86 combining marks are preserved. No figure labels were deleted.

| Figure label | Bounding box (PDF points) | Source IDs | Previous block |
|---|---|---|---|
| غطاء شريحة | 79.8, 578.7, 139.2, 604.3 | 2250, 2251, 2252, 2253, 2255, 2256, 2257, 2258, 2259 | block-9 |
| التنزيل | 212.8, 587.2, 241.2, 612.8 | 2283, 2284, 2285, 2286, 2287, 2288, 2289 | block-10 |
| ببطء | 214.5, 606.2, 236.5, 631.8 | 2484, 2485, 2486, 2487 | block-10 |
| غطاء ماء | 136.5, 611.9, 169.7, 632.2 | 2466, 2467, 2468, 2469, 2471, 2472, 2473 | block-10 |
| شريحة | 140.8, 624.7, 165.4, 644.9 | 2562, 2563, 2564, 2565, 2566 | block-12 |

Page 8 regression: PASS, exact diagnostic text and source-ID order unchanged; approved fingerprint remains `e4a24230abb511af099e3d5f532ba9049815600b4bc1e44d92debbd668060b28`. Page 9 regression: PASS, exact diagnostic text and source-ID order unchanged; approved fingerprint remains `54bdaa6549b9c96c7ac80db681f589e373c7121c488befe0c484951ba0a298a3`.

Pages 11–14 diagnostic: page 11 has three `AMBIGUOUS_FIGURE_TEXT` lines (8–10); no labels were silently moved. Pages 12–14 produced zero classified labels; this is a diagnostic observation, not a claim that those pages lack figure labels. No review candidates or decisions for pages 11–14 changed.

Page 10 promoted: NO. The existing review and approval path persists a single reviewed text string and has no reviewed figure-label structure; promoting the diagnostic prose alone would omit labels from the approved representation. A review-path adaptation that retains and fingerprints the separate figure-label records is still required before a safe promotion. The diagnostic result is available at `.ai-cache/figure-layout/page10-review.html`; it is not a saved human approval. Page 10 remains UNREVIEWED; page 8 and page 9 approvals unchanged; lesson UNREVIEWED; activationReady false; activeSourceCount 0. Page-specific production rules: NO.

Synthetic and page-10 tests pass. Lint, typecheck, curriculum check and build passed. The full unit suite initially exposed a stale page-9 unapproved assertion after the human approval; the test was corrected to accept the current valid review state and the rerun passed 151 tests. OpenAI calls: 0; external textbook transmissions: 0; budget reservations: 0.

## Page 11 structured figure-label and RTL reconstruction

- Ambiguous lines before: 3 (`line-8`, `line-9`, `line-10`). Each was a short text line centered below, and slightly overlapping the lower edge of, one of the three independent figure rectangles. The apparent overlap is caused by the vector image border/shadow being included in the PDF drawing bounds. Their source-ID sets, text, and bounding boxes remain in the structured candidate.
- Resolved as prose: 0. Resolved as figure labels: 3. Still ambiguous: 0. The geometry classifier now recognizes centered lower-edge labels within a bounded figure-relative distance, while a distant right-aligned section heading remains prose. It contains no Arabic-word rules or Page-11 coordinates.
- Figure labels separated: YES. The ordered candidate keeps the Question 7 and biological paragraph blocks separate from the three label records, then retains the activity heading, materials, and work steps as their own ordered block types.
- RTL paragraph reconstruction: PASS. The general block/line layout yields Question 7, subquestions, then the three visual biological-paragraph lines in their printed order; label records are not inserted into that prose stream.
- 46/46 marks preserved: YES. Stable grapheme identities remain the existing verified layer; the structured candidate emits all 844 valid source identities exactly once.
- Source coverage: missing: 0. duplicates: 0. unexpected character/identity mappings: 0.
- Page 11 structured fingerprint: `629b1212b291a1b71b162ec70a021cbd17be3766ff0966a17c783cc0ec44d2ce`. It covers schema version, physical page, ordered blocks, type, text, ordered source IDs, and label geometry/figure IDs.
- Page 10 regression: PASS. Its five labels remain separated, step 4 remains contiguous, and coverage is still missing: 0 / duplicates: 0. Its real human decision was already recorded by `محمد` before this Page-11 work; it was preserved without modification.
- Pages 8–9 approvals changed: NO. Their existing legacy candidate fingerprints and approval records remain valid.
- Page 11 promoted: YES, as a review-only `structured_v2` candidate. Page 11 approved: NO. Page 12–14 candidates and review states: unchanged.
- Lesson approval: UNREVIEWED. activationReady: false. activeSourceCount: 0.
- Grounding payload / Nuqta bundle: unchanged. OpenAI calls: 0. Terra calls: 0. Luna calls: 0. External textbook transmission: 0. Budget reservations: 0. Additional cost: $0.

Checks: focused structured/geometry regressions, `npm run lint`, `npm run typecheck`, full `npm test` (157 passing), `npm run curriculum:check`, and `npm run build` all passed.

## Page 12 review-candidate alignment

- Old review candidate: `reconstructed/pages.jsonl` with `reconstructed/page12-graphemes.json`; review fingerprint before promotion `7adb300e6f41074b81cd2bd12e25b51e02c0a69f12b697807341573d12bde85a`. `/dev/grounding` was loading this legacy candidate, whose text visibly fragments Arabic words and RTL order.
- General candidate: `.ai-cache/block-layout/page12-block-layout.json`, version `general-block-layout-experiment-v1`, text hash `1005dd62222abb1cf3aadbf84a9d60d62839b64a08b342c44d497cb15742ce28`; its source hash matches the verified Page-12 grapheme layer. It was reused as-is, not regenerated.
- Whole-page structural comparison against `.ai-cache/block-layout/page12-reference.png`: PASS. Question 8, its following paragraph, `نشاط (5)`, materials/tools, and work steps appear in the PDF's order. The 40× relation stays with the second work step; the step's continuation and step 3 remain in sequence. No obvious split/reversed/missing/duplicated text fragments were found.
- Page 12 is now projected as a review-only `structured_v2` candidate at `reconstructed/page12-structured-review.json`, structured fingerprint `d30a3b3c806de4c2dfb824c596d70c88acacb1ec7dc825eefa701e8ef0e3a039`. It contains 21 ordered visual-line blocks, separates activity/materials/work-step roles, and retains all 818 textual source IDs exactly once (missing 0, duplicates 0, unexpected mappings 0). The verified grapheme layer retains 37/37 combining marks, zero detached sequences, and zero ownership failures.
- Page 12 promoted: YES. Page 12 approved: NO.
- Focused structured-review tests: 5/5 PASS. `npm run lint`: PASS; `npm run typecheck`: PASS; `npm test`: 158/158 PASS. The existing Page-9 regression was narrowed so it still asserts Pages 13–14 remain on the raw path while Page 12 is now intentionally structured. Page 12 remains `UNREVIEWED`; no page or lesson approval was saved. Pages 8–11 candidate fingerprints and review states are unchanged. Lesson remains `UNREVIEWED`; `activationReady=false`; `activeSourceCount=0`.
- OpenAI/provider calls: 0. Textbook pages transmitted externally: 0. Budget reservations: 0.

## Page 13 review-candidate alignment

- Old review candidate: `reconstructed/pages.jsonl` plus `reconstructed/page13-graphemes.json`; its pre-promotion review fingerprint was `c1aafb480b01fb81d13450c45ea3a61230842939e7281479e173cef087ffcc85`. This was the fragmented legacy reconstruction, not the saved general block-layout result.
- General candidate: `.ai-cache/block-layout/page13-block-layout.json`, version `general-block-layout-experiment-v1`, source text hash `680b4692b7b7ce203480e03cdff2a5667bc5a64f743ca87a26232c229b5508df`; the source hash matches the page-13 grapheme layer. It was projected as-is, with no text or mark ownership edits.
- Whole-page visual/structural comparison against `.ai-cache/block-layout/page13-reference.png`: PASS. The question block, comparison prompt, electronic-microscope heading and paragraph, follow-up questions, research instruction, and closing paragraph remain in coherent order. No obvious split words, reversed fragments, missing/duplicated text, or broken line ordering were found. Page figures remain images; no prose was invented from them.
- The review loader now exposes `reconstructed/page13-structured-review.json` as `structured_v2`, with 23 ordered prose-line blocks and fingerprint `f0c1384e948637ddfd3cbb3bdf11fc0fe40fe9f26cbd20045cb9fff1662c4353`. Coverage is exact: 996 source IDs emitted once; missing 0, duplicates 0, unexpected 0. All 46 combining marks from the existing verified grapheme layer are retained. The persisted mark-owner map is unchanged; the separate strict no-ink diagnostic remains audit evidence, not a replacement mapping.
- Page 13 promoted: YES, review-only. Page 13 approved: NO; status remains `UNREVIEWED`. No approval or layout decision was created.
- Pages 8–12 state/fingerprints: unchanged by this task. Their current persisted review states were preserved. Lesson remains `UNREVIEWED`; `activationReady=false`; `activeSourceCount=0`.
- Focused structured-review and candidate-alignment tests: 7/7 PASS. OpenAI/provider calls: 0. Textbook pages transmitted externally: 0. Budget reservations: 0.

### Subsequent Page 12 state check

The current `/dev/grounding` selection (physical page 12 / printed page 8) loads the same `structured_v2` candidate and fingerprint above. The candidate still passes the visual/structural checks; Pages 8 and 9 fingerprints match the pre-check snapshot. The persisted review state is now `HUMAN_REVIEWED`/approved, reflecting a prior human decision; this pass did not create, change, or revoke it. Page 13 and Page 14 also load current `structured_v2` candidates; Page 14 remains `REVIEW_REQUIRED_AGAIN` with visual/layout review pending. Lesson approval remains `UNREVIEWED`, `activationReady=false`, and active source count is 0.

Validation: `npm run lint`, `npm run typecheck`, `npm test` (160/160), `npm run curriculum:check`, and `npm run build` passed. The Page 9 regression test now asserts that Page 14 has the structured review candidate; the Page 13 test reflects its existing saved human decision. OpenAI calls: 0.
