import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

export const root = "curriculum-ingestion";
export const rights = "unverified_for_commercial_ai_use";
export const id = (prefix, ...parts) => prefix + "-" + createHash("sha256").update(JSON.stringify(parts)).digest("hex").slice(0, 20);
export const key = (...parts) => JSON.stringify(parts);
export const normalize = (value = "") => value.normalize("NFKC").replace(/[\u064b-\u065f\u0670\u0640]/g, "")
  .replace(/[أإآٱ]/g, "ا").replace(/ى/g, "ي").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
const gradeNames = ["الأول","الثاني","الثالث","الرابع","الخامس","السادس","السابع","الثامن","التاسع","العاشر","الحادي عشر","الثاني عشر"];
export const gradeLabel = (number) => "الصف " + gradeNames[number - 1];
export const semesterId = (n) => `semester-0${n}`;
export const gradeId = (n) => `grade-${String(n).padStart(2, "0")}`;
export const semesters = (scope) => scope === "both" ? [1, 2] : scope === "1" || scope === "2" ? [Number(scope)] : [];
const plainHttps = (url) => url.protocol === "https:" && !url.port && !url.username && !url.password;
export const officialHost = (url, publishedBy) => {
  try {
    const parsed = new URL(url);
    if (!plainHttps(parsed)) return false;
    if (/^(?:www\.)?(moe|eschool|elearn)\.edu\.ps$/.test(parsed.hostname)) return true;
    const publisher = publishedBy && new URL(publishedBy);
    if (!publisher || !plainHttps(publisher) || publisher.hostname !== "elearn.edu.ps") return false;
    return parsed.hostname === "elearn.azureedge.net" && /^\/Books\//i.test(parsed.pathname) ||
      parsed.hostname === "elearnps.blob.core.windows.net" && /^\/public\/(?:ElearnPs\/)?Books\//i.test(parsed.pathname);
  } catch {
    return false;
  }
};

export function resourceType(title, url = "") {
  const reference = normalize(title + " " + url.split("/").at(-1));
  if (/دليل (?:المعلم|المعلمين|المبحث)|teacher s guide|teacher guide/.test(reference)) return "teacher_guide";
  if (/رزم[ةه]|supplement|ماد[ةه] مقترح[ةه]|ملخصات|دوسيهات|الجدول الدوري للعناصر/.test(reference)) return "supplement";
  if (/activity book|كتاب الانشط[ةه]|كتاب النشاط/.test(reference)) return "activity_book";
  if (/workbook|كتاب التمارين|كراس[ةه] التمارين/.test(reference)) return "workbook";
  if (/reading book|reading plus|كتاب القراء[ةه]/.test(reference)) return "reading_book";
  if (/pupil s book|pupils book|كتاب الطالب/.test(reference)) return "pupil_book";
  return "student_textbook";
}

export function load(path, fallback) {
  if (!existsSync(path)) return fallback;
  return JSON.parse(readFileSync(path, "utf8"));
}
export function write(path, data) {
  mkdirSync(dirname(path), { recursive: true });
  const temp = path + "." + process.pid + ".tmp";
  writeFileSync(temp, data);
  renameSync(temp, path);
}
export function json(path, data) { write(path, JSON.stringify(data, null, 2) + "\n"); }
export function csv(path, data, fields) {
  const cell = (item) => {
    const value = item == null ? "" : Array.isArray(item) ? item.join(" | ") : String(item);
    return '"' + value.replace(/"/g, '""') + '"';
  };
  write(path, "\ufeff" + [fields.join(","), ...data.map((item) => fields.map((f) => cell(item[f])).join(","))].join("\r\n") + "\r\n");
}

export function scope(label) {
  const text = normalize(label);
  if (/الفصلان|الفصلين|الفصلين الدراسيين|العام كاملا|full year|both semesters/.test(text)) return "both";
  if (/الفصل (?:الدراسي )?الاول|(?:semester|term) 1/.test(text)) return "1";
  if (/الفصل (?:الدراسي )?الثاني|(?:semester|term) 2/.test(text)) return "2";
  return "unknown";
}

const subjectAliases = {
  mathematics: ["الرياضيات", "رياضيات"],
  arabic: ["اللغة العربية", "لغتنا الجميلة"],
  english: ["اللغة الإنجليزية", "English Language", "English for Palestine", "Pupil's Book", "English"],
  islamic: ["التربية الإسلامية"],
  christian: ["التربية المسيحية"],
  physics: ["الفيزياء"],
  chemistry: ["الكيمياء"],
  biology: ["الأحياء", "العلوم الحياتية"],
  technology: ["التكنولوجيا", "مبحث تكنولوجيا المعلومات"],
  science: ["العلوم والحياة"],
  general_science: ["العلوم العامة"],
  history: ["التاريخ"],
  geography: ["الجغرافيا"],
  social_studies: ["الدراسات الاجتماعية"],
};
const aliases = new Map(Object.entries(subjectAliases).flatMap(([slug, labels]) => labels.map((label) => [normalize(label), slug])));
export const subjectId = (label) => aliases.get(normalize(label)) ?? id("subject", normalize(label));
const sourceType = (source) => ({ moe: "official_moe", eschool: "official_eschool", ibnsina: "ibnsina_index", nerd: "nerd_index" })[source];
const trackAliases = {
  scientific: /^(?:الفرع )?(?:العلمي|علمي)$/,
  literary: /^(?:الفرع )?(?:الادبي|ادبي|العلوم الانسانية)$/,
  industrial: /^(?:الفرع )?(?:الصناعي|صناعي)$/,
  agricultural: /^(?:الفرع )?(?:الزراعي|زراعي)$/,
  sharia: /^(?:الفرع )?(?:الشرعي|شرعي)$/,
  entrepreneurship: /^(?:الفرع )?(?:ريادة الاعمال|الريادة والاعمال|الريادي|ريادي)$/,
  academic: /^(?:المسار )?(?:اكاديمي|الاكاديمي)$/,
  vocational: /^(?:المسار )?(?:مهني|المهني)$/,
  commercial: /^(?:الفرع )?(?:تجاري|التجاري)$/,
};
export function trackId(label) {
  const text = normalize(label);
  return Object.entries(trackAliases).find(([, pattern]) => pattern.test(text))?.[0] ?? id("track", text);
}

function indexOutline(toc) {
  const indexed = ([title, url, first, last], index) => ({
    title, order: index + 1, pageStart: null, pageEnd: null, printedPageStart: first, printedPageEnd: last,
    metadataSource: "third_party_index",
    url, extraction: "ibnsina_index", review: "auto_extracted",
  });
  return {
    units: (toc?.units ?? []).filter((entry) => entry[0]).map((entry, index) => ({
      ...indexed(entry, index), lessons: (entry[4] ?? []).filter((lesson) => lesson[0]).map(indexed),
    })),
    unassignedLessons: (toc?.unassigned ?? []).filter((entry) => entry[0]).map(indexed),
  };
}

export function compile(pages, pdf = {}, toc = {}) {
  const books = new Map();
  const tracks = new Map();
  const subjects = new Map();
  const gradeTracks = new Map();
  for (const page of pages) for (const observed of page.observedBranches ?? []) {
    const label = observed.title.replace(/^(?:الحادي عشر|الثاني عشر)\s*[-–/]\s*/, "");
    const grade = page.job.grade ?? (/^الحادي عشر/.test(observed.title) ? 11 : /^الثاني عشر/.test(observed.title) ? 12 : null);
    if (!grade || !["moe", "eschool"].includes(page.job.source)) continue;
    const track = trackId(label.replace("ريادةالأعمال", "ريادة الأعمال"));
    const textbookListing = page.job.grade === 12 && page.job.kind === "select_catalog";
    const listing = { grade, track, label, source: page.finalUrl, textbookListing };
    gradeTracks.set(key(grade, track, page.finalUrl), listing);
    tracks.set(track, { id: track, label, official: true });
  }
  const rows = [];
  const conflicts = [];
  const duplicates = [];
  const nerdContexts = new Map();
  for (const page of pages) for (const child of page.children ?? []) {
    if (child.source === "nerd" && child.kind === "subject") {
      const contexts = nerdContexts.get(child.url) ?? new Map();
      contexts.set(child.track ?? "", child);
      nerdContexts.set(child.url, contexts);
    }
  }
  const raw = pages.flatMap((page) => (page.books ?? []).flatMap((entry) => {
    const contexts = page.job.source === "nerd" ? nerdContexts.get(page.job.url) : undefined;
    return (contexts ? [...contexts.values()] : [entry]).map((context) => ({
      ...entry, track: context.track ?? null, trackLabel: context.trackLabel ?? entry.trackLabel ?? null,
      discovered_from: page.finalUrl ?? page.job.url, source: page.job.source, seenAt: page.seenAt,
    }));
  })).filter((entry) => Number.isInteger(entry.grade) && entry.grade >= 1 && entry.grade <= 12 && entry.title && entry.subjectLabel &&
    !(entry.source === "nerd" && /^(?:دوسيهات|ملخصات|اوراق عمل|نماذج امتحان|مذكرات)\s/u.test(normalize(entry.title))));
  const officialSourceNames = new Set(["moe", "eschool"]);
  const declared = (item) => [item.scope, scope(item.semesterLabel), scope(item.title)]
    .find((value) => value && value !== "unknown");
  const listingIdentity = (item) => key(item.grade, item.track ?? (item.trackLabel ? trackId(item.trackLabel) : null),
    subjectId(item.subjectLabel), item.url);
  const indexedTerms = new Map();
  for (const item of raw) {
    const term = declared(item);
    if (!officialSourceNames.has(item.source) || item.kind !== "textbook" || !term) continue;
    const k = listingIdentity(item);
    const options = indexedTerms.get(k) ?? new Set();
    options.add(term);
    indexedTerms.set(k, options);
  }
  const unique = new Set();
  for (const item of raw.sort((a, b) => ["moe", "eschool", "ibnsina", "nerd"].indexOf(a.source) - ["moe", "eschool", "ibnsina", "nerd"].indexOf(b.source))) {
    const official = (item.source === "moe" || item.source === "eschool") && item.kind !== "supplement";
    const downloadable = official && item.kind === "textbook" && officialHost(item.url, item.discovered_from) && new URL(item.url).pathname.toLowerCase().endsWith(".pdf");
    const track = item.track || (item.trackLabel ? trackId(item.trackLabel) : null);
    const subject = subjectId(item.subjectLabel);
    const listedKind = item.resourceType ?? resourceType(item.title, item.url);
    const kind = (downloadable ? pdf[item.url]?.resourceType : null) ?? listedKind;
    const declaredScope = declared(item);
    const otherTerms = downloadable ? indexedTerms.get(listingIdentity(item)) : undefined;
    const matchingTerm = otherTerms?.has("both") ? "both" : otherTerms?.size === 1 ? [...otherTerms][0] : undefined;
    const inherited = !declaredScope && matchingTerm;
    const semester = declaredScope ?? matchingTerm ?? (downloadable ? pdf[item.url]?.semesterScope : undefined) ?? "unknown";
    const signature = key(item.source, item.grade, track, subject, item.title, semester, item.url, item.discovered_from);
    if (unique.has(signature)) continue;
    unique.add(signature);
    if (track && item.trackLabel) {
      if (!tracks.has(track) || official && !tracks.get(track).official)
        tracks.set(track, { id: track, label: item.trackLabel, official });
      gradeTracks.set(key(item.grade, track, item.discovered_from), {
        grade: item.grade, track, label: item.trackLabel, source: item.discovered_from, textbookListing: official,
      });
    }
    if (!subjects.has(subject)) subjects.set(subject, { id: subject, label: item.subjectLabel, officialLabel: official ? item.subjectLabel : null });
    else if (official) subjects.get(subject).officialLabel ??= item.subjectLabel;

    // A reader ID or exact official document URL identifies a book across track listings.
    // Generic aggregator URLs point at lists, so each advertised entry retains its own identity.
    const bookKey = item.source === "ibnsina" && item.bookId ? key(item.source, item.bookId) :
      downloadable ? key("official-file", item.url) :
      key(item.source, item.grade, subject, normalize(item.title), semester, item.url);
    const observedId = id("ps-book", bookKey);
    const file = downloadable ? pdf[item.url] : undefined;
    const bookId = file?.checksum ? id("ps-edition", observedId, file.checksum) : observedId;
    let book = books.get(bookId);
    if (!book) {
      const indexed = indexOutline(toc[item.bookId]);
      book = {
        id: bookId, observedId, grade: item.grade, subjectId: subject, title: item.title, semesterScope: semester,
        titleEn: /[\u0600-\u06ff]/.test(item.title) ? null : item.title, editionLabel: file?.editionLabel ?? null, academicYearId: null,
        publisher: null, organization: official ? item.source === "moe" ? "وزارة التربية والتعليم العالي" : "eSchool" : null,
        rights, official, downloadable, canonicalUrl: downloadable ? file?.finalUrl ?? item.url : null,
        resourceType: kind, metadataSource: official ? "official_listing" : "third_party_index",
        status: file?.status ?? (official ? "discovered" : "manual_review"),
        sources: [], trackIds: [], bookId: item.bookId ?? null, tocUrl: item.toc ?? null,
        file: file?.checksum ? file : null, units: file?.units?.length ? file.units : indexed.units,
        unassignedLessons: indexed.unassignedLessons,
      };
      books.set(bookId, book);
    }
    if (track && !book.trackIds.includes(track)) book.trackIds.push(track);
    if (item.scopeAssignment) {
      book.scopeAssignments ??= [];
      if (!book.scopeAssignments.some((assignment) => assignment.id === item.scopeAssignment.id))
        book.scopeAssignments.push(item.scopeAssignment);
    }
    if (book.grade !== item.grade) conflicts.push({ grade: item.grade, track, subject, book_id: bookId,
      kind: "same_identity_grade", evidence: [book.grade, item.grade, item.discovered_from] });
    if (official && book.title !== item.title && normalize(book.title) !== normalize(item.title))
      conflicts.push({ grade: item.grade, track, subject, book_id: bookId, kind: "official_title_variant",
        evidence: [book.title, item.title, item.discovered_from] });
    if (semester !== book.semesterScope && semester !== "unknown") {
      if (book.semesterScope === "unknown") book.semesterScope = semester;
      else conflicts.push({ grade: item.grade, track, subject, book_id: bookId, kind: "same_identity_semester", evidence: [book.semesterScope, semester, item.discovered_from] });
    }
    const url = {
      id: id("source", bookId, item.source, item.url, item.discovered_from),
      type: sourceType(item.source), url: item.url, from: item.discovered_from, official,
      canonical: downloadable, seenAt: item.seenAt, finalUrl: file?.finalUrl ?? null,
      status: file?.httpStatus ?? null, contentType: file?.contentType ?? null, verifiedAt: file?.verifiedAt ?? null,
    };
    if (!book.sources.some((entry) => entry.id === url.id)) book.sources.push(url);
    if (item.source === "nerd" && item.url && !officialHost(item.url) && !new URL(item.url).hostname.endsWith("nerd.ps")) {
      const fallback = { ...url, id: id("fallback", bookId, item.url, item.discovered_from), type: "fallback_candidate" };
      if (!book.sources.some((entry) => entry.id === fallback.id)) book.sources.push(fallback);
    }
    rows.push({
      grade: item.grade, grade_label_ar: gradeLabel(item.grade), track_id: track,
      track_label_ar: item.trackLabel, subject_id: subject, subject_label_ar: item.subjectLabel,
      book_title: item.title, expected: true, semester, discovered_from: item.discovered_from,
      source: sourceType(item.source), source_url: item.url, official_source_found: downloadable,
      official_url: downloadable ? item.url : "", fallback_url: official ? "" : item.url,
      status: downloadable ? file?.status ?? "discovered" : official ? "official_metadata_only" : "index_only",
      resource_type: kind, metadata_source: official ? "official_listing" : "third_party_index", book_id: bookId,
      notes: [item.semesterLabel, inherited ? "Same official file and scope was listed with an explicit semester on another government page." : ""].filter(Boolean).join(" · "),
    });
  }

  const groups = new Map();
  for (const row of rows) {
    const groupKey = key(row.grade, row.track_id, row.subject_id);
    const group = groups.get(groupKey) ?? [];
    group.push(row);
    groups.set(groupKey, group);
  }
  const matrix = [];
  for (const group of groups.values()) {
    const first = group[0];
    const officialScopes = [...new Set(group.filter((row) => row.official_source_found).map((row) => row.semester))];
    const indexScopes = [...new Set(group.filter((row) => !row.official_source_found).map((row) => row.semester))];
    if (officialScopes.length && indexScopes.length && indexScopes.some((s) => !officialScopes.includes(s)))
      conflicts.push({ grade: first.grade, track: first.track_id, subject: first.subject_id, kind: "cross_source_scope", evidence: [officialScopes.join("|"), indexScopes.join("|"), ...new Set(group.map((row) => row.discovered_from))] });
    for (const semester of [1, 2, ...(group.some((row) => row.semester === "unknown") ? ["unknown"] : [])]) {
      const related = group.filter((row) => semester === "unknown" ? row.semester === "unknown" : semesters(row.semester).includes(semester));
      const options = [...new Set(related.map((row) => row.book_id))].map((value) => books.get(value));
      const officialBooks = options.filter((book) => book.downloadable);
      const usable = officialBooks.filter((book) => book.file);
      const status = semester === "unknown" ? "manual_review" : !options.length ? "missing" :
        !officialBooks.length ? "index_only" : officialBooks.every((book) => book.status === "broken") ? "broken_link" :
          officialBooks.length === usable.length && options.every((book) => book.official) ? "complete_official" : "official_partial";
      matrix.push({
        id: id("offering", first.grade, first.track_id, semester, first.subject_id),
        grade: first.grade, track: first.track_id, semester, subject: first.subject_id,
        expected: related.length > 0, official_found: officialBooks.length,
        book_count: options.length, downloaded: usable.length, validated: usable.length,
        parsed: usable.filter((book) => book.file.textStatus === "parsed").length, status,
        books: options.map((book) => book.id),
      });
    }
  }
  const byChecksum = new Map();
  for (const book of books.values()) if (book.file) {
    const same = byChecksum.get(book.file.checksum) ?? [];
    same.push(book);
    byChecksum.set(book.file.checksum, same);
  }
  for (const [checksum, matching] of byChecksum) if (matching.length > 1)
    duplicates.push({ kind: "exact_duplicate", checksum, books: matching.map((book) => book.id) });
  const probable = new Map();
  for (const book of books.values()) {
    const comparableTitle = normalize(book.title).replace(/ (?:الجزء|الفصل) (?:الاول|الثاني)(?: والثاني)?$| الفصلان الاول والثاني$/u, "");
    const groupKey = key(book.grade, book.trackIds.slice().sort(), book.subjectId, comparableTitle, book.semesterScope);
    const set = probable.get(groupKey) ?? [];
    set.push(book);
    probable.set(groupKey, set);
  }
  for (const matching of probable.values()) if (matching.length > 1) {
    const checksums = [...new Set(matching.map((book) => book.file?.checksum).filter(Boolean))];
    const pageCounts = [...new Set(matching.map((book) => book.file?.pageCount).filter(Boolean))];
    if (checksums.length === 1 && matching.every((book) => book.file)) continue;
    duplicates.push({ kind: checksums.length > 1 || pageCounts.length > 1 ? "different_edition" : "probable_duplicate",
      checksum: "", books: matching.map((book) => book.id) });
  }
  return { books: [...books.values()], subjects: [...subjects.values()], tracks: [...tracks.values()], gradeTracks: [...gradeTracks.values()], rows, matrix, conflicts, duplicates };
}
