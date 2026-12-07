// Read only published subject tabs and book links on the Ministry-linked Education Portal.
export default async function observe(page, jobs) {
  const output = [];
  for (const job of jobs) {
    const seenAt = new Date().toISOString();
    try {
      const response = await page.goto(job.url, { waitUntil: "domcontentloaded", timeout: 13000 });
      const status = response?.status();
      const finalUrl = page.url();
      if (!status || status >= 400) {
        output.push({ job, status, finalUrl, seenAt, error: "http_" + status });
        continue;
      }
      // Open a regular public subject tab when the page exposes the control.
      const firstSubject = page.locator(".vc_tta-tabs-container a[data-vc-tabs]")
        .filter({ hasNotText: /اختر المبحث|الفصل/ }).first();
      if (job.grade && await firstSubject.isVisible()) await firstSubject.click({ timeout: 2500 }).catch(() => {});
      const result = await page.evaluate((job) => {
        const label = (e) => (e?.textContent ?? "").trim().replace(/\s+/g, " ");
        const pathOf = (node) => new URL(node.href).pathname;
        const links = [...document.querySelectorAll("a[href]")].filter((a) => a.href.startsWith("https://"));
        const children = links.flatMap((a) => {
          const u = new URL(a.href);
          const match = pathOf(a).match(/^\/(?:landing3\/)?c(1[0-2]|[1-9])([a-z_]+)?\/?$/i);
          if (u.hostname !== "elearn.edu.ps" || u.hash || !match) return [];
          return [{ source: "moe", kind: "education_portal", grade: Number(match[1]), url: a.href }];
        });
        const tabs = [];
        const books = [];
        const title = (document.body.innerText.match(/[^\n]*(?:مباحث الصف|مباحث صف|كتب المنهاج)[^\n]*/u)?.[0] ?? document.title).trim();
        let trackLabel = null;
        if (job.grade >= 10) {
          const pattern = /العلوم الإنساني[ةه]|علوم إنساني[ةه]|الاقتصاد المنزلي|ريادة\s*الأعمال|الريادة والأعمال|الصناعي|الزراعي|الشرعي|الريادي|الأدبي|العلمي|أكاديمي|صناعي|زراعي|شرعي|ريادي|أدبي|علمي|مهني/u;
          trackLabel = (title.match(pattern) ?? document.title.match(pattern))?.[0] ?? null;
        }
        const bookLabel = /(?:تحميل|تنزيل|عرض|فتح|قراءة)\s*(?:الكتاب|كتاب الطالب)|pupil.?s book|activity book|workbook|reading book|student.?s book/u;
        const supplemental = /دليل|إجابات|ورقة عمل|اوراق عمل|رزمة|مراجعة|امتحان|اختبار/u;
        for (const group of document.querySelectorAll(".vc_tta.vc_tta-tabs")) {
          const top = [...group.querySelectorAll(":scope > .vc_tta-tabs-container a[data-vc-tabs]")];
          const tabSemester = group.classList.contains("m1") ? "1" : group.classList.contains("m2") ? "2" : "unknown";
          const panels = [...group.querySelectorAll(":scope > .vc_tta-panels-container > .vc_tta-panels > .vc_tta-panel")];
          for (const tab of top) {
            const rawSubject = label(tab).split("|")[0].trim();
            const section = panels.find((panel) => "#" + panel.id === tab.getAttribute("href"));
            if (!section || !rawSubject || /اختر|الفصل\s*[١٢12]\s*$/.test(rawSubject)) continue;
            tabs.push({ subject: rawSubject, semester: tabSemester, href: new URL(tab.getAttribute("href"), location.href).href });
            const downloads = [...section.querySelectorAll("a[href]")].filter((a) => {
              const text = label(a).toLowerCase();
              return a.href.startsWith("https://") && bookLabel.test(text) && !supplemental.test(text);
            });
            for (const a of downloads) {
              const text = label(a);
              const semester = /سنوي|الفصلان|الفصلين|both semesters/u.test(text) ? "both" :
                /فصل\s*(?:ال)?أول|الفصل\s+الأول/u.test(text) ? "1" :
                /فصل\s*(?:ال)?ثاني|الفصل\s+الثاني/u.test(text) ? "2" : tabSemester;
              const resourceType = /workbook|activity book|كتاب الأنشطة|كتاب النشاط/u.test(text.toLowerCase()) ? "workbook" :
                /reading book|كتاب القراءة/u.test(text.toLowerCase()) ? "reading_book" :
                /pupil.?s book|كتاب الطالب/u.test(text.toLowerCase()) ? "pupil_book" : "student_textbook";
              books.push({ grade: job.grade, trackLabel, subjectLabel: rawSubject,
                title: rawSubject + (resourceType === "student_textbook" ? "" : " · " + text),
                semesterLabel: text, scope: semester, url: a.href, kind: "textbook", resourceType,
                tabHref: new URL(tab.getAttribute("href"), location.href).href });
            }
          }
        }
        return { title, trackLabel, tabs, children, books };
      }, job);
      output.push({ job, status, finalUrl, seenAt, ...result });
    } catch (error) {
      output.push({ job, seenAt, error: String(error).split("\n")[0] });
    }
    await new Promise((resolve) => setTimeout(resolve, 260));
  }
  return output;
}
