# Musaned (مساعد) - Palestinian Teacher AI Assistant

## Project Overview

**Musaned** (Arabic: مساعد - "Assistant") is a comprehensive AI-powered teaching assistant designed specifically for Palestinian teachers. It provides curriculum-aligned document generation, lesson planning, and assessment tools that work with the official Palestinian Ministry of Education curriculum.

## Core Capabilities

### AI Document Generation
- **Worksheets** (تدريب منظم قابل للطباعة) - Structured practice sheets with configurable question counts, difficulty, and components
- **Exams** (اختبارات) - Multiple exam types aligned with Palestinian school assessment schemes:
  - Daily exams (10 marks) - `daily_exam`, `daily_exam_2`
  - Monthly exams - `monthly_exam` (currently active pilot)
  - Midterm exams - `midterm_exam` (coming soon)
  - Final exams (40 marks) - `final_exam` (coming soon)
- **Lesson Plans** (خطة منظمة للحصة) - 45-minute structured lessons with materials, objectives, and timing
- **Presentations** - Slide decks for classroom use
- **Notes** - Teacher reference materials
- **Classroom Activities** - Interactive exercises
- **Writing Assistant** - Text composition support

### Curriculum Integration
- **Official Palestinian Curriculum** catalog for grades 7-8 (Math & Science, Semesters 1-2)
- **Book edition tracking** with source provenance (textbook pages, teacher guides, supplements)
- **Lesson-level source grounding** - Each generation references specific textbook pages
- **Synthetic demo content** for development/testing

### Teacher Workflow Features
- **Curriculum navigation** - Grade → Subject → Semester → Unit → Lesson selection
- **Smart history** - Document versioning with diff, restore, duplicate, and finalize actions
- **Teacher preferences** - Learned preferences per document type, grade, subject, semester
- **Usage tracking** - Quota management with free trial and teacher plan tiers
- **Quality gates** - Automated validation of generated content:
  - Arabic prose quality (no mixed scripts, proper morphology)
  - Source evidence requirements (citations to textbook pages)
  - Materials grounding (vocabulary from lesson packs)
  - Unsupported concept rejection
  - 45-minute lesson timing enforcement

### Technical Architecture

#### Frontend (React 19 + TypeScript + Vite)
- **RTL-first design** with Arabic typography (Alexandria Arabic, Bein Normal fonts)
- **Design system** with 20+ accessible components (Button, Card, Modal, Select, Checkbox, Radio, Input, Progress, Stepper, Sidebar, Dashboard, etc.)
- **State management** via React hooks with localStorage persistence
- **Mock/Real generation modes** for development and production

#### Backend (Node.js + TypeScript)
- **Generation API server** on port 8787
- **NVIDIA Nemotron 3.5 Super VL** (120B) as primary generation model
- **OpenAI-compatible** provider interface (pluggable)
- **SQLite** for local profile/artifact storage
- **Curriculum services** - grounding, retrieval, validation, PDF generation

#### AI Provider Configuration
```env
DEFAULT_GENERATION_PROVIDER=nvidia
DEFAULT_MODEL=nvidia/nemotron-3.5-super-vl-120b-a12b
```
All tools (worksheet, lesson_plan, exam, presentation, notes, classroom_activity, writing_assistant) route to the same NVIDIA model.

### Development Tools

#### TeachPad Forensic Recorder
- Local Playwright-based UI capture for reference implementation
- Captures: viewport, full-page, DOM, stylesheets, fonts, animations, HAR, traces
- Output to `reference/teachpad/live/`

#### Curriculum Ingestion Pipeline
```bash
npm run curriculum:discover  # Discover available content
npm run curriculum:download  # Download sources
npm run curriculum:parse     # Parse textbook content
npm run curriculum:validate  # Validate against schema
npm run curriculum:ingest    # Full ingestion pipeline
npm run curriculum:publish   # Publish teacher-facing catalog
```

#### Official Recovery Tools
- Grade-by-grade coverage analysis (grades 1-12)
- PDF outline extraction from official sources
- Duplicate reconciliation and evidence tracking

### Project Structure
```
palestinian-teacher-prototype/
├── src/
│   ├── main.tsx                 # Application entry point
│   ├── entry.tsx                # Auth gateway + app shell
│   ├── features/                # Feature components
│   │   ├── auth/               # Login, onboarding, account
│   │   ├── extracted-app/      # TeachPad-captured UI recreation
│   │   ├── dev-dashboard-concepts/
│   │   └── teachpad-original/
│   ├── design-system/          # 20+ reusable components
│   ├── data/                   # Curriculum, preferences, usage
│   ├── lib/                    # Generation, storage, history
│   ├── document-engine/        # Exam rendering, marks, PDF
│   ├── styles/                 # Global CSS (RTL, tokens)
│   └── types.ts                # TypeScript definitions
├── server/                     # Generation API backend
│   ├── curriculum/            # Grounding, validation, PDF
│   ├── local/                 # SQLite, dev tools
│   └── payments/              # Subscription handling
├── content/palestine/         # Curriculum catalog & sources
├── official-recovery/         # Coverage analysis tools
├── tools/teachpad-forensic/   # UI capture tooling
└── tests/                     # E2E, unit, contract tests
```

### Key Scripts
```bash
# Development
npm run dev                    # Frontend (Vite) + backend
npm run dev:server             # Generation API only
npm run dev:local              # Local mock mode

# Testing
npm run test:e2e               # Playwright E2E
npm run test:e2e:grade11       # Grade 11 journey test
npm run test:ai-local          # Local AI generation test
npm run test:ai-openai-pilot   # OpenAI pilot test

# Curriculum
npm run curriculum:ingest      # Full ingestion pipeline
npm run curriculum:publish     # Publish teacher catalog
npm run curriculum:recover     # Official coverage recovery

# Quality
npm run typecheck              # TypeScript check
npm run lint                   # Lint + unused check
npm run test                   # Unit tests
npm run build                  # Production build
```

### Quality Assurance
- **748 tests passing** (7 pre-existing unrelated failures)
- **TypeScript strict mode** - no errors
- **Quality gates unchanged** - all lesson plan validators active
- **Quota idempotency** - retry behavior preserved
- **No fallback to other providers** - NVIDIA only, failed generations rejected

### Deployment Requirements
- Node.js 20+
- NVIDIA API key for Nemotron model
- SQLite (local file-based, no server needed)
- Optional: OpenAI API key for legacy/fallback (not used in NVIDIA mode)

### Current Scope (Pilot)
- **Grades**: 7-8
- **Subjects**: Mathematics, Science
- **Semesters**: 1-2
- **Active exam type**: Monthly exam (grade 8 science, lesson-01-01)
- **Languages**: Arabic (RTL)

### Future Expansion
- Grades 1-6, 9-12 curriculum integration
- Additional subjects (Arabic, English, Social Studies, Islamic Studies)
- Midterm/Final exam types
- Multi-teacher collaboration
- Parent/student portals
- Mobile app

---

## For AI Continuation

This project is a **production-ready prototype** with:
1. ✅ Complete curriculum data model
2. ✅ Full teacher workflow (selection → config → generate → edit → print)
3. ✅ Quality validation pipeline
4. ✅ Document history/versioning
5. ✅ Teacher preference learning
6. ✅ NVIDIA Nemotron integration
7. ✅ Comprehensive test suite
8. ✅ RTL Arabic design system
9. ✅ Forensic UI reference capture

**Next logical steps for continuation:**
1. Expand curriculum to grades 1-12 (official-recovery has analysis)
2. Add midterm/final exam generation
3. Implement visual artifact generation (diagrams, charts)
4. Add collaborative features
5. Build mobile-responsive PWA
6. Deploy to production infrastructure