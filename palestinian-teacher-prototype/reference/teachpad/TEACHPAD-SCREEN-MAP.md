# TEACHPAD SCREEN MAP — routes → purpose → evidence → our equivalent

Route truth: WACZ `index.cdx` (577 records, parsed) + `pages.jsonl` page texts. Screen purposes cross-checked against prior research (`teachpad-analysis-final/PRODUCT-MAP.md`, `TOOL-INVENTORY.md`, `teachpad-analysis*/screenshots`). Confidence: `EXACT` (in capture), `STRONG` (multiple consistent sources), `INFERRED`.

Counts: 377 parsed CDX records · 155 teachpad-host records · 28 page-class records · 46 API records · 98 static assets · 20+ distinct UI routes.

## Workspace routes

| Route | Screen purpose | Captured evidence | Our equivalent | Priority |
|---|---|---|---|---|
| `/dashboard` | Home: plan banner, greeting, Ask Elif, 4 tool stat cards, workshops, recent, quick access | **EXACT** — full forensic capture (`live/dashboard/`), WACZ page text (nav + plan strings + settings groups), layout-summary 63 rects | `/app` home | P0 |
| `/elif` | Elif AI assistant: full-height chat, top bar (Books, New chat), right RECENT CHATS panel 280px, composer 88px + mic/handsfree, 4 prompt cards 354×87, mascot | **EXACT** — full capture (`live/elif/`) | المساعد الذكي (assistant) — future | P2 |
| `/elif?c=:id` | Conversation view w/ history | STRONG — prior PRODUCT-MAP (route + "Chat history · Copy · PDF"); not in live capture | same | P3 |
| `/dashboard/classroom-tools` | AI Tools catalog: page header 1208×144 + 6 tool cards 596×126 (Lesson Plan, Worksheet, Presentation, Notes, Classroom Activity, Writing Assistant) | **EXACT** — full capture (`live/ai-tools/`) | `/app` tools (أدوات الإنشاء) | P0 |
| `/dashboard/textbooks` | Books: board/grade/search + shelf grid (covers 229×350) | STRONG — CDX route (4 records) + prior books audit + screenshots | `/app` books (كتبي) | P1 |
| `/dashboard/worksheets/new` | Worksheet creation: curriculum → config → generate | STRONG — CDX (4) + prior screenshots 03–12 + TOOL-INVENTORY (inputs verified) | `/app` create worksheet wizard | P1 |
| `/dashboard/worksheets/:id` | Worksheet artifact editor/output | STRONG — CDX (2) + screenshots 08–12 (EN editor, answer key, marking scheme, share) | `/app` editor | P1 |
| `/dashboard/lesson-plans/new` | Lesson-plan creation flow | STRONG — CDX (5) + screenshot 13 (input form) | lesson plan wizard | P2 |
| `/dashboard/lesson-plans/:id` | Lesson-plan output (16-section print doc) | STRONG — CDX (4) + WACZ `/print` text (full 16-section plan captured) | lesson plan viewer | P2 |
| `/dashboard/lesson-plans/generating` | In-flight generation state | EXACT route (CDX 1, `text/x-component`) — content UNKNOWN | loading overlay | P3 |
| `/dashboard/presentation-generator` (+`/output?id=`) | Slide deck creation + output | STRONG — CDX (4) + screenshot 16 + TOOL-INVENTORY (PPTX button) | future tool | P3 |
| `/dashboard/notes-generator` (+`?id=`) | Chapter notes creation + output | STRONG — CDX (4) + screenshot 17-adjacent + TOOL-INVENTORY | future tool | P3 |
| `/dashboard/activity-generator` (+`?id=`) | Classroom activity creation + output | STRONG — CDX (2) + screenshot 24 + TOOL-INVENTORY | future tool | P3 |
| `/dashboard/writing-assistant` | 6 writing forms + in-place editor | STRONG — CDX (2) + screenshots 25–28 + TOOL-INVENTORY | future tool | P3 |
| `/dashboard/recent-generations` | Recent list w/ filters + share | STRONG — CDX (4) + screenshot 16 + WACZ text | `/app` resources (آخر الأعمال) | P1 |
| `/dashboard/resources` | Saved resources: monthly groups, view/PDF | STRONG — CDX (5) + screenshot 17 (empty state) | `/app` المحفوظات | P2 |
| `/dashboard/workshops` + `/workshops/:id` | Workshops list (past/registrations) + details | STRONG — CDX (4+2+2) + dashboard workshops module (EXACT card geometry) | none (skip) | P4 |
| `/dashboard/streak` | Teaching streak: achievement history | STRONG — CDX (2) + screenshot extra-streak + streak pill/dialog on dashboard | none (skip) | P4 |
| `/dashboard/billing` | Usage, plan codes, annual switches | STRONG — CDX (4) + Razorpay API records + checkout banner in WACZ text | `/app` billing (الفواتير) | P3 |
| `/dashboard/settings` | 6 groups: Profile & account, Security, Teaching Preferences, Referral Program, Display & sound, Billing | EXACT labels (WACZ page text) + CDX (4) + prior screenshots 42–43 | `/app` الإعدادات | P2 |
| `/dashboard/profile` (+`?edit=true`) | Achievements, resources, about, edit/share | STRONG — CDX (3) + prior PRODUCT-MAP | `/app` account | P3 |
| `/print?document=:uuid` | Print/PDF render of generated doc (A4) | EXACT — WACZ page text (full lesson plan) + CDX (2) | our print view | P2 |

## Public routes

| Route | Purpose | Evidence | Ours |
|---|---|---|---|
| `/` | Marketing landing | **EXACT** capture (`live/landing-page/`) + mirror `output/teachpad.in/index.html` + screenshots | Landing.tsx |
| `/login`, `/signup` | Auth | **EXACT** login capture (`live/login-page/`) + mirror + screenshots | Login/Portal |
| `/terms`, `/privacy`, `/refund`, `/contact` | Legal/contact | STRONG — mirrored HTML + prior map | static pages |
| `/pricing`, `/ai-tools` (+per-tool marketing pages), `/school-excellence`, `/academy` | Public marketing | STRONG — prior map + mirrors | none/landing sections |

## Backend API surface (EXACT from CDX/WARC)

Base: `https://teachpad-backend-678500566627.asia-south1.run.app`

- `GET /api/v1/auth/me` · `GET /api/v1/teacher-profile/me` · `/api/v1/teacher-profile/resources`
- `GET /api/v1/dashboard/summary` · `GET /api/v1/dashboard/recent-generations`
- `GET /api/v1/boards` · `GET /api/v1/classes/board/:id` · `GET /api/v1/books/class/:id` · `GET /api/v1/chapters/book/:id`
- `GET /api/v1/library` · `GET /api/v1/library/facets`
- `POST /api/v1/generate/worksheet` (+ `GET /api/v1/generate/worksheet/:id`)
- `GET|POST /api/v1/lesson-plans` (+ `/:id`)
- `GET /api/v1/billing/me` · `POST /api/v1/billing/checkout` · `GET /api/v1/billing/checkout/:id/status`
- `GET|POST /api/v1/streak/summary|events|rewards`
- `GET /api/v1/workshops` · `GET /api/v1/workshops/my-registrations`
- `POST /api/v1/feedback`

Third-party in captures: Razorpay checkout, Google Analytics/GTM, Facebook pixel, Sardine (fraud), hCaptcha, Cloudflare RUM. Not to be reproduced.

## Route patterns worth copying (STRONG)

1. Curricula cascade `boards → classes → books → chapters` mirrors our grade→subject→semester→unit→lesson.
2. Generation is resource-shaped: `POST generate` → artifact `:id` route + `generating` state route + `recent-generations` index — matches our artifact flow.
3. One settings hub with 6 labeled groups (labels EXACT above) — good IA precedent for our الإعدادات.
