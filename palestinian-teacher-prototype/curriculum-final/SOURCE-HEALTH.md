# Official source health

Checked in Playwright on 2026-11-24. The dated observations and screenshots are in [evidence](evidence/).

| Source | Result | What the evidence supports |
|---|---|---|
| [Education Portal](https://elearn.edu.ps/) | HTTP 200 | Grade navigation and named Grade 10–12 paths. The linked branch pages support existing current assignments when the terms and validated editions agree. |
| [Grade 11 vocational table](https://elearn.edu.ps/11m/) | HTTP 200. Published 2021-02-16. | Historical Grade 11 branch, specialization, and term mapping. |
| [Grade 12 industrial library](https://elearn.edu.ps/c12/12in/cur12in/) | HTTP 200 | Graphic Design links to the validated pilot edition. Its term is unspecified. |
| [Grade 12 agricultural branch](https://elearn.edu.ps/c12agr/) | HTTP 200 | Both production specializations appear under Agriculture. Their Semester 1 textbook links were absent on the tabs and dedicated subject pages. |
| [Grade 12 Sharia branch](https://elearn.edu.ps/c12re/) | HTTP 200 | The Creed subject is listed. A validated official book was absent from the tab and the standalone branch library. |
| [Grade 11 Sharia reading tab](https://elearn.edu.ps/c11/11re/ar11-re1p2/) | HTTP 200. [Student PDF](https://elearn.azureedge.net/Books/c11/11re/ar11-re1p2.pdf) returned 404. | One confirmed assignment lacks an accessible verified book. |
| [Ministry general catalog](https://moe.edu.ps/pal-books) | HTTP 500 | Catalog unavailable through this endpoint during the check. |
| [Ministry Grade 12 listing](https://www.moe.edu.ps/class12/books) | HTTP 200 | Separate edition evidence. Files that differ from Portal copies require reconciliation. |
| [Ministry Yatta](https://www.moe.edu.ps/c/30830), [Kafr Ra'i](https://www.moe.edu.ps/c/30826), [Sinjil](https://www.moe.edu.ps/c/30580) | HTTP 200 | Evidence of school programs in 2026. |
| [Ministry Qalqilya](https://www.moe.edu.ps/c/30227) | HTTP 200. Published 2024-08-28. | Local historical evidence for Mobile Applications and Vehicle Body Repair/Paint. |
| [Ministry Gaza materials](https://www.moe.edu.ps/gaza/subjects) | HTTP 200 | Regional supplementary scope. |
| [E-School](https://www.eschool.edu.ps/) | HTTP 403 in ordinary browser navigation | Restricted during the check. |

The targeted checks included the official curriculum documents index, general curriculum framework, Grade 12 Ministry list, vocational information, and recent official school announcements. A national 2026/27 roster tying every Grade 11–12 specialization to a current textbook edition and semester remains unlocated. The earlier 11 broken alternative URLs remain in the audit with same-scope Portal alternatives. Only the Sharia link still blocks an independently confirmed requirement.
