# My Books

The **كتبي** shelf uses the teacher's saved grade, branch, specialization and subject. The existing Supabase `teaching_assignments` table stores curriculum references. The same selections are editable in onboarding and Settings. Legacy references such as `g8/science` resolve to their canonical IDs. Unrecognized references provide no access. Profile changes update the shelf without changing curriculum data or removing saved work.

| Test profile | Teaching scopes | Result |
| --- | ---: | --- |
| A | 1 | Grade 8 Science books for both semesters. Grade 8 Mathematics and other grades excluded. |
| B | 1 | Grade 11 Industrial Mobile Applications isolated fixture. Automotive and HVAC excluded. Shared subjects require their own saved assignment. |
| C | 2 | Grades 7 and 8 Science only. The switcher lists just those grades and remembers the last selection. |
| Empty | 0 | Setup prompt links to Settings. No catalog fallback. |

The Grade 11 and 12 specialization policy was also checked in isolated fixtures. The current live teacher-safe catalog publishes no vocational specializations. Mobile Applications therefore remains absent from real teacher shelves until the curriculum evidence permits publication.

## Book workflow

Home previews books from the same shelf. My Books groups entries by semester and displays annual editions once. Search covers the teacher's own books. Book details show the cover and expandable units and lessons. Exact lesson page links open the integrated reader in the original page layout. Each lesson offers Worksheet, Exam and Lesson Preparation. The Grade 8 Science pilot remains gated and displays the Arabic preparation message. When a lesson is approved, the action carries the same assignment, edition, unit and lesson into its existing generator route.

## Server access

The full 258-assignment catalog moved outside the public static directory. The setup endpoint returns teaching-option labels and identifiers without book records or file URLs. The shelf endpoint returns only assignments authorized by the authenticated teacher's profile. The production implementation validates a Supabase bearer token and reads that user's assignments through RLS before serving book details, covers, page renders, PDFs or textbook-grounded generation. An out-of-scope assignment returns 404. An unauthenticated request returns 401. The existing loopback developer inspector retains catalog access. The local Playwright fixture headers are accepted only in Vite test mode on loopback. The standalone server rejects those headers.

## Verification

Lint, typecheck, the production build, 64 automated tests, 15 curriculum checks and 19 mock-only Playwright tests passed. Browser QA covered authorized PDF byte ranges, denied access to a different subject and a recovered copy, denied out-of-scope generation, profile updates, and 1440, 768 and 390 pixel layouts. The production Supabase token and RLS request path was implemented. Browser QA used local fixture accounts without a live Supabase project. No AI requests or textbook processing occurred.

| Screenshot | File |
| --- | --- |
| Single grade | [01-my-books-single-grade.png](screenshots/01-my-books-single-grade.png) |
| Book details | [02-book-details.png](screenshots/02-book-details.png) |
| Units and lessons | [03-units-lessons.png](screenshots/03-units-lessons.png) |
| Quick create | [04-quick-create.png](screenshots/04-quick-create.png) |
| Multiple grades | [05-multiple-grades.png](screenshots/05-multiple-grades.png) |
| Grade 11 vocational fixture | [06-grade11-vocational.png](screenshots/06-grade11-vocational.png) |
| Empty profile | [07-empty-profile.png](screenshots/07-empty-profile.png) |
| Mobile | [08-mobile-my-books.png](screenshots/08-mobile-my-books.png) |

PERSONALIZED BOOKS READY
