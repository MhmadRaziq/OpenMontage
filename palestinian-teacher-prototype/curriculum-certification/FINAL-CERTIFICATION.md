NOT YET COMPLETE

# Palestinian textbook certification

Certification date — 24 November 2026. The existing catalog and private file store were audited in place. No textbooks were added and no database records were removed.

| Measure | Result |
| --- | ---: |
| Official grades represented | 12 |
| Main navigation paths, counted by grade | 14 |
| Additional Grade 11 branches named in the vocational textbook catalog | 2 |
| Specialization scopes with official textbook evidence | 35 |
| Observed core textbook requirements | 356 |
| Verified database matches | 257 |
| Core requirements without a verified database match | 99 |
| Reachable PDFs without an ingested, exact-scope record | 61 |
| Core requirements with a broken link and no verified replacement | 1 |
| Core requirements needing manual review | 37 |
| Distinct broken official URLs, including alternate library links | 12 |
| Database extra scope records across 388 editions | 514 |

The denominator is the **observed official inventory**, not a confirmed national roster for the 2026–27 academic year. The Grade 11 vocational table explicitly says it was updated on 16 February 2021. Its 61 reachable, un-ingested books are included provisionally because it is a live official textbook listing. Current assignment of each vocational title and track remains a blocker. Of the 35 scoped specializations, 32 occur in that Grade 11 table and three in the Grade 12 Portal listings. Some labels are specialty-specific titles rather than a separate official enrollment roster. [Grade 11 vocational textbook table](https://elearn.edu.ps/11m/) · [Grade 12 agricultural listing](https://elearn.edu.ps/landing3/c12agr/) · [Grade 12 industrial library](https://elearn.edu.ps/c12/12in/cur12in/)

## What the official sites establish

- The Portal publishes both semesters for Grades 1–9. The observed core matches are 11/11 each for Grades 1–2, 13/13 each for Grades 3–4, and 16/16 each for Grades 5–9. Grade 10 publishes academic and vocational paths, with 16/16 and 13/13 matches in their observed core lists. The Grade 10 library provides shared-subject evidence but did not establish a separate set of named specialization textbook requirements. [Grade navigation](https://elearn.edu.ps/oer/) · [Grade 10 textbook library](https://elearn.edu.ps/c10-cur10/)
- The Portal’s main navigation shows scientific, industrial, agricultural, literary, Sharia and entrepreneurial branches at Grades 11 and 12. Grade 11’s dated vocational table also names hospitality and home economics as branches, with specialty titles beneath them. The Ministry’s Grade 12 book page shows five branches and omits agriculture, which the Portal lists. Grade 12 home economics has official Gaza package and historical exam evidence, with no verified current national textbook list. Grade 12 hospitality has historical exam evidence and lacks a verified current national textbook list. [Education Portal](https://elearn.edu.ps/) · [Grade 12 Portal libraries](https://elearn.edu.ps/cir12/) · [Ministry Grade 12 list](https://www.moe.edu.ps/class12/books) · [Gaza packages](https://www.moe.edu.ps/gaza/subjects) · [Ministry 2021 exam results](https://moe.edu.ps/c/12970)
- The Ministry’s general book index returned HTTP 500 during the check. The Ministry also announced work on textbook revisions and digital skills. The available program and admissions notices do not identify a current edition for every subject or prove that every vocational specialization is represented. [Ministry general index](https://moe.edu.ps/pal-books) · [Ministry curriculum update](https://www.moe.edu.ps/c/30670)

## Counting and verification

A requirement is a book assignment for a grade, branch and specialization, with its applicable semester. Annual books count once in the inventory and appear in both semester nodes of the tree. A shared file can satisfy separate official branch assignments. A validated local file counts when its official URL, recorded checksum, page count, private file path, grade, branch and semester agree. This audit checked references and local file presence against the prior validation records. Playwright checked HTTP headers for 84 gap URLs. A reachable PDF header establishes availability for follow-up ingestion. Different files for a potentially overlapping official listing stay visible as edition conflicts. [Certification matrix](current-official-matrix.csv) · [Official edition conflicts](official-edition-conflicts.csv) · [Playwright asset checks](evidence/asset-checks.json)

Core coverage is **257/356 (72.2%)** for student textbooks, assigned reading books and specialization textbooks. Coverage for all resources observed on the checked textbook pages is **257/360 (71.4%)**, including four reference-table assignments. A workbook, teacher guide or other resource has its own resource type when found. The public textbook surfaces do not establish the full universe of workbooks, guides or open educational resources. The **170 distinct Gaza package entries** are listed separately. [Official tree](OFFICIAL-EXPECTED-TREE.json) · [Gaza package inventory](gaza-program-resources.csv)

## Remaining blockers

1. **Grade 11 vocational textbook files** — 50 industrial, six hospitality, three home economics and two agricultural requirements have reachable PDFs with no ingested exact-scope match. Confirm their current assignments using an academic-year-specific vocational roster. [Missing requirements](OFFICIAL-MISSING.csv) · [Branch and specialization details](BRANCH-CERTIFICATION.md)
2. **Grade 11 Sharia, Semester 2 Arabic reading and grammar** — the textbook control is present and the published PDF returns 404. The other 11 broken URLs are Grade 11 industrial library alternatives with validated books linked by the branch tabs for those subject scopes. The alternative editions’ equivalence remains unverified. [Broken URL register](broken-official-links.csv)
3. **Official edition and semester decisions** — 34 alternate listing records need reconciliation. The selected core requirements include 37 manual-review items, including three controls without usable PDFs. Those three are Grade 12 agricultural plant and animal production and Grade 12 Sharia creed. Semester 2 agricultural specialization coverage is unestablished. The Grade 12 entrepreneurship Christian education tab links the accounting PDF. Its separate library listing does not state a semester. [Missing requirements](OFFICIAL-MISSING.csv) · [Official edition conflicts](official-edition-conflicts.csv)
4. **Branch labels in the prior database** — Grade 11 مهني is a vocational umbrella. Grade 12 تجاري and unscoped Grade 11 rows are index classifications. Unscoped Grade 10 labels point to a real shared-subject concept, with individual index rows still requiring proof. Grade 12 تكنولوجي has official historical evidence and current applicability is unconfirmed. These labels are classified in the audit export, with the stored records retained. [Scope decisions](DATABASE-SCOPE-CLASSIFICATIONS.csv) · [Database extras](DATABASE-EXTRAS.csv)

## Certification records

- [Grade results](GRADE-CERTIFICATION.md) · [Branch and specialization results](BRANCH-CERTIFICATION.md)
- [Grades 1–4 navigation](evidence/grades-1-4-navigation.png) · [Grades 5–10 navigation](evidence/grades-5-10-navigation.png) · [Grade 10 academic](evidence/grade-10-academic.png) · [Grade 10 vocational](evidence/grade-10-vocational.png)
- [Grade 11 navigation](evidence/grade-11-branches.png) · [Grade 12 navigation](evidence/grade-12-branches.png) · [Grade 11 vocational table and date](evidence/grade-11-specialization-books.png) · [Grade 12 agriculture](evidence/grade-12-agricultural.png) · [Grade 12 industrial library](evidence/grade-12-industrial-library.png)
