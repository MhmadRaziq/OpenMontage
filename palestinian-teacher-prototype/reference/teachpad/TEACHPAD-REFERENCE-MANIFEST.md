# Reference manifest

Priority: page-specific spec → runtime forensic evidence → tokens → extracted CSS → screenshots → older research. Paths below are relative to this document. No source images are copied into production. Confidence describes available reference coverage, not implementation quality. All live captures have metadata 1440×1000, DPR 1, English/LTR, taken 2026-12-01. No live mobile/tablet capture exists in this package.

## landing

Production route/state: `/ (alias /landing)`. Entry: `Landing.tsx`.
Canonical specification: BLOCKED — no dedicated current page specification.
Canonical reference: `live/landing-page/metadata.json` + `layout-summary.json` + `dom-snapshot.json` (runtime authority); screenshot `live/landing-page/viewport.png`.
Runtime capture: `live/landing-page/`.
CSS: `live/landing-page/stylesheets/` and `css-custom-properties.json`.
Assets: `TEACHPAD-ASSET-MAP.md`; substitutions required for proprietary imagery.
Secondary: `live/landing-page`, `TEACHPAD-RECONSTRUCTION-KIT.md`, `TEACHPAD-RTL-RECONSTRUCTION.md`.
Interaction: `live/landing-page/animations.json`, DOM states, extracted CSS; unobserved states UNKNOWN.
Mobile: UNKNOWN live geometry; Books older audit is partial. Tablet: UNKNOWN live geometry.
Confidence: HIGH.

## login

Production route/state: `/login`. Entry: `auth/AuthGate.tsx → Login`.
Canonical specification: BLOCKED — no dedicated current page specification.
Canonical reference: `live/login-page/metadata.json` + `layout-summary.json` + `dom-snapshot.json` (runtime authority); screenshot `live/login-page/viewport.png`.
Runtime capture: `live/login-page/`.
CSS: `live/login-page/stylesheets/` and `css-custom-properties.json`.
Assets: `TEACHPAD-ASSET-MAP.md`; substitutions required for proprietary imagery.
Secondary: `live/login-page`, `TEACHPAD-RECONSTRUCTION-KIT.md`, `TEACHPAD-RTL-RECONSTRUCTION.md`.
Interaction: `live/login-page/animations.json`, DOM states, extracted CSS; unobserved states UNKNOWN.
Mobile: UNKNOWN live geometry; Books older audit is partial. Tablet: UNKNOWN live geometry.
Confidence: HIGH.

## callback

Production route/state: `/auth/callback`. Entry: `auth/AuthGate.tsx`.
Canonical specification: BLOCKED — no dedicated current page specification.
Canonical reference: `live/login-page/metadata.json` + `layout-summary.json` + `dom-snapshot.json` (runtime authority); screenshot `live/login-page/viewport.png`.
Runtime capture: `live/login-page/`.
CSS: `live/login-page/stylesheets/` and `css-custom-properties.json`.
Assets: `TEACHPAD-ASSET-MAP.md`; substitutions required for proprietary imagery.
Secondary: `live/login-page`, `TEACHPAD-RECONSTRUCTION-KIT.md`, `TEACHPAD-RTL-RECONSTRUCTION.md`.
Interaction: `live/login-page/animations.json`, DOM states, extracted CSS; unobserved states UNKNOWN.
Mobile: UNKNOWN live geometry; Books older audit is partial. Tablet: UNKNOWN live geometry.
Confidence: LOW.

## onboarding

Production route/state: `/onboarding`. Entry: `auth/Onboarding.tsx`.
Canonical specification: BLOCKED — no dedicated current page specification.
Canonical reference: BLOCKED.
Runtime capture: route/text presence in `TEACHPAD-SCREEN-MAP.md`; not a full geometry capture.
CSS: shared shell only: `live/dashboard/stylesheets/`; page-specific selectors must be verified.
Assets: `TEACHPAD-ASSET-MAP.md`; substitutions required for proprietary imagery.
Secondary: `TEACHPAD-SCREEN-MAP.md`, `TEACHPAD-RECONSTRUCTION-KIT.md`, `TEACHPAD-RTL-RECONSTRUCTION.md`.
Interaction: partial in screen map; no exact timing guarantee.
Mobile: UNKNOWN live geometry; Books older audit is partial. Tablet: UNKNOWN live geometry.
Confidence: LOW.

## dashboard

Production route/state: `/app`. Entry: `main.tsx App + Shell.tsx`.
Canonical specification: `DASHBOARD-REBUILD-SPEC.md`.
Canonical reference: `live/dashboard/metadata.json` + `layout-summary.json` + `dom-snapshot.json` (runtime authority); screenshot `live/dashboard/viewport.png`.
Runtime capture: `live/dashboard/`.
CSS: `live/dashboard/stylesheets/` and `css-custom-properties.json`.
Assets: `TEACHPAD-ASSET-MAP.md`; substitutions required for proprietary imagery.
Secondary: `live/dashboard`, `TEACHPAD-RECONSTRUCTION-KIT.md`, `TEACHPAD-RTL-RECONSTRUCTION.md`.
Interaction: `live/dashboard/animations.json`, DOM states, extracted CSS; unobserved states UNKNOWN.
Mobile: UNKNOWN live geometry; Books older audit is partial. Tablet: UNKNOWN live geometry.
Confidence: HIGH.

## tools

Production route/state: `/app → tools state`. Entry: `Shell.tsx ToolCatalog`.
Pass02 evidence specification: `comparison/creation-tools/EVIDENCE-AND-IMPLEMENTATION.md`, derived from the canonical runtime capture; status PARTIAL.
Canonical reference: `live/ai-tools/metadata.json` + `layout-summary.json` + `dom-snapshot.json` (runtime authority); screenshot `live/ai-tools/viewport.png`.
Runtime capture: `live/ai-tools/`.
CSS: `live/ai-tools/stylesheets/` and `css-custom-properties.json`.
Assets: `TEACHPAD-ASSET-MAP.md`; substitutions required for proprietary imagery.
Secondary: `live/ai-tools`, `TEACHPAD-RECONSTRUCTION-KIT.md`, `TEACHPAD-RTL-RECONSTRUCTION.md`.
Interaction: `live/ai-tools/animations.json`, DOM states, extracted CSS; unobserved states UNKNOWN.
Mobile: UNKNOWN live geometry; Books older audit is partial. Tablet: UNKNOWN live geometry.
Confidence: HIGH.

## assistant

Production route/state: `/app → assistant state`. Entry: `Shell.tsx Assistant`.
Canonical specification: BLOCKED — no dedicated current page specification.
Canonical reference: `live/elif/metadata.json` + `layout-summary.json` + `dom-snapshot.json` (runtime authority); screenshot `live/elif/viewport.png`.
Runtime capture: `live/elif/`.
CSS: `live/elif/stylesheets/` and `css-custom-properties.json`.
Assets: `TEACHPAD-ASSET-MAP.md`; substitutions required for proprietary imagery.
Secondary: `live/elif`, `TEACHPAD-RECONSTRUCTION-KIT.md`, `TEACHPAD-RTL-RECONSTRUCTION.md`.
Interaction: `live/elif/animations.json`, DOM states, extracted CSS; unobserved states UNKNOWN.
Mobile: UNKNOWN live geometry; Books older audit is partial. Tablet: UNKNOWN live geometry.
Confidence: HIGH.

## books

Production route/state: `/app/books (alias /books)`. Entry: `BooksLibrary.tsx`.
Canonical specification: BLOCKED — no dedicated current page specification.
Canonical reference: BLOCKED for exact current geometry; only partial older evidence available.
Runtime capture: route/text presence in `TEACHPAD-SCREEN-MAP.md`; not a full geometry capture.
CSS: shared shell only: `live/dashboard/stylesheets/`; page-specific selectors must be verified.
Assets: `TEACHPAD-ASSET-MAP.md`; substitutions required for proprietary imagery.
Secondary: `../../design-reference/teachpad/TEACHPAD-BOOKS-AUDIT.md`, `TEACHPAD-RECONSTRUCTION-KIT.md`, `TEACHPAD-RTL-RECONSTRUCTION.md`.
Interaction: partial in screen map; no exact timing guarantee.
Mobile: UNKNOWN live geometry; Books older audit is partial. Tablet: UNKNOWN live geometry.
Confidence: MEDIUM.

## book-details

Production route/state: `/app/books/:assignmentId`. Entry: `BooksLibrary.tsx`.
Canonical specification: BLOCKED — no dedicated current page specification.
Canonical reference: BLOCKED for exact current geometry; only partial older evidence available.
Runtime capture: route/text presence in `TEACHPAD-SCREEN-MAP.md`; not a full geometry capture.
CSS: shared shell only: `live/dashboard/stylesheets/`; page-specific selectors must be verified.
Assets: `TEACHPAD-ASSET-MAP.md`; substitutions required for proprietary imagery.
Secondary: `../../design-reference/teachpad/TEACHPAD-BOOKS-AUDIT.md`, `TEACHPAD-RECONSTRUCTION-KIT.md`, `TEACHPAD-RTL-RECONSTRUCTION.md`.
Interaction: partial in screen map; no exact timing guarantee.
Mobile: UNKNOWN live geometry; Books older audit is partial. Tablet: UNKNOWN live geometry.
Confidence: MEDIUM.

## worksheet-wizard

Production route/state: `/app/create/worksheet`. Entry: `main.tsx selector/task/config`.
Canonical specification: BLOCKED — no dedicated current page specification.
Canonical reference: BLOCKED for exact current geometry; only partial older evidence available.
Runtime capture: route/text presence in `TEACHPAD-SCREEN-MAP.md`; not a full geometry capture.
CSS: shared shell only: `live/dashboard/stylesheets/`; page-specific selectors must be verified.
Assets: `TEACHPAD-ASSET-MAP.md`; substitutions required for proprietary imagery.
Secondary: `TEACHPAD-SCREEN-MAP.md`, `TEACHPAD-RECONSTRUCTION-KIT.md`, `TEACHPAD-RTL-RECONSTRUCTION.md`.
Interaction: partial in screen map; no exact timing guarantee.
Mobile: UNKNOWN live geometry; Books older audit is partial. Tablet: UNKNOWN live geometry.
Confidence: MEDIUM.

## exam-wizard

Production route/state: `/app/create/exam`. Entry: `main.tsx selector/task/config`.
Canonical specification: BLOCKED — no dedicated current page specification.
Canonical reference: BLOCKED.
Runtime capture: route/text presence in `TEACHPAD-SCREEN-MAP.md`; not a full geometry capture.
CSS: shared shell only: `live/dashboard/stylesheets/`; page-specific selectors must be verified.
Assets: `TEACHPAD-ASSET-MAP.md`; substitutions required for proprietary imagery.
Secondary: `TEACHPAD-SCREEN-MAP.md`, `TEACHPAD-RECONSTRUCTION-KIT.md`, `TEACHPAD-RTL-RECONSTRUCTION.md`.
Interaction: partial in screen map; no exact timing guarantee.
Mobile: UNKNOWN live geometry; Books older audit is partial. Tablet: UNKNOWN live geometry.
Confidence: LOW.

## monthly-exam

Production route/state: `/app/create/exam?documentType=monthly_exam`. Entry: `MonthlyExamTeacherPanel.tsx`.
Canonical specification: BLOCKED — no dedicated current page specification.
Canonical reference: BLOCKED.
Runtime capture: route/text presence in `TEACHPAD-SCREEN-MAP.md`; not a full geometry capture.
CSS: shared shell only: `live/dashboard/stylesheets/`; page-specific selectors must be verified.
Assets: `TEACHPAD-ASSET-MAP.md`; substitutions required for proprietary imagery.
Secondary: `TEACHPAD-SCREEN-MAP.md`, `TEACHPAD-RECONSTRUCTION-KIT.md`, `TEACHPAD-RTL-RECONSTRUCTION.md`.
Interaction: partial in screen map; no exact timing guarantee.
Mobile: UNKNOWN live geometry; Books older audit is partial. Tablet: UNKNOWN live geometry.
Confidence: LOW.

## lesson-plan-wizard

Production route/state: `/app/create/lesson-plan`. Entry: `main.tsx selector/task/config`.
Canonical specification: BLOCKED — no dedicated current page specification.
Canonical reference: BLOCKED for exact current geometry; only partial older evidence available.
Runtime capture: route/text presence in `TEACHPAD-SCREEN-MAP.md`; not a full geometry capture.
CSS: shared shell only: `live/dashboard/stylesheets/`; page-specific selectors must be verified.
Assets: `TEACHPAD-ASSET-MAP.md`; substitutions required for proprietary imagery.
Secondary: `TEACHPAD-SCREEN-MAP.md`, `TEACHPAD-RECONSTRUCTION-KIT.md`, `TEACHPAD-RTL-RECONSTRUCTION.md`.
Interaction: partial in screen map; no exact timing guarantee.
Mobile: UNKNOWN live geometry; Books older audit is partial. Tablet: UNKNOWN live geometry.
Confidence: MEDIUM.

## editor

Production route/state: `/app → editor state (opened artifact)`. Entry: `Editor.tsx / assessment document engine`.
Canonical specification: BLOCKED — no dedicated current page specification.
Canonical reference: BLOCKED for exact current geometry; only partial older evidence available.
Runtime capture: route/text presence in `TEACHPAD-SCREEN-MAP.md`; not a full geometry capture.
CSS: shared shell only: `live/dashboard/stylesheets/`; page-specific selectors must be verified.
Assets: `TEACHPAD-ASSET-MAP.md`; substitutions required for proprietary imagery.
Secondary: `wacz-analysis/extracted/pages/pages.jsonl`, `TEACHPAD-RECONSTRUCTION-KIT.md`, `TEACHPAD-RTL-RECONSTRUCTION.md`.
Interaction: partial in screen map; no exact timing guarantee.
Mobile: UNKNOWN live geometry; Books older audit is partial. Tablet: UNKNOWN live geometry.
Confidence: MEDIUM.

## recent

Production route/state: `/app → resources state`. Entry: `main.tsx resource list`.
Canonical specification: BLOCKED — no dedicated current page specification.
Canonical reference: BLOCKED for exact current geometry; only partial older evidence available.
Runtime capture: route/text presence in `TEACHPAD-SCREEN-MAP.md`; not a full geometry capture.
CSS: shared shell only: `live/dashboard/stylesheets/`; page-specific selectors must be verified.
Assets: `TEACHPAD-ASSET-MAP.md`; substitutions required for proprietary imagery.
Secondary: `TEACHPAD-SCREEN-MAP.md`, `TEACHPAD-RECONSTRUCTION-KIT.md`, `TEACHPAD-RTL-RECONSTRUCTION.md`.
Interaction: partial in screen map; no exact timing guarantee.
Mobile: UNKNOWN live geometry; Books older audit is partial. Tablet: UNKNOWN live geometry.
Confidence: MEDIUM.

## saved

Production route/state: `/app → saved state`. Entry: `main.tsx resource list`.
Canonical specification: BLOCKED — no dedicated current page specification.
Canonical reference: BLOCKED for exact current geometry; only partial older evidence available.
Runtime capture: route/text presence in `TEACHPAD-SCREEN-MAP.md`; not a full geometry capture.
CSS: shared shell only: `live/dashboard/stylesheets/`; page-specific selectors must be verified.
Assets: `TEACHPAD-ASSET-MAP.md`; substitutions required for proprietary imagery.
Secondary: `TEACHPAD-SCREEN-MAP.md`, `TEACHPAD-RECONSTRUCTION-KIT.md`, `TEACHPAD-RTL-RECONSTRUCTION.md`.
Interaction: partial in screen map; no exact timing guarantee.
Mobile: UNKNOWN live geometry; Books older audit is partial. Tablet: UNKNOWN live geometry.
Confidence: MEDIUM.

## settings

Production route/state: `/app → account state`. Entry: `Account / main.tsx`.
Canonical specification: BLOCKED — no dedicated current page specification.
Canonical reference: BLOCKED for exact current geometry; only partial older evidence available.
Runtime capture: route/text presence in `TEACHPAD-SCREEN-MAP.md`; not a full geometry capture.
CSS: shared shell only: `live/dashboard/stylesheets/`; page-specific selectors must be verified.
Assets: `TEACHPAD-ASSET-MAP.md`; substitutions required for proprietary imagery.
Secondary: `TEACHPAD-SCREEN-MAP.md`, `TEACHPAD-RECONSTRUCTION-KIT.md`, `TEACHPAD-RTL-RECONSTRUCTION.md`.
Interaction: partial in screen map; no exact timing guarantee.
Mobile: UNKNOWN live geometry; Books older audit is partial. Tablet: UNKNOWN live geometry.
Confidence: MEDIUM.

## billing

Production route/state: `/app?view=billing`. Entry: `Billing / main.tsx`.
Canonical specification: BLOCKED — no dedicated current page specification.
Canonical reference: BLOCKED for exact current geometry; only partial older evidence available.
Runtime capture: route/text presence in `TEACHPAD-SCREEN-MAP.md`; not a full geometry capture.
CSS: shared shell only: `live/dashboard/stylesheets/`; page-specific selectors must be verified.
Assets: `TEACHPAD-ASSET-MAP.md`; substitutions required for proprietary imagery.
Secondary: `TEACHPAD-SCREEN-MAP.md`, `TEACHPAD-RECONSTRUCTION-KIT.md`, `TEACHPAD-RTL-RECONSTRUCTION.md`.
Interaction: partial in screen map; no exact timing guarantee.
Mobile: UNKNOWN live geometry; Books older audit is partial. Tablet: UNKNOWN live geometry.
Confidence: MEDIUM.

## presentation

Production route/state: `/app?tool=presentation`. Entry: `FutureTool / main.tsx`.
Canonical specification: BLOCKED — no dedicated current page specification.
Canonical reference: BLOCKED for exact current geometry; only partial older evidence available.
Runtime capture: route/text presence in `TEACHPAD-SCREEN-MAP.md`; not a full geometry capture.
CSS: shared shell only: `live/dashboard/stylesheets/`; page-specific selectors must be verified.
Assets: `TEACHPAD-ASSET-MAP.md`; substitutions required for proprietary imagery.
Secondary: `TEACHPAD-SCREEN-MAP.md`, `TEACHPAD-RECONSTRUCTION-KIT.md`, `TEACHPAD-RTL-RECONSTRUCTION.md`.
Interaction: partial in screen map; no exact timing guarantee.
Mobile: UNKNOWN live geometry; Books older audit is partial. Tablet: UNKNOWN live geometry.
Confidence: MEDIUM.

## notes

Production route/state: `/app?tool=notes`. Entry: `FutureTool / main.tsx`.
Canonical specification: BLOCKED — no dedicated current page specification.
Canonical reference: BLOCKED for exact current geometry; only partial older evidence available.
Runtime capture: route/text presence in `TEACHPAD-SCREEN-MAP.md`; not a full geometry capture.
CSS: shared shell only: `live/dashboard/stylesheets/`; page-specific selectors must be verified.
Assets: `TEACHPAD-ASSET-MAP.md`; substitutions required for proprietary imagery.
Secondary: `TEACHPAD-SCREEN-MAP.md`, `TEACHPAD-RECONSTRUCTION-KIT.md`, `TEACHPAD-RTL-RECONSTRUCTION.md`.
Interaction: partial in screen map; no exact timing guarantee.
Mobile: UNKNOWN live geometry; Books older audit is partial. Tablet: UNKNOWN live geometry.
Confidence: MEDIUM.

## activity

Production route/state: `/app?tool=activity`. Entry: `FutureTool / main.tsx`.
Canonical specification: BLOCKED — no dedicated current page specification.
Canonical reference: BLOCKED for exact current geometry; only partial older evidence available.
Runtime capture: route/text presence in `TEACHPAD-SCREEN-MAP.md`; not a full geometry capture.
CSS: shared shell only: `live/dashboard/stylesheets/`; page-specific selectors must be verified.
Assets: `TEACHPAD-ASSET-MAP.md`; substitutions required for proprietary imagery.
Secondary: `TEACHPAD-SCREEN-MAP.md`, `TEACHPAD-RECONSTRUCTION-KIT.md`, `TEACHPAD-RTL-RECONSTRUCTION.md`.
Interaction: partial in screen map; no exact timing guarantee.
Mobile: UNKNOWN live geometry; Books older audit is partial. Tablet: UNKNOWN live geometry.
Confidence: MEDIUM.

## writing

Production route/state: `/app?tool=writing`. Entry: `FutureTool / main.tsx`.
Canonical specification: BLOCKED — no dedicated current page specification.
Canonical reference: BLOCKED for exact current geometry; only partial older evidence available.
Runtime capture: route/text presence in `TEACHPAD-SCREEN-MAP.md`; not a full geometry capture.
CSS: shared shell only: `live/dashboard/stylesheets/`; page-specific selectors must be verified.
Assets: `TEACHPAD-ASSET-MAP.md`; substitutions required for proprietary imagery.
Secondary: `TEACHPAD-SCREEN-MAP.md`, `TEACHPAD-RECONSTRUCTION-KIT.md`, `TEACHPAD-RTL-RECONSTRUCTION.md`.
Interaction: partial in screen map; no exact timing guarantee.
Mobile: UNKNOWN live geometry; Books older audit is partial. Tablet: UNKNOWN live geometry.
Confidence: MEDIUM.

## contact

Production route/state: `/contact`. Entry: `PublicInfo.tsx`.
Canonical specification: BLOCKED — no dedicated current page specification.
Canonical reference: BLOCKED for exact current geometry; only partial older evidence available.
Runtime capture: route/text presence in `TEACHPAD-SCREEN-MAP.md`; not a full geometry capture.
CSS: shared shell only: `live/dashboard/stylesheets/`; page-specific selectors must be verified.
Assets: `TEACHPAD-ASSET-MAP.md`; substitutions required for proprietary imagery.
Secondary: `TEACHPAD-SCREEN-MAP.md`, `TEACHPAD-RECONSTRUCTION-KIT.md`, `TEACHPAD-RTL-RECONSTRUCTION.md`.
Interaction: partial in screen map; no exact timing guarantee.
Mobile: UNKNOWN live geometry; Books older audit is partial. Tablet: UNKNOWN live geometry.
Confidence: MEDIUM.

## faq

Production route/state: `/faq`. Entry: `PublicInfo.tsx`.
Canonical specification: BLOCKED — no dedicated current page specification.
Canonical reference: BLOCKED.
Runtime capture: route/text presence in `TEACHPAD-SCREEN-MAP.md`; not a full geometry capture.
CSS: shared shell only: `live/dashboard/stylesheets/`; page-specific selectors must be verified.
Assets: `TEACHPAD-ASSET-MAP.md`; substitutions required for proprietary imagery.
Secondary: `TEACHPAD-SCREEN-MAP.md`, `TEACHPAD-RECONSTRUCTION-KIT.md`, `TEACHPAD-RTL-RECONSTRUCTION.md`.
Interaction: partial in screen map; no exact timing guarantee.
Mobile: UNKNOWN live geometry; Books older audit is partial. Tablet: UNKNOWN live geometry.
Confidence: LOW.

## privacy

Production route/state: `/privacy`. Entry: `PublicInfo.tsx`.
Canonical specification: BLOCKED — no dedicated current page specification.
Canonical reference: BLOCKED for exact current geometry; only partial older evidence available.
Runtime capture: route/text presence in `TEACHPAD-SCREEN-MAP.md`; not a full geometry capture.
CSS: shared shell only: `live/dashboard/stylesheets/`; page-specific selectors must be verified.
Assets: `TEACHPAD-ASSET-MAP.md`; substitutions required for proprietary imagery.
Secondary: `TEACHPAD-SCREEN-MAP.md`, `TEACHPAD-RECONSTRUCTION-KIT.md`, `TEACHPAD-RTL-RECONSTRUCTION.md`.
Interaction: partial in screen map; no exact timing guarantee.
Mobile: UNKNOWN live geometry; Books older audit is partial. Tablet: UNKNOWN live geometry.
Confidence: MEDIUM.

## terms

Production route/state: `/terms`. Entry: `PublicInfo.tsx`.
Canonical specification: BLOCKED — no dedicated current page specification.
Canonical reference: BLOCKED for exact current geometry; only partial older evidence available.
Runtime capture: route/text presence in `TEACHPAD-SCREEN-MAP.md`; not a full geometry capture.
CSS: shared shell only: `live/dashboard/stylesheets/`; page-specific selectors must be verified.
Assets: `TEACHPAD-ASSET-MAP.md`; substitutions required for proprietary imagery.
Secondary: `TEACHPAD-SCREEN-MAP.md`, `TEACHPAD-RECONSTRUCTION-KIT.md`, `TEACHPAD-RTL-RECONSTRUCTION.md`.
Interaction: partial in screen map; no exact timing guarantee.
Mobile: UNKNOWN live geometry; Books older audit is partial. Tablet: UNKNOWN live geometry.
Confidence: MEDIUM.

