# Page fidelity checklist

Screen / production route / component:
Canonical evidence and rank:
Reference date / viewport / engine / DPR:
Production commit or file hashes:
Arabic/RTL and asset substitutions:
Unknown / inferred / blocked behavior:

| Check | PASS / PARTIAL / BLOCKED | Measurement / evidence / artifact path |
|---|---|---|
| Canonical reference | BLOCKED | Not evaluated |
| Structure | BLOCKED | Not evaluated |
| Shell | BLOCKED | Not evaluated |
| Geometry | BLOCKED | Not evaluated |
| Spacing | BLOCKED | Not evaluated |
| Colors | BLOCKED | Not evaluated |
| Typography | BLOCKED | Not evaluated |
| Borders/radii | BLOCKED | Not evaluated |
| Shadows | BLOCKED | Not evaluated |
| Assets | BLOCKED | Not evaluated |
| RTL | BLOCKED | Not evaluated |
| Default state | BLOCKED | Not evaluated |
| Hover | BLOCKED | Not evaluated |
| Focus | BLOCKED | Not evaluated |
| Active/selected | BLOCKED | Not evaluated |
| Motion | BLOCKED | Not evaluated |
| 1280 desktop | BLOCKED | Not evaluated |
| 1440 desktop | BLOCKED | Not evaluated |
| 1536 desktop | BLOCKED | Not evaluated |
| 1920 desktop | BLOCKED | Not evaluated |
| 1024 tablet | BLOCKED | Not evaluated |
| 768 tablet | BLOCKED | Not evaluated |
| 412 mobile | BLOCKED | Not evaluated |
| 390 mobile | BLOCKED | Not evaluated |
| Horizontal overflow | BLOCKED | Not evaluated |
| Production functionality | BLOCKED | Not evaluated |
| Fatal console errors | BLOCKED | Not evaluated |
| Provider calls | 0 | Network guard and server mock mode |

## Lock workflow

1. Choose canonical evidence by rank.
2. Inspect current implementation and document discrepancies.
3. Rebuild only this screen, preserving business logic.
4. Validate desktop, tablet, mobile, documented states, motion and focus.
5. Typecheck, fatal console check, capture production and side-by-side evidence.
6. Complete every row; UNKNOWN does not become PASS.
7. LOCK only after all evidence-backed requirements pass. Record owner/date/file hashes and unresolved non-evidenced limitations.
8. Later changes require proven shared bug or stronger evidence; rerun regressions for every affected LOCKED screen.

Never change curriculum, GroundingPack, assessment engine, Worksheet V2.1, Monthly Exam V1, assessment.css or print rendering for visual convenience. No provider calls.
