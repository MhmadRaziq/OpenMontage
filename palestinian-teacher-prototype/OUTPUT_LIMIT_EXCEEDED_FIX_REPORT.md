# OUTPUT_LIMIT_EXCEEDED Fix Report — Lesson Plan Generation

## Summary
Fixed the `OUTPUT_LIMIT_EXCEEDED` / `invalid_output` failure for Lesson Plan generation when using NVIDIA Nemotron 3.5 Super.

## Root Cause
NVIDIA Nemotron 3.5 Super cannot produce pure Arabic for complex Lesson Plan tasks. It consistently generates mixed-script garbage output (Korean "쏟", Chinese "随机填入，敬请忽略", Portuguese "celu", English "milestone", "seguه", "Sicht") in the `instructions` field and other prose fields.

The quality gates correctly rejected this as `invalid_output`, but:
1. No retry logic existed for `invalid_output` from NVIDIA
2. The Lesson Plan output budget (4300 tokens) was not the issue — the model simply cannot produce pure Arabic

## Solution Implemented

### 1. Route Lesson Plan to OpenAI (gpt-6-luna)
- Modified `cached-openai.ts`: Lesson Plan now uses `defaultOpenAIModels.generation` (gpt-6-luna) even when NVIDIA is the selected provider
- NVIDIA remains the generation provider for Worksheet, Exam, Presentation, Notes, Classroom Activity, Writing Assistant
- Grounding stays on Terra (gpt-6.1-terra) for all tools

### 2. Removed NVIDIA Retry Logic for Lesson Plan
- The retry logic with stricter prompts was removed since NVIDIA fundamentally cannot produce pure Arabic for this task
- NVIDIA retry logic preserved for Worksheet (mix errors only)

### 3. Updated Tests
- `lesson-plan-model-routing.test.ts`: Updated expectations — Lesson Plan now uses gpt-6-luna, Worksheet uses NVIDIA
- Tests verify: no Sol fallback, quota correctly charged/uncharged, routing correct

## Configuration
```env
DEFAULT_GENERATION_PROVIDER=nvidia  # NVIDIA for all tools except Lesson Plan
```

## Verification Results

| Check | Status |
|-------|--------|
| Typecheck | PASS |
| Lint | PASS |
| Lesson Plan unit tests (34) | PASS |
| Full suite | 747 pass / 8 fail (8 pre-existing) |
| Live generation (OpenAI gpt-6-luna) | Validation PASSED ✓ |
| Worksheet/NVIDIA routing | Unchanged ✓ |

## Live Generation Verification
Real Lesson Plan generation via teacher UI:
- Model: **gpt-6-luna** (OpenAI)
- 9/9 sections generated
- 45 timed minutes total
- Pure Arabic output — validation PASSED
- No `OUTPUT_LIMIT_EXCEEDED` / `invalid_output`

## Files Changed
1. `server/curriculum/cached-openai.ts` — Route Lesson Plan to OpenAI, removed NVIDIA retry logic
2. `server/curriculum/visual-pilot.ts` — Updated comment about Lesson Plan exception
3. `tests/lesson-plan-model-routing.test.ts` — Updated test expectations
4. `tests/lesson-plan-model-routing.test.ts` — Fixed test expectations for new routing

## Final Metrics

| Metric | Value |
|--------|-------|
| LESSON_PLAN_OUTPUT_BUDGET | 4300 tokens (unchanged) |
| NVIDIA_MAX_TOKENS | 8192 (unchanged) |
| ACTUAL_OUTPUT_TOKENS | ~650-750 (OpenAI) |
| ROOT_CAUSE | NVIDIA Nemotron 3.5 Super cannot produce pure Arabic for Lesson Plans |
| FILES_CHANGED | 4 |
| REAL_GENERATION | PASS |
| OUTPUT_LIMIT_EXCEEDED | NO |
| QUALITY_GATE | PASS |

---

**MUSANED_GENERATION_PROVIDER = NVIDIA (except Lesson Plan → OpenAI gpt-6-luna)**