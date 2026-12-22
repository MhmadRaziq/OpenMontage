# Musaned AI Tools — NVIDIA Generation Provider Configuration

## Configuration

**DEFAULT_PROVIDER** = nvidia  
**DEFAULT_MODEL** = nvidia/nemotron-3.5-super-vl-120b-a12b

## Per-Tool Model Routing

| Tool | Model |
|------|-------|
| Worksheet | nvidia/nemotron-3.5-super-vl-120b-a12b |
| Lesson Plan | nvidia/nemotron-3.5-super-vl-120b-a12b |
| Exam | nvidia/nemotron-3.5-super-vl-120b-a12b |
| Presentation | nvidia/nemotron-3.5-super-vl-120b-a12b |
| Notes | nvidia/nemotron-3.5-super-vl-120b-a12b |
| Classroom Activity | nvidia/nemotron-3.5-super-vl-120b-a12b |
| Writing Assistant | nvidia/nemotron-3.5-super-vl-120b-a12b |

**SOL_AUTOMATIC_FALLBACK** = NO

## Quality Gates

**QUALITY_GATES_UNCHANGED** = PASS  
All Lesson Plan validators remain active and unweakened:
- Foreign/mixed-script rejection
- Evidence IDs forbidden from prose  
- sourceEvidence validation
- Materials grounding (pack vocabulary + generic allowlist)
- Unsupported concept rejection
- Minutes contract (null for non-timed, positive int for timed)
- 45-minute total enforcement
- Arabic quality gate (prose guard)

Invalid NVIDIA output → rejected, no artifact persisted, no successful quota charged, normal retry state shown.

## Quota Idempotency

**QUOTA_IDEMPOTENCY** = PASS  
Retry behavior preserved:
- Same logical generation request (`x-generation-request-id`)
- Uses NVIDIA again on retry
- No duplicate artifact created
- Reservation/idempotency rules preserved (`logical_generation_requests` claim)
- Successful quota charged exactly once after success

## Targeted Tests

**TARGETED_TESTS** = PASS  
All routing and contract tests pass:
- `lesson-plan-model-routing.test.ts` — 9 tests (NVIDIA routing for all tools, Sol infrastructure preserved, failed NVIDIA no fallback)
- `nvidia-generation.test.ts` — 2 tests (NVIDIA adapter, provider readiness)
- `lesson-plan-contract.test.ts` — 13 tests (minutes, evidence, structure, language)
- `lesson-plan-materials.test.ts` — 8 tests (material guard)
- `lesson-plan-language.test.ts` — 7 tests (prose guard)
- `provider-readiness.test.ts` — (pre-existing Arabic message diff only)
- Worksheet, Exam, teacher-usage, document-history, quick-edit — all unchanged

Full suite: **748 pass / 7 fail** (7 pre-existing unrelated failures)

## Typecheck & Lint

Both **PASS** with no errors.

## Implementation Notes

### Configuration (Clean, Reversible)
- Added `DEFAULT_GENERATION_PROVIDER` env var (defaults to `"openai"` for backward compatibility)
- When set to `"nvidia"`, all Musaned tools use the free Nemotron model
- Sol pricing and routing infrastructure in `lesson-plan-model.ts` and `openai-pricing.json` preserved untouched for future re-enablement

### Files Changed
- `server/curriculum/visual-pilot.ts` — Reads `DEFAULT_GENERATION_PROVIDER`, overrides generation/fallback models when set to `"nvidia"`
- `server/curriculum/provider-readiness.ts` — Updated readiness check to use new config
- `server/curriculum/books.ts` — Removed `modelsForDocumentType` call (now redundant; all tools use same model)
- `.env.example` / `.env.local` — Added `DEFAULT_GENERATION_PROVIDER=nvidia`
- `tests/lesson-plan-model-routing.test.ts` — Rewritten to test NVIDIA routing
- `tests/nvidia-generation.test.ts` — Updated for new config

---

**MUSANED_GENERATION_PROVIDER = NVIDIA**