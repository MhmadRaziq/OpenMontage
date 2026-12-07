# Smart History V1 — edit signal audit

Date: 2026-12-02 (Asia/Hebron). Scope: audit and extraction regression tests only. No preference memory, aggregation service, automatic defaults, provider requests, migrations, or production behavior changes are introduced.

## Evidence and limits

Inspected:

- [`documentDiff`, `appendVersion`, `createHistory`, `duplicateHistory`](../../src/lib/document-history.ts).
- [Persisted snapshot/diff schema](../../db/migrations/005_document_history.sql) and [owner-scoped version/save/backfill behavior](../../server/local/visual-artifacts.ts).
- [Existing history fixtures and migration/restore tests](../../tests/document-history.test.ts), including nested Worksheet V2.1 items and mock worksheet/exam/lesson-plan documents.
- The configured local artifact database, opened with SQLite `readOnly: true`. At audit time: **0 versioned documents, 0 saved version rows, 0 captured persisted edit signals**. Browser-local histories are separate and are not represented by that database count. No histories were backfilled or modified by this audit.

The reliability claims below describe extraction behavior demonstrated with synthetic fixtures, not observed teacher preferences. Repetition thresholds are conservative initial policy proposals, not empirically calibrated probabilities. There is insufficient real final-document data to infer any teacher preference now.

The offline [audit helper](edit-signal-audit.ts) exercises conservative classification and one-final-snapshot selection. It is referenced only by tests, not the application. It does not count repeated behavior across documents, create preferences, read databases, or write state. `preferenceCandidate=true` means an observation may enter a future reviewed analysis; it does not mean that a preference has been established.

## Eligible evidence and counting rules

1. Verify authenticated teacher ownership outside the snapshot. SQLite `owner` or the signed-in browser storage namespace supplies identity; a document title, school name or copied source ID does not.
2. Partition observations by **teacher + document subtype + grade + subject + semester**. Keep worksheet, monthly exam, other exam subtype, and lesson plan separate. Unknown/missing context stays out. Do not silently generalize across subjects, grades or teachers. Later explicit teacher consent could broaden scope; this audit does not.
3. Require the preserved AI baseline (`originalAvailable=true`, first version `GENERATED`) and the latest version explicitly saved as `FINAL`. `FINAL` indicates deliberate final-save intent, **not** source/evidence correctness or human educational approval.
4. Recompute baseline → latest-final diffs from snapshots and compare with the stored `fromOriginal` payload. Ignore corrupt/mismatched histories. Keep both raw diff streams for audit, but do not sum them: `fromPrevious` describes a transition and `fromOriginal` repeats surviving changes in later versions.
5. Count at most **one corroboration per attribute/category per independent document**, irrespective of save count, question count, number of changed marks, finalize clicks or timestamps. Multiple question deletions in one document may describe its magnitude, not several repetitions.
6. A later EDITED or RESTORED state supersedes an earlier FINAL for this conservative audit; hold the document until explicitly finalized again. A change reversed before final contributes zero. A restore that returns to the AI original yields no net preference evidence.
7. Duplicates are correlated lineage, not new independent documents. V1 audit excludes all `duplicateOf` histories. A future lineage resolver could attribute later genuinely new edits, but clones must never amplify evidence from their parent. Legacy snapshots without an independently available AI baseline are excluded; do not relabel them AI originals.
8. Before promoting any observation, validate the final document's structure, marks, source/evidence integrity and relevant rendering constraints. Broken documents, stale sources, unfinished answer review or unsupported factual changes remain quality-review items. Smart History save/finalize does not itself run all those validators.
9. Do not infer preference intent from a correctness repair. An invalid generated question deleted once, a repaired answer, or marks changed to fix an inconsistent total does not establish preferred content, difficulty or scoring.
10. One accidental edit never establishes a preference. Promotion should be a reviewable suggestion only after the thresholds below, with conflicting observations visible. Weak patterns additionally require teacher confirmation. No automatic learning or application is implemented here.

## Signal inventory

Confidence describes how directly the saved fields reveal **what changed**. It does not measure confidence that the teacher wants that change in every future document.

| Captured or derived signal | Class / confidence | Meaning | Count only when | Ignore or hold when | Minimum independent finalized documents before a preference proposal |
|---|---|---|---|---|---|
| `question_count_changed` at `questions.length` | STRONG / HIGH extraction, MEDIUM intent | Change in top-level question/group count | Actual assessed-item count unit is known, final count is valid, and the same target/direction survives finalization across comparable documents | Activity groups mistaken for individual questions; deleted bad item; incidental edit followed by undo; broken structure | 3, at least 2 lessons and 2 calendar days |
| `question_type_changed` (`type`, `questionType`) | STRONG / HIGH extraction | Explicit replacement of a question category | Both values are existing known categories in the same taxonomy, with consistent change in type distribution and valid answers/marks | Metadata first appearing rather than changing; duplicate canonical/legacy type fields; type inferred from prose; same edit counted in both namespaces | 3, at least 2 lessons and 2 days |
| `difficulty_changed` | STRONG / MEDIUM | Explicit difficulty-label change | A deliberate known label change survives finalization and recurs consistently | Difficulty inferred from shorter wording; new/default label only; invalid labels; mixed grading contexts | 3, at least 2 lessons and 2 days |
| `marks_changed` on `target`, question marks, nested item marks | STRONG / HIGH extraction | Changed total or mark allocation | Final totals reconcile and the same allocation/scale change recurs in the same assessment context | Repairing a wrong sum; temporary mismatch; double-counting total, parent and child as separate evidence; unrelated exam scales | 3, at least 2 lessons and 2 days |
| `answer_key_changed` on answer/rubric, including nested items | STRONG / HIGH as a **quality-correction signal** | Teacher changed an expected answer or marking guidance | Retain for content QA; only a separately identified and teacher-confirmed reusable rubric-format convention could become a preference candidate | Never learn that a particular answer is universally preferred; unsupported corrections; factual disagreement; punctuation-only key changes | **Never** for factual answers. A reviewed rubric-format convention would require 5 documents, 3 lessons, 2 days and teacher confirmation; raw answer/rubric diffs alone cannot establish it |
| `section_order_changed` | STRONG / HIGH extraction | A pure permutation of the same sections | IDs are unique, membership is unchanged, and section roles can be mapped to stable pedagogical roles across documents | Section addition/deletion masquerading as order; regeneration with new IDs; sorting accidental; opaque IDs without a role mapping | 3, at least 2 lessons and 2 days |
| `question_added`, `question_deleted`, nested item add/remove | STRONG / MEDIUM potential; **single event is not a pattern** | Teacher changed assessed content membership | Same stable type/section-role addition or removal recurs and is not merely correction of defective generated content | Counting individual deleted questions as independent repetitions; matching random question IDs across documents; unsupported or malformed added items | 4, at least 3 lessons and 2 days; require intent/quality review |
| `section_deleted` | STRONG / MEDIUM potential | Removal of a lesson-plan/document component | Same known component role is deliberately omitted in comparable, valid final documents | Deleting required sections; opaque IDs; fixing invalid generation; unexplained bulk deletion | 4, at least 3 lessons and 2 days; require role mapping and review |
| `wording_changed` on prompt/label/visual caption | WEAK / LOW preference confidence | Local wording or readability correction | A specific deterministic convention can be described, reviewed and repeatedly observed | Arbitrary rewritten text; inferred difficulty/style from wording alone; caption fact changes; single local clarification | 5, at least 3 lessons and 2 days, plus teacher confirmation |
| `wording_changed` on expression/options/comparison | WEAK / LOW; excluded from automatic preference candidates | May change mathematical meaning, MCQ answer position or factual comparison | Content QA can examine the actual before/after values | Do not learn preferred equations, answers, distractor positions or factual comparison values from these raw edits | Never directly; a separately reviewed non-factual convention would need its own explicit rule |
| `wording_changed` on `.items` container | IGNORED as a separate observation | Broad array-level report of nested edits | Use leaf item events/fields instead | Same marks, answers or additions already present as nested events; no stable leaf identity | Never count the container event. Item-only reordering is currently a held structural/layout case, not a strong extracted order signal |
| `wording_changed` on `activitySectionId` | IGNORED | Internal grouping identifier changed | Keep for audit/debugging | IDs are document-local and do not establish a pedagogical preference | Never directly |
| `question_order_changed` | WEAK / LOW intent | Changed sequence of existing questions | Pure permutation, with known stable roles and repeated intentional ordering | Membership changed; new/deleted question IDs automatically changed array order; random shuffle | 5, at least 3 lessons and 2 days, plus confirmation |
| `section_changed` | WEAK / LOW; broad container signal | Section title/text/minutes/question references changed | Review individual changed fields and suppress overlapping child signals before counting | Treating the whole object as a single inferred teaching style; generic text, timing or reference edits without intent | 5 for a reviewed convention; do not promote raw whole-section objects |
| `formatting_changed` on title/instructions/approach/duration | WEAK / LOW; kind name is broader than formatting | Document wording, teaching approach or timing can change under this generic label | Classify by **path and value**, then require a clear repeated intentional convention | Assuming every event is visual formatting; title customization; one lesson's timing; teaching intent inferred from arbitrary text | 5, at least 3 lessons and 2 days, plus confirmation |
| `formatting_changed` on `printSettings.fontSize/pageBreaks` | WEAK / LOW intent | Explicit presentation/print-layout data changed | Same deliberate non-content setting recurs on the same output/profile context | One-off page fit, browser/viewport differences, copying defaults, paper size changes, incidental wrapping | 5, at least 3 lessons and 2 days, plus confirmation |
| Answer visibility / `printSettings.showAnswers` | IGNORED for automatic defaults | Choice affects teacher/student copy privacy | Retain as an explicit per-document/per-print action | Never silently expose an answer key because previous teacher copies showed answers | Never automatically; remain an explicit action |
| School name | IGNORED | Personal/institutional header field changed | Preserve current document metadata | Do not learn school strings as a content/style preference | Never |
| Whitespace / punctuation-only changes | IGNORED for preference evidence | Often cleanup or incidental layout | Retain exact text in history for fidelity and QA | Never let repeated noisy saves build a preference. Mathematical punctuation, decimals, negative signs and Arabic marks must not be globally stripped or rewritten | Never from raw noise; a separately explicit punctuation convention requires review and 5 independent documents |
| Timestamps, IDs, bookmark state, save/finalize/restore clicks | IGNORED as preference signals | Administrative workflow | Preserve provenance and chronology | Not independent evidence of desired educational output; finalization is an eligibility gate, not a vote | Never |
| Unknown signal kind / malformed value | IGNORED | Extraction or future-schema case | Manual audit first | Never accept a new signal category by default | Never until explicitly audited |

## Critical extraction caveats

### Nested Worksheet V2.1 counts and marks

`questions.length` counts top-level entries. Some worksheets use activities/groups with `items`, so it is not necessarily the number of assessed subquestions. The existing extractor captures nested `question_added` / `question_deleted` and item marks/answer changes, but **does not emit a nested item-count scalar or an item-order signal**. Do not claim otherwise or train on activity count as question count. Before future memory promotion, define the counting unit from the document schema, and validate parent/child marks without summing them twice. The audit helper flags this boundary rather than inventing a new production extractor.

### Raw labels are not sufficient semantics

`formatting_changed` includes `title`, `instructions`, `schoolName`, `duration`, `approach` and the entire `printSettings` object. `wording_changed` includes arrays, mathematical expressions, options and comparison structures. Use path-sensitive review; never classify solely from `kind`.

The helper conservatively suppresses the entire `.items` container and answer-visibility print changes. These guards avoid false positives, but may withhold legitimate non-overlapping edits; they are intentionally conservative audit behavior, not claims of complete semantic extraction.

### Repetition and independence

Suggested initial threshold policy:

- Structural scalar/order preferences: **3 agreeing independent final documents / at least 2 distinct lessons / at least 2 calendar days**.
- Add/remove component/type patterns: **4 agreeing independent final documents / at least 3 lessons / at least 2 days**.
- Wording/format/rubric-format conventions: **5 agreeing independent final documents / at least 3 lessons / at least 2 days / explicit teacher confirmation**.
- For every category, require **at least 75% agreement** among eligible comparable opportunities in the same scope. Include unchanged eligible documents and contrary edits in the denominator; do not cherry-pick only documents with a change. Lack of a comparable opportunity is not a contrary vote.
- An agreeing document must express the same specific target or rule. “Deleted something” is not a consistent preference; “kept three short-answer items” is measurable. Wording intentions require an explicit reviewed rule, not semantic guessing or AI clustering.
- Count one root document, not every save, item or duplicated descendant. Multiple changes in one document are correlated. Use original → latest final for the surviving decision; use transition history only to identify reversals, corrections and workflow.
- Scope by teacher, subtype, grade, subject and semester. Keep lesson IDs, book/PDF/GroundingPack identity as evidence context. Do not pool across source changes, models/templates or known generation defects without review; otherwise repeated repairs can look like preferences.
- Time windows, decay, contradictory-preference resolution and cross-scope generalization remain design work for the next phase. No thresholds are applied to production data in this pass.

## Validation

Existing fixture-backed tests exercise:

- Direct count/type/difficulty/marks/answer-key extraction and per-signal classification.
- Permutation-only section order; membership changes do not count as reorders.
- Wording, punctuation, whitespace and personal/header noise.
- One observation per final document despite multiple saves and repeated original diffs.
- Reversals and restores, drafts, unknown AI baselines, duplicate lineage, missing teacher identity.
- Teacher/subtype/grade/subject/semester isolation.
- Nested marks/answer/add/remove signals, overlapping container suppression and type-field deduplication.
- Tampered diff/snapshot mismatch rejection and audit input immutability.

Commands: `node --experimental-strip-types --test tests/edit-signal-audit.test.ts tests/document-history.test.ts`, `npm run lint`, `npm run typecheck`.

Results: **22/22 focused tests PASS** (14 audit cases and 8 existing history cases), lint PASS, typecheck PASS. No provider calls; no production history/state changed.

## Readiness decision

**YES — ready to design Teacher Preference Memory V1 with the gates and provisional thresholds above.** This is not permission to implement it in this pass, not an assertion of empirically learned preferences, and not a claim that raw diffs are safe to learn from without filtering. Actual promotion must wait for real independent, validated final-document evidence. Factual answer corrections and answer visibility remain outside automatic preference defaults.

## Teacher Preference Memory V1 implementation — 2026-12-03

The next phase is now implemented separately in `src/lib/teacher-preferences.ts`, `server/local/teacher-preferences.ts` and migration `006_teacher_preferences.sql`. The original 3/4/5-document, 2/3-lesson, two-day and 75% gates remain enforced. The deterministic audit helper has been promoted unchanged to `src/lib/edit-signal-audit.ts`; this directory's entrypoint re-exports it for audit/test compatibility.

Implementation boundaries:

- Rebuild evidence from each owner's independent current FINAL histories. All histories containing a restore are conservatively excluded. Exclude duplicate lineage, unknown AI baselines, unsaved drafts, malformed marks/structure, altered source metadata and answer/notation correction documents. Factual answers are never preference values.
- Unchanged eligible documents whose original setting differs from a candidate remain in its denominator. A document already generated with that exact personalized setting, then accepted unchanged, has no comparable opportunity to request that setting: it creates no new vote and does not create a self-reinforcement/decay loop. Contrary edits still count.
- Scope is teacher + subtype + grade + subject + semester. Different source/model/template contexts are not pooled. Broader teacher defaults retain subtype and are created only by explicit teacher action; never silently infer cross-grade/subject consent. Disabled/deleted exact-scope records mask fallback, and tombstones are retained privately so deletion cannot be undone by relearning.
- Weak suggestions are limited to explicit supported duration/teaching-method fields, require five documents/three lessons/two days/75% agreement, and stay inactive until confirmed. Arbitrary wording, punctuation, whitespace, factual answers and answer visibility are not learned. No automatic semantic clustering or provider call is used.
- Learn assessed-item count for nested worksheets; do not infer child question types or marks distributions from ambiguous wrapper categories. Flat supported type counts and uniform per-type marks map to existing Config rows. Repeated add/remove patterns record type/count behavior, never old question prose.
- Existing generation contracts are preserved. Learned values are merged into the existing Config fields before both mock and live UI submission. Explicit current fields win. Incompatible structural preferences are dropped instead of changing explicit totals or sending invalid settings. Section order is a bounded advisory instruction only when no explicit instruction overrides it; mandatory template/validator order remains authoritative.
- The settings panel can view evidence/confidence, disable/enable, delete, confirm an eligible weak suggestion, and explicitly approve use across subjects. No history, curriculum record, source approval, provider payload schema or model route is rewritten.

V1 verification: 61 focused history/audit/preference/request-contract tests passed; lint and typecheck passed. Four desktop/mobile browser regressions passed, including explicit overrides, confirmation, disable/delete persistence, refresh, and existing Smart History save/restore/duplicate behavior. Migration 006 was applied to both local profile and artifact databases after private backups; all pre-existing table rows were unchanged. The full suite reported 450 tests: 446 passed, two skipped, and two unrelated existing README print-guidance assertions failed (`worksheet-quality-v2` and `worksheet-renderer-polish`). No provider calls occurred.
