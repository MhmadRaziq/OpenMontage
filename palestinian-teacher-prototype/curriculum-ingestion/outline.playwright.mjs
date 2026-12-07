export default async function outline(page, books) {
  const output = {};
  for (const { bookId, toc } of books) {
    const seenAt = new Date().toISOString();
    try {
      const response = await page.goto(toc, { waitUntil: "domcontentloaded", timeout: 11000 });
      const status = response?.status();
      const url = page.url();
      if (!status || status >= 400) {
        output[bookId] = { url, status, seenAt, error: "Outline unavailable" };
        continue;
      }
      const outline = await page.evaluate(() => {
        const node = (element) => {
          const row = element.querySelector(":scope > .ln-node__row");
          const link = row?.querySelector(".ln-node__link");
          const label = link?.querySelector(".ln-node__label")?.textContent?.trim();
          const title = link?.querySelector(".ln-node__title")?.textContent?.trim();
          const type = element.classList.contains("ln-node--unit") ? "unit" : "lesson";
          const text = row?.querySelector(".ln-node__pages")?.textContent ?? "";
          const pages = [...text.matchAll(/[٠-٩۰-۹0-9]+/g)].map(([number]) => Number(number.replace(/[٠-٩۰-۹]/g, (digit) => String(digit.charCodeAt(0) & 15))));
          return [(type === "unit" ? [label,title].filter(Boolean).join(": ") : title ?? label),
            link?.href ?? null, pages[0] ?? null, pages[1] ?? pages[0] ?? null];
        };
        const visible = (el) => el.getClientRects().length > 0;
        const unitNodes = [...document.querySelectorAll(".ln-node--unit")].filter(visible);
        const lessons = [...document.querySelectorAll(".ln-node--lesson")].filter(visible);
        return {
          units: unitNodes.map((unit) => [...node(unit), lessons.filter((lesson) => lesson.closest(".ln-node--unit") === unit).map(node)]),
          unassigned: lessons.filter((lesson) => !lesson.closest(".ln-node--unit")).map(node),
        };
      });
      output[bookId] = { url, status, seenAt, ...outline };
    } catch (error) {
      output[bookId] = { url: toc, seenAt, error: String(error).split("\n")[0] };
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  return output;
}
