# Palestinian Official Exam Header — Sources and Visual Reference

Retrieval date: **2026-11-30** (local captures under `tmp/emblem-research/`, file timestamps 2026-11-30)

## Authoritative emblem source

- Primary legal source: Palestinian Official Gazette / electronic legislation portal, **Decree No. (3) of 2013 on adopting the emblem of the State of Palestine**
  - Details page: <https://mjr.ogb.gov.ps/Decrees/Details/22630>
  - Direct Gazette PDF indexed by the portal: <https://mjr.ogb.gov.ps/Decrees/Download/?p=ff7d468c-dd3c-470c-ad96-4464b9ec18a0.pdf>
  - The decree adopts the “Arab eagle” as the State of Palestine emblem, together with the Palestinian flag and the Arabic name **“فلسطين”** inside the emblem. It also includes the construction sheet and color specifications.
- Practical emblem artwork source: Palestinian Ministry of Education and Higher Education official website
  - Ministry page linking the asset: <https://www.moe.edu.ps/homemoe>
  - Emblem-only image: <https://www.moe.edu.ps/landpageassets/img/moe.png>
  - Home page using the Ministry lockup: <https://www.moe.edu.ps/>

## Final local asset

- Asset path: `public/assets/exam/palestinian-emblem.png`
- Derivation: cropped to the emblem-only artwork from the official Ministry image above, with the Ministry’s gold non-flag artwork converted to black. The Palestinian flag shield and the Arabic **“فلسطين”** remain unchanged.
- Dimensions: **453 × 615 px**, RGBA PNG.
- Background: transparent alpha channel; no surrounding white canvas.
- Authority text baked into the image: **none**. Any ministry/authority wording remains document text only and is not rendered by default for school-generated exams.
- Removed asset: `public/assets/exam/palestinian-eagle.svg` (previous decorative/generic eagle) was deleted.
- No AI-generated emblem was used.

## Real Tawjihi header reference

- Official Palestinian Educational Portal past Tawjihi papers, linked from the Ministry site:
  - Index: <https://elearn.edu.ps/exams12/>
  - Example archive used for visual structure: 2023 Scientific Branch, first session, Life Sciences:
    `https://elearnps.blob.core.windows.net/public/ElearnPs/.../العلوم الحياتية_ العلمي_ الدورة الاولى2023.pdf`
    (linked from <https://elearn.edu.ps/exams12/>)
- Additional Ministry guidance PDF: <https://www.moe.edu.ps/uploads/Guidance26-7-2026.pdf>

### Observed official Tawjihi conventions

- Palestinian state emblem centered in the header.
- Authority/context information on the right: **دولة فلسطين**, ministry, national center/general administration, branch/subject.
- Center contains the emblem, **بسم الله الرحمن الرحيم** where used, the centered exam title and session/year line.
- Left contains **اليوم**, **التاريخ**, exam duration, and total marks.
- Formal outer and header separators/borders.
- Instructions/notes immediately beneath the header.
- A4 portrait paper.

## School-generated adaptation implemented here

Our documents keep the Palestinian formal visual identity but remain explicitly school-generated:

- Right column: school name, directorate, subject, grade.
- Center column: Palestinian emblem, exam type, subject, semester, academic year.
- Left column: day, date, duration, mark; day/date are blank write-in fields by default.
- Below: unit and lesson as separate spans, then student name and section, then instructions.
- RTL Arabic throughout.
- No default rendering of Ministry issuance wording such as **وزارة التربية والتعليم العالي**, **المركز الوطني للامتحانات**, **الإدارة العامة للامتحانات**, or **امتحان شهادة الدراسة الثانوية العامة**.
- `headerAuthorityMode` currently supports only `school`; `authorized_official` is reserved and throws rather than rendering.

## Renderer contract

- One canonical renderer powers both surfaces: `renderFormalExamHeaderHtml` in `src/document-engine/exam-header.ts`.
- Exam builder preview in `src/main.tsx` calls that renderer.
- Final exam renderer in `src/document-engine/renderer.ts` calls that renderer.
- Worksheet V2.1 uses its own light worksheet header and never renders the emblem.
- Print CSS keeps the emblem at 76 px height, `width: auto`, `object-fit: contain`, aspect ratio preserved, inside the existing A4 print stylesheet.
