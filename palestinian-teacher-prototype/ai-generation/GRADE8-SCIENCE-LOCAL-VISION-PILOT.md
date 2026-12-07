# Grade 8 Science local vision pilot

## Machine and setup

| Check | Result |
| --- | --- |
| Computer | MacBook Air `Mac14,2`, Apple M2, 8 GB unified memory |
| Available disk at initial check | 4.9 GiB on the macOS Data volume |
| Available disk after local preflight | 4.7 GiB after the health probe and 3.8 GiB after regression testing. No Ollama or model installation took place. |
| Ollama | CLI unavailable. No installation in the standard locations, no local model directory, and no service listening on TCP 11434. The explicit page-reading probe returned `ollama_unreachable`. |
| Model run | None |
| First candidate | Official `qwen3-vl:4b`, 3.3 GB download, requires Ollama 0.12.7 or newer |
| Larger candidate | Official `qwen3-vl:8b`, 6.2 GB download. This Mac has less than the requested 16 GB threshold for trying this model first. |

The 4B weights alone would leave about 0.7 GiB at the final measurement. Allow at least 8.1 GiB free after installing Ollama and before pulling the weights to retain the required 5 GiB floor. The preferred 8 GiB reserve needs at least 11.1 GiB before the pull. Those figures exclude temporary installer files. The inspected standard user caches totaled far less than the shortfall. No caches, installed simulator runtimes, curricular materials or teacher artifacts were removed.

Model sizes, vision capability and minimum version come from the [official Qwen3-VL listing](https://ollama.com/library/qwen3-vl).

## What was verified

The Ollama adapter is opt-in and development-only. It connects directly to IPv4 loopback, disables redirects, rejects cloud names and remote model metadata, and checks version, installation and vision capability before sending images. The existing canonical resolver, teacher authorization, source citation and marks validators, single repair attempt, editor and SQLite provenance are reused. All 76 unit/integration tests and 21 mock-only Playwright tests passed, along with lint, typecheck, the curriculum check and the production build. The standard test commands do not download or start a model. The local request log can record render, model load, model generation and total times, counts, and schema/repair outcomes.

Edition `ps-edition-af90ad4f440bab1d9789`, Grade 8 Science, Semester 1.

| Test | Physical pages | Expected result | Actual local-model result |
| --- | --- | --- | --- |
| Semantic page reading | Defaults 8, 12, 50, 100. The probe can select up to four pages within the three pilot spans. | Arabic headings, terms, facts, numbers, notation and visible tables/figures | Blocked at health check before page rendering or inference |
| Worksheet | 8–14 | 10 questions, fixture configuration totals 13 marks | No output. Schema validation and factual/answer audit pending. |
| Selected-lessons exam | 8–14 and 50–52 | 14 questions, 20 marks | No output. Schema validation and factual/answer audit pending. |
| Lesson preparation | 96–100 | Existing lesson-plan schema, 45 minutes | No output. Schema validation and quality audit pending. |

No model output exists to audit for Arabic grammar, naturalness, age fit, terminology, clarity or instruction wording. Scientific facts, notation, units, figures, tables, source-to-claim accuracy and answer correctness are unmeasured. No reconstructed-text-plus-visual versus visual-only trial ran. Model loading, inference time, memory pressure and swap during inference are unmeasured. **Textbook data transmitted externally was zero, and external API cost was zero.** The edition retains `unverified_for_commercial_ai_use`.

## Resume the pilot

Once disk capacity permits, install supported Ollama and pull the official 4B weights. Run the inference daemon on loopback with cloud disabled, ideally with network disconnected after the pull for the pilot. The following is for the Ollama daemon process, following the [Ollama local-only setup](https://docs.ollama.com/faq#how-do-i-disable-ollamas-cloud-features).

```sh
OLLAMA_NO_CLOUD=1 OLLAMA_HOST=127.0.0.1:11434 ollama serve
```

Run the semantic reading probe before generating teaching resources. It saves private JSON observations under the ignored `.ai-cache` directory and removes the temporary page images. Compare the observations against the actual pages. Include at least one confirmed table, one figure and one notation example within the pilot spans. Use the page override if the default sample misses one.

```sh
AI_PROVIDER=ollama ALLOW_VISUAL_AI_GROUNDING=true npm run test:ai-local
```

If semantic comprehension is acceptable, start the local application with the same provider settings. A signed-in local developer can check `/api/dev/grounding/local-status` for provider, model, version, execution and the last saved grounding mode.

```sh
AI_PROVIDER=ollama ALLOW_VISUAL_AI_GROUNDING=true npm run dev:local
```

From My Books run the Worksheet for المجاهر first, then the selected-lessons Exam for المجاهر and طاقة الحركة, then the 45-minute Lesson Preparation for الرصد الجوي. For each question record its ID, cited pages, actual supporting pages, support classification and an independent assessment of its answer. Score each requested Arabic dimension from 1 to 5. Confirm notation and visual references against the PDF. Accept only when every resource is valid and there are zero unsupported accepted questions and zero incorrect accepted answers.

LOCAL GRADE 8 VISION AI PILOT HAS BLOCKERS
