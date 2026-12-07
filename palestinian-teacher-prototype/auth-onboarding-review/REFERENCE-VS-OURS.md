# Onboarding visual review

The comparison uses the five screenshots supplied by the project owner. The implementation carries the platform’s BeIN typography and product tiles into a dedicated dark login and onboarding surface.

| Pattern | Reference | Arabic teacher platform |
|---|---|---|
| Panel size | Wide, centered panel with a clear surrounding margin | Centered panel with an 1140 px cap and enough height to align the footer across steps |
| Progress placement | Four connected circles and a small step label above the form | Four circles read right to left. The step label and numbers are Arabic |
| Content and art | Form and character share the frame | Form starts at the right. Original education tiles and a product mockup occupy their own shaded panel |
| Card dimensions | Large bordered cards with isolated icon tiles | Two equal columns on desktop and one on mobile. A check and pressed state mark a selection |
| CTA hierarchy | Blue Continue and quiet Back and Skip | Blue progression button, outlined Back, and quiet Skip. Step 1 explains the disabled state through an unselected card set |
| Spacing | Controls set apart from the progress and footer | Each step centers its content between the progress and the shared action row |
| Background | Navy workspace with diffuse color behind the panel | Standalone navy page with blue light and restrained, step-specific tints |
| Responsiveness | Desktop screenshots supplied | At 768 px the illustration stays beside the form. At 390 px the form gets the full panel and the artwork is hidden |
| Product choices | Education role, curriculum board, school and first resource | Role, actual grade/subject pairs from our catalog, optional school, and the three supported resource types plus Books |

## Verification

Playwright MCP captured 11 screens at 1440 × 900, 768 × 1024, and 390 × 844. It checked RTL, BeIN load, horizontal fit, and visible shadda on the captured screens. Playwright regression tests exercised all onboarding steps at each width, plus both fixture login methods, callback recovery, refresh, edits, skip, logout, and returning-user routing.

The migration was exercised against PostgreSQL 14.10 with a minimal stand-in for the Supabase Auth schema and JWT subject function. The SQL test verified that account A could neither read nor update account B’s profile, nor read, insert, update, delete, or transfer B’s assignments. Own account writes succeeded. Anonymous reads and direct email changes were denied. The test also checked profile creation and rollback when an assignment fails validation.

The supplied phone modal was outside this phase. The captured flows used fixture auth and mock generation. No model requests were made.
