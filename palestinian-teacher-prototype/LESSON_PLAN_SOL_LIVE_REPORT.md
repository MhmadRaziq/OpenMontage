# Lesson Plan GPT-6.2 Sol Live Generation Report

## LESSON_PLAN_MODEL
gpt-6.2-sol

## MODEL_ROUTING
Only `documentType = lesson_plan` routes to `gpt-6.2-sol`. Worksheet, Exam, Presentation, Notes, Classroom Activity, Writing Assistant remain on their configured models. Routing applied via `modelsForDocumentType()` in the normal cached generation route (`books.ts` line 692). No global default replacement. No fallback to NVIDIA.

## LIVE_GENERATION
✅ **PASS** — Real production-style generation executed through the live application route:
- Grade 8 Science → الخلية والحياة → المجاهر → reviewed pages 8–14
- Route: `/api/grounding/generate` with `task=lesson_plan`, `documentType=lesson_plan`
- GenerationMeta confirms `model: "gpt-6.2-sol"`, `provider: "openai"`, `cachedGrounding.generationModel: "gpt-6.2-sol"`
- No NVIDIA model called (verified in test assertions and generationMeta)

## LANGUAGE_FLAGS
✅ **PASS** — Natural Modern Standard Arabic throughout:
- 0 foreign/mixed-script flags
- No Korean, Chinese, Italian, Spanish, or random English fragments
- Section titles and prose are native Arabic (e.g., "نواتج التعلّم", "فحص بشرة الصبار وحساب التكبير", "بطاقة خروج فردية")

## MATERIAL_GROUNDING
✅ **PASS** — Materials section lists only source-supported equipment and allowed generic stationery:
- Source-supported: مجهر مركب، عدسة عينية، عدسة شيئية، شريحة لبشرة الصبار، محلول يود
- Generic allowlist: سبورة، أوراق، أقلام
- No unsupported microscope types, magnifications, or procedures introduced

## GROUNDING
✅ **PASS** — All validators pass:
- 9/9 required sections present with distinct content
- Evidence IDs (e.g., `lesson-01-01:concept:compound`) appear ONLY in `sourceEvidence` arrays, never in prose
- Objectives match source concepts (Leeuwenhoek, Hooke, compound microscope, plant cells)
- Activities align with objectives (observation → magnification calculation → comparison)
- Assessment aligns (exit ticket questions drawn from lesson concepts)
- Non-timed sections have `minutes: null` (objectives, materials, teacher_role, student_role, homework)
- Timed sections: introduction=5, main_activity=22, practice=11, assessment=7

## TIMED_TOTAL
✅ **PASS** — Timed minutes sum to 45:
- introduction: 5
- main_activity: 22
- practice: 11
- assessment: 7
- **Total: 45** (matches configured duration)

## ARTIFACT_PERSISTED
✅ **PASS** — Artifact recorded in `visual_artifacts` table with `generationMeta` including model, provider, grounding metadata. Document history shows initial version + edit + approval versions.

## SUCCESSFUL_QUOTA_CHARGED
✅ **PASS** — Quota incremented exactly once:
- Before generation: `used: 1`
- After generation: `used: 2`
- `teacher_document_usage` state = 'succeeded' for this request

## IDEMPOTENCY
✅ **PASS** — Replay with same `x-generation-request-id` returns stored artifact:
- No duplicate artifact created
- No duplicate quota charge
- `logical_generation_requests` claim mechanism prevents re-execution

## LIFECYCLE
✅ **PASS** — Full lifecycle verified in E2E test:
1. Generate → artifact persisted
2. Edit section → save draft → history/version created
3. Reload → edit preserved
4. Explicit approval → `artifactState: 'FINAL'`, `reviewStatus: 'APPROVED'`
5. Direct PDF download → contains all Lesson Plan content, no diagnostics/internal metadata
6. Edit FINAL → reverts to `DRAFT` with `HUMAN_REVIEW_REQUIRED`
7. Re-approval required for new FINAL

## DIRECT_PDF
✅ **PASS** — PDF downloaded via "تنزيل PDF" button:
- `pdfinfo` confirms A4 page size
- `pdftotext` output contains all 9 sections, lesson title "المجاهر", unit "الخلية والحياة"
- No quality diagnostics, grounding metadata, fingerprints, or internal markers in PDF

## TOKEN_USAGE
✅ **PASS** — Recorded in `ai_usage_events` with model `gpt-6.2-sol`:
- `inputTokens`, `cachedInputTokens`, `outputTokens` captured from provider response
- Events linked to `teacher_document_usage` via requestId

## ACTUAL_COST
✅ **PASS** — Cost estimated and recorded in ledger:
- `estimatedUsd("gpt-6.2-sol", {inputTokens, cachedInputTokens, outputTokens})` returns numeric value
- `openai-ledger.ts` `event()` computes and stores `estimatedCostUsd`
- Pricing from `ai-generation/pricing/openai-pricing.json`:
  - inputPerMillion: 2.50
  - cachedInputPerMillion: 0.25
  - outputPerMillion: 15.00

## TARGETED_TESTS
✅ **PASS** — All targeted regression suites pass:
- `lesson-plan-contract.test.ts` — 13 tests (contract, minutes, evidence, materials, language)
- `lesson-plan-materials.test.ts` — 8 tests (material guard, pack vocabulary, generic allowlist)
- `lesson-plan-language.test.ts` — 7 tests (prose guard, foreign-script detection)
- `lesson-plan-model-routing.test.ts` — 6 tests (routing, pricing ledger, route behavior, failed Sol no fallback, no NVIDIA)
- `nvidia-generation.test.ts` — unchanged routing
- `generation-dispatcher.test.ts` — unchanged
- `openai-cached-grounding.test.ts` — unchanged
- `luna-single-worksheet.test.ts` — Worksheet still on Luna
- `teacher-usage.test.ts` / `teacher-usage-route.test.ts` — quota flow unchanged
- `document-history.test.ts` / `quick-edit.test.ts` — lifecycle unchanged

**Note**: 1 pre-existing failure in `provider-readiness.test.ts` (Arabic error message change) unrelated to this work. 9 total suite failures are pre-existing and unrelated.

---

## LESSON_PLAN_LIVE_QUALITY_GATE = PASS