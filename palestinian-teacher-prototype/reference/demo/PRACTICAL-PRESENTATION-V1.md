# Practical Training presentation pass

Presentation only: no provider calls, generation changes, content edits, marks changes or review-state changes.

The editor now displays each main question with its ordinal and ten marks, a prominent problem statement and three separate assessed parts (analysis / algorithm / flowchart, 3/3/4 marks). It reads the existing persisted fields. Practical questions no longer show the generic empty options/answer line; source details stay collapsed and subtle. The edit button stays in a wrapping header row. Student, answer and rubric views retain the same hierarchy.

Generated-document canvases, previews, print output and page-number footer use `Tahoma, Arial, "Noto Sans Arabic", sans-serif`. Navigation/toolbars retain their UI font tokens. BeIN's legacy font asset remains installed but is not selected for generated documents.

The renderer suppresses the redundant child question header when a practical section already contains one main question. Display-only cleanup removes a matching repeated part label or explicit mark annotation; mathematical quantities and stored text remain unchanged. Print answer geometry remains intact; screen preview condenses writing space.

## Changed files

- src/features/Editor.tsx
- src/features/document-presentation.css
- src/document-engine/presentation.ts
- src/document-engine/renderer.ts
- src/document-engine/assessment.css
- src/design-system/tokens.css
- tests/document-presentation.test.ts
- tests/demo/document-presentation.spec.ts
- playwright.presentation.config.ts

## Validation

- 36 focused presentation/document/practical/monthly tests passed.
- Lint and TypeScript passed.
- Four isolated Playwright desktop/mobile tests passed: hierarchy, source collapse, natural wrapping, edit-toggle stability and generated-document fonts for worksheet/exam/lesson plan.
- A4 PDFs generated for all three document types. Poppler font inspection confirmed embedded Tahoma/Tahoma-Bold and no BeIN; first pages rendered and visually inspected along with the mobile editor screenshot.
- The real saved draft `756162d6-1d01-4971-8e59-901ae3e366db` retains the exact previous content fingerprint, four questions and forty marks; remains DRAFT / HUMAN_REVIEW_REQUIRED.
- Screenshots/PDFs: test-results/document-presentation-*/.
- Provider calls: 0.
