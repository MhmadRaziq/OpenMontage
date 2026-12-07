# Generation context examples

These sanitized examples were built locally with default settings and the same payload builder the adapter uses. All three examples are Grade 7 Mathematics, semester 1, unit 2, edition `synthetic-math7-s1-u2-v1`. Page numbers are synthetic references. No provider request was made.

| Task | Selected lessons | Included source spans | Source characters | Estimated input tokens | Mock result |
| --- | --- | --- | ---: | ---: | --- |
| worksheet | جمع الأعداد النسبية | `pilot-span-1` (p. 24) | 426 | ~984 | `97151b63-c7d6-45c6-a96c-8a55f404ca2a` · 10 questions |
| exam | جمع الأعداد النسبية + طرح الأعداد النسبية | `pilot-span-1` (p. 24) + `pilot-span-2` (p. 25) | 686 | ~1254 | `e5f0ae60-1418-41fc-b8c9-72d103e8591f` · 14 questions |
| lesson_plan | ضرب الأعداد النسبية | `pilot-span-3` (p. 26) | 254 | ~937 | `c3f8b97a-6148-4ce2-93a9-484b21881b73` · 9 sections |

Mock IDs identify the results from this local run. The inspector generates transient preview artifacts, so these IDs are not resource URLs and new previews receive new IDs.

The preview shows system instructions, curriculum coordinates and labels, grouped spans with provenance and exact source text, teacher settings, and the strict output schema. Source text is omitted from this report. Open `/dev/generation-preview` and select the task and lesson IDs above to reproduce the input.
