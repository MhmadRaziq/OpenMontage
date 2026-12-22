# Current status

See [11 December continuation](CONTINUATION_2026-12-11.md) for the expanded section port, corrected capture provenance, current test evidence and remaining nested-state gaps. The original implementation notes below predate that continuation.

# Extracted TeachPad app port

The source is `reference/teachpad/live`. Public landing files are locked by SHA-256 in `landing-lock.json` and are not modified by this work.

## Implemented surfaces

- Authenticated shell: extracted dashboard header, desktop toolbar, rail, theme switch, avatar and mobile navigation.
- Dashboard: extracted plan banner, greeting, eight-layer aura/search, four statistics cards, recent documents and quick-access cards. Real account counts and document actions replace captured account data.
- Creation tools: extracted header/artwork and six original card frames/gradients. Our lesson plan, worksheet, exam, monthly exam, books and existing notes preview are bound to the existing app actions.
- Login: extracted two-panel frame, illustrations, gradients, heading, Google control, email/password field wrappers and submit control. Existing local credentials, registration toggle, Google fixture, OTP and onboarding logic are preserved.
- Assistant: extracted panel and welcome/composer markup with Arabic prompts. It remains the existing preview; no chat/model backend or voice/upload feature was added.

## Source handling

`npm run teachpad:app:extract` regenerates templates from captured HTML and mechanically scopes the captured CSS. `Source.tsx` performs HTML-to-React attribute conversion, source-asset URL repair, text localization and live action/data binding. It does not create an alternative generation engine.

Original CSS is retained under `public/teachpad-app` with hashes in `css-manifest.json`. The generated stylesheet changes selectors for app isolation; its declarations and keyframes must match the originals exactly. Captured elements are annotated so the source reset defeats legacy paragraph margins without erasing live generation controls. The 16px source root scale is restored within the app only. The old recreated `AppShell.css` is no longer imported in production.

The Arabic adapter contains directional corrections, existing-token aliases to source theme variables, authentication adaptation and print isolation. Artwork is not mirrored or converted. Brand imagery is the supplied مساند PNG.

The original Web Audio synthesis factory is extracted without changing its body or cue parameters; `sound-manifest.json` records its source and hash. No captured analytics, original authentication scripts or background job polling executes. The original `teachpad.sounds` opt-out is retained.

Captured animation timing/easing/keyframes are replayed directly, including the 44,000ms aura cycle and 700ms greeting. Rail and hover transitions come from original CSS. Reduced motion suppresses decorative motion. Theme changes apply before paint and use source light/dark variables.

## Product adaptations

Arabic, RTL, supplied branding, current teacher identity, current quota, document counts and Palestinian curriculum actions replace source content. The foreign WhatsApp contact is omitted. Workshops now has its original menu destination and an explicit information-only state. Existing curriculum resume/material blocks remain. Attachment/voice actions without an implemented backend stay disabled. Source navigation links map to actual app destinations; deep links to app views also resolve correctly.

Print keeps the existing approved-version/document renderer. Imported shell navigation is screen-only; draft/review/final behavior and stored documents are preserved. No migrations or generation-provider changes were made.

## Proven evidence

`npm run test:app-fidelity` originally executed nine browser tests; the continuation expands the suite. The initial checks were with a fixture account and mock generation:

1. Landing hashes unchanged; all generated CSS declarations match source.
2. Dashboard/tools at 390, 412, 768 and 1440 in light and dark; Arabic/RTL, no horizontal overflow, no page errors or provider requests.
3. Original 44s aura timing, rail expansion, sound opt-out and preference persistence.
4. Original login frame and existing Google fixture/onboarding flow.
5. Real creation navigation and Arabic assistant preview controls.
6. Direct comparison against the original captured HTML: all four dashboard cards have identical computed background, gradient, border, radius, shadow, padding, gap, width and height in both themes after transitions settle.
7. Mock worksheet creation reaches the canonical editor with save/approval controls; imported navigation is hidden in print.
8. Original 52px email field geometry, Western/Arabic digit OTP normalization and existing onboarding flow.
9. Expanded menu: source transparency, fixed icon position, 304px content clearance, no overlap and correct collapse, at 1024/1440 in both themes.

Screenshots for dashboard/tools at all four widths and both themes, plus mobile/desktop login, are in this directory. Typecheck, lint and Vite frontend build are also run. Real provider calls: **0**.

## Exactness boundary

The supplied live folder has full app captures for dashboard, tools, login and assistant. It has no full equivalent HTML capture for our Palestinian exam builder, curriculum selection, editor/review/final, account forms or books detail routes. Those functional screens retain their existing product implementation inside the extracted shell. No pixel-exact claim is made for uncaptured screens, translated text wrapping, backend-specific authentication states, account menus or unavailable features. Original CSS and measured card parity are proven; this is not a claim that every unrecorded TeachPad interaction has been reconstructed.
