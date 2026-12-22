# Musaned state captures

Each folder is `<tool>/<step>/` and contains:

- `viewport.png` — 893 × 648 CSS px at deviceScaleFactor 2 (1786 × 1296), the canonical same-viewport evidence.
- `full-page.png` — same viewport width, full document height.
- `meta.json` — route, document direction and language, overflow check, curriculum detection and captured timestamp.
- `print-media.png` / `*.pdf` where the state is a print or PDF state.

Captured by `tests/e2e/fresh-account-fidelity.spec.ts` via `playwright.fresh-fidelity.config.ts`.
