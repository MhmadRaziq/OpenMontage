// This same browser routine runs in Playwright MCP and in the resumable CLI.
export default async function discover(page, jobs) {
  const results = [];
  for (const job of jobs) {
    const seenAt = new Date().toISOString();
    try {
      const response = await page.goto(job.url, { waitUntil: "domcontentloaded", timeout: 12000 });
      const status = response?.status() ?? null;
      const finalUrl = page.url();
      if (status >= 400) {
        results.push({ job, status, finalUrl, seenAt, error: "http_" + status });
        continue;
      }
      if (job.source === "moe" && new URL(finalUrl).pathname === "/homemoe") {
        const menu = page.getByText("Menu", { exact: true }).first();
        if (await menu.count() && await menu.isVisible()) await menu.click({ timeout: 1800 }).catch(() => {});
      }
      const branchRows = [];
      if (job.source === "moe" && job.kind === "select_catalog") {
        for (const option of await page.locator("select option").evaluateAll((items) =>
          items.filter((item) => item.value).map((item) => ({ value: item.value, title: item.textContent.trim() })))) {
          await page.locator("select").selectOption(option.value);
          const visibleRows = await page.locator("table tbody tr:visible").evaluateAll((rows) => rows.map((row) => ({
            title: row.cells[1]?.innerText.trim(), url: row.querySelector("a[href]")?.href,
          })).filter((row) => row.title && row.url));
          branchRows.push({ ...option, rows: visibleRows });
        }
      }
      if (job.kind === "subject") {
        await page.locator("h1").waitFor({ timeout: 3500 }).catch(() => {});
      }
      const result = await page.evaluate(({ job, finalUrl }) => {
        const tidy = (text) => (text ?? "").trim().replace(/\s+/g, " ");
        const links = (root) => [...root.querySelectorAll("a[href]")].filter((a) => a.getClientRects().length && a.href.startsWith("https://"));
        const label = (node) => tidy(node?.innerText ?? node?.textContent);
        const children = [];
        const books = [];
        const title = label(document.querySelector("h1")) || document.title;
        if (job.source === "ibnsina") {
          for (const a of links(document)) {
            const path = new URL(a.href).pathname;
            const match = path.match(/^\/ar\/grades\/\d+-\d+\/grade-(\d+)(?:-([a-z]+)|\/([a-z]+))?$/);
            if (!match || a.hash) continue;
            const [, number, gradeTrack, upperTrack] = match;
            const track = gradeTrack || upperTrack || null;
            const grade = Number(number);
            const heading = label(a).split(" ").slice(-1).join(" ");
            children.push({ source: job.source, kind: "grade", url: a.href, grade, track, trackLabel: upperTrack ? heading : null });
          }
          for (const row of document.querySelectorAll(".gr-shelf__item")) {
            const a = row.querySelector("a.gr-book");
            const heading = row.closest(".gr-books__subject")?.querySelector("h2,h3,h4");
            if (!a || !row.getClientRects().length || !heading) continue;
            const bookId = new URL(a.href).pathname.split("/").at(-1);
            const toc = [...document.querySelectorAll('.ihub-book__links')].find((group) =>
              [...group.querySelectorAll('a')].some((item) => item.href === a.href))
              ?.querySelector('a[href*="/learn/book/"]')?.href;
            books.push({ grade: job.grade, track: job.track, trackLabel: job.trackLabel || (job.track ? title.split(/[–—]/).at(-1)?.trim() : null),
              subjectLabel: label(heading), title: a.getAttribute("aria-label") || label(a),
              semesterLabel: label(row.querySelector(".gr-book__meta")), url: a.href, bookId, toc });
          }
        }
        if (job.source === "nerd") {
          for (const a of links(document)) {
            const path = new URL(a.href).pathname;
            const gradeMatch = path.match(/^\/grade\/(\d+)(?:\/([a-z-]+))?$/);
            const trackMatch = path.match(/^\/tawjihi\/([a-z-]+)$/);
            if (path === "/tawjihi") children.push({ source: job.source, kind: "grade", grade: 12, url: a.href });
            if (trackMatch) children.push({ source: job.source, kind: "grade", grade: 12, track: trackMatch[1], trackLabel: tidy(a.innerText.split("\n")[0]), url: a.href });
            if (gradeMatch) {
              const [, value, subject] = gradeMatch;
              const grade = Number(value);
              if (subject) {
                if (job.kind !== "grade" || grade !== job.grade) continue;
                const lines = a.innerText.split("\n").map(tidy).filter(Boolean);
                children.push({ source: job.source, kind: "subject", grade, subject, subjectLabel: lines.at(-2),
                  track: job.track, trackLabel: job.trackLabel, url: a.href });
              } else children.push({ source: job.source, kind: "grade", grade, url: a.href });
            }
          }
          if (job.kind === "subject") for (const card of document.querySelectorAll(".card")) {
            const h = card.querySelector("h4");
            const a = links(card)[0];
            if (!h || !a || !/\bPDF\b/i.test(label(card))) continue;
            books.push({ grade: job.grade, track: job.track, trackLabel: job.trackLabel, subject: job.subject,
              subjectLabel: title || job.subjectLabel, title: label(h), semesterLabel: label(h),
              attributedTo: label(h.nextElementSibling?.querySelector("span")), url: a.href });
          }
        }
        if (job.source === "moe" || job.source === "eschool") {
          for (const a of links(document)) {
            const text = label(a);
            const url = new URL(a.href);
            if (!url.hash && /^(?:www\.)?(moe|eschool)\.edu\.ps$/.test(url.hostname) &&
                (/الكتب|المناهج|المقررات|القطاع|قطاع التربية/.test(text) || /\/(?:pal-books|homemoe|pcdc|class12|gaza)(?:\/|$)/.test(url.pathname)))
              children.push({ source: url.hostname.includes("eschool") ? "eschool" : "moe",
                kind: url.pathname === "/class12/books" || url.pathname === "/gaza/subjects" ? "select_catalog" : "root",
                ...(url.pathname === "/class12/books" ? { grade: 12 } : {}), url: a.href });
          }
          const panels = [...document.querySelectorAll("button")].filter((button) => /الصف|علمي|صناعي|شرعي|إنسانية/.test(label(button)));
          const anchors = links(document).filter((a) => new URL(a.href).pathname.toLowerCase().endsWith(".pdf"));
          return { title, children, books, panels: panels.map(label), pdfLinks: anchors.map((a) => [label(a), a.href]), visibleText: label(document.body).slice(0, 300) };
        }
        return { title, children, books };
      }, { job, finalUrl });
      const textbook = job.kind === "select_catalog" && job.grade === 12;
      if (textbook) for (const branch of branchRows)
        for (const book of branch.rows) result.books.push({
          ...book, grade: job.grade, trackLabel: branch.title,
          subjectLabel: book.title, semesterLabel: "", kind: "textbook",
        });
      const observedBranches = branchRows.map(({ title, rows }) => ({ title, count: rows.length }));
      results.push({ job, status, finalUrl, seenAt, ...result, ...(observedBranches.length ? { observedBranches } : {}) });
    } catch (error) {
      results.push({ job, status: null, seenAt, error: String(error).split("\n")[0] });
    }
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  return results;
}
