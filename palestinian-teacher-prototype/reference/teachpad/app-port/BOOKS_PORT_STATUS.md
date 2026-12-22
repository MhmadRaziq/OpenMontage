# Books source port — 2026-12-11

Status: source implementation connected; browser/visual verification pending. Not a claim of 100% visual parity.

## Actual source reused

- Library listing remains the captured TeachPad DOM/CSS through `SourceBooks` and `BookCards`.
- `OriginalBookDetails` is the mechanically extracted `R` function and `E` chapter tool registry from source chunk `0015.js`.
- `OriginalBookReader` is the mechanically extracted `ElifTextbookViewer` function from `0011.js`.
- Original reader CSS, page-turn keyframes, 440 ms timing and Web Audio synthesis are retained. Existing scoped original app styles already contain the detail utility rules; no approximation stylesheet was added.
- Source files and hashes: `books-source-manifest.json`. Regenerate with `node scripts/extract-teachpad-books.mjs`.

## Palestinian bindings and required adaptations

- Arabic text nodes, RTL directional overrides and local original asset paths. Localization/content-slot CSS: 8 lines.
- Authenticated local cover/page endpoints replace foreign image/data access. Original query functions do not execute. No TeachPad authentication/backend/payment calls run.
- Reader content is the original PDF page image, not TeachPad's processed Markdown. Its own printed title/margins are retained; the source reader sheet's additional content padding is removed for this slot.
- Whole-book preview and chapter preview are separate identities. Saved page positions include the canonical book ID. Existing `?page=N` links remain supported.
- Exact lesson IDs, unit IDs, assignment and edition coordinates pass to the existing creation flow. Duplicate titles cannot select another lesson.
- The original Notes tool slot binds the existing Palestinian exam tool. Worksheet and lesson-plan slots bind their existing canonical tools. Presentations and activities remain explicitly unavailable; this port does not implement their generation engines.
- Opening a chapter requires its actual start AND end page. The existing details endpoint now additively exposes known `endPage` from the authoritative outline. Missing bounds produce an explicit unavailable state; they do not become inferred chapter content.
- Modal focus/Escape handling, scroll lock and portal placement keep the full-screen source reader outside transformed app ancestors.
- Missing cover responses now display a contained placeholder, rather than page-reader failure/retry markup overlapping the cover badges. Transient cover failures remain retryable. No source review/grounding status was invented.
- Duplicate curriculum board tab and English count/search-hint binding corrected.

## Evidence

- `npm run typecheck`: PASS.
- `npm run lint`: PASS.
- Vite production bundle: PASS (temporary output `/tmp/musanid-books-port-build`; existing chunk-size warnings).
- `node --experimental-strip-types --test tests/teachpad-books-flow.test.ts tests/teachpad-books-source.test.mjs tests/books-library.test.ts`: 10 PASS, 0 skipped.
- Tests cover actual source fingerprints/rendering, original reader animation/audio presence, PDF content binding, exact lesson/unit identity, missing/invalid page ranges, supported tool contracts and existing catalog/access tests.
- Existing Books E2E reader/outline assertions migrated to the source interface. Added mocked cover/detail/reader checks for 390/412/768/1440 and both themes. These browser tests are NOT yet executed.

## Blocking verification dependency

Automatic approval review previously rejected browser re-verification because its usage limit was reached, explicitly not because the action was unsafe. No bypass or renewed escalation was attempted. Browser interaction, computed layout, visual comparison and audible playback remain unverified. These must pass before claiming exact visual fidelity.

Home landing files were not edited. No DB migrations, source-content changes or provider calls. Provider calls: 0.
