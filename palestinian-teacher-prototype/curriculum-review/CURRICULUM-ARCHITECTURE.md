# Curriculum architecture

## Catalog and sources

The normalized Arabic catalog lives in [catalog.json](../content/palestine/catalog.json). It models Grade → Subject → Semester → BookEdition → Unit → Lesson. The frontend projects these records into the existing Book and lesson selector controls. Unit and lesson records have edition-specific identities. A lesson determines its edition through its unit. Books can browse individual editions, and the wizard infers the edition from the chosen unit. Retired editions remain in the data for historical references.

Each lesson can have multiple source spans. A manifest entry maps a UTF-8 text file to a lesson, edition, source type, page range and review decision. It records the source title, optional URL and import time. The importer hashes the original bytes and produces a private text dataset and a separate metadata index for the teacher-facing bundle. The browser index and artifact snapshots carry page references and provenance. The lesson inspector serves the exact cleaned source only over the local development server.

## Approved-source handoff

1. Extend the structured catalog with a versioned edition and its ordered units and lessons.
2. Put the approved source spans beneath an appropriate `content/palestine/grade-NN/subject/semester-NN/sources/` directory. Supply one UTF-8 text file per span and a sibling `manifest.json`. The pilot manifest provides an example.
3. If the authorized input is a PDF, extract the explicitly mapped pages to text outside the importer and compare the result to the source pages. The importer accepts structured text exports, with optional form-feed page separators.
4. Configure exact header, footer and page-number lines per span if needed. Optional wrapping cleanup joins limited Arabic prose. Equations, numbered exercises and Arabic punctuation are preserved.
5. Run `npm run curriculum:import` and `npm run curriculum:check`. Inspect each span and verify page boundaries. Record the review decision in the manifest.

A checked-in edition fingerprint protects catalog topology and source content. Keep old records and spans when adding revised material, assign new edition, unit, lesson and span IDs, and retire the previous edition when appropriate. Edition and source review status may change independently of content. Historical artifacts retain their original labels and source metadata. Existing local artifacts created before Phase 3A keep their original snapshots without retroactive provenance.

## Local preview

Run `VITE_GENERATION_MODE=mock npm run dev` and open `/dev/curriculum` or `/dev/generation-preview` on the printed loopback URL. The preview uses the adapter's pure payload builder with default tool configuration, optional instructions and explicit exam lessons. The local preview returns a mock result summary. The production frontend excludes both developer views and private text. The size heuristic includes instructions, serialized context and schema. It warns above 8,000 estimated input tokens and leaves all text intact.
