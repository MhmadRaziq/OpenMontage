import { readFileSync, readdirSync, writeFileSync, existsSync } from "node:fs";
import { createHash } from "node:crypto";

const root = new URL("./", import.meta.url);
const read = (path) => JSON.parse(readFileSync(new URL(path, root), "utf8"));
const write = (path, data) => writeFileSync(new URL(path, root), data);
const json = (path, data) => write(path, JSON.stringify(data, null, 2) + "\n");
const evidence = readdirSync(new URL("evidence/", root)).filter((path) =>
  path.endsWith(".json") && path !== "asset-checks.json"
).flatMap((path) => read("evidence/" + path));
const assetChecks = existsSync(new URL("evidence/asset-checks.json", root))
  ? read("evidence/asset-checks.json") : {};
const db = read("../curriculum-ingestion/curriculum-master.json");
const localFiles = read("../curriculum-ingestion/.state/files.json");
const comparisonPath = "../curriculum-ingestion/.state/gap-comparison-files.json";
const comparisonFiles = existsSync(new URL(comparisonPath, root)) ? read(comparisonPath) : {};
const gapRegister = "gap-closure/verified-scopes.json";
const gapRequirements = existsSync(new URL(gapRegister, root)) ? read(gapRegister) : [];
const labels = {
  academic: "أكاديمي", vocational: "مهني", scientific: "علمي", industrial: "صناعي",
  agricultural: "زراعي", literary: "أدبي", sharia: "شرعي", entrepreneurship: "ريادي",
  hospitality: "الفندقي", "home-economics": "الاقتصاد المنزلي", technological: "تكنولوجي",
};
const flaggedScopes = [
  { grade: 10, branch: "", label: "No branch assigned", classification: "CURRENT_COMMON_SUBJECT_SCOPE",
    source: "https://elearn.edu.ps/c10-cur10/",
    action: "The portal lists shared books. Use the two named paths and explicit shared links. Existing unscoped index records still require individual confirmation." },
  { grade: 11, branch: "vocational", label: "مهني", classification: "DUPLICATE_SCOPE",
    source: "https://elearn.edu.ps/11m/", additionalSource: "https://elearn.edu.ps/c11/11-meh/",
    action: "Treat vocational as an umbrella label. The dedicated textbook table specifies branches and the generic landing page links to the industrial library." },
  { grade: 11, branch: "", label: "No branch assigned", classification: "THIRD_PARTY_CLASSIFICATION",
    source: "https://elearn.edu.ps/oer/",
    action: "Require named branch evidence. An identical file may serve more than one branch when each official listing supports it." },
  { grade: 12, branch: "commercial", label: "تجاري", classification: "THIRD_PARTY_CLASSIFICATION",
    source: "https://elearn.edu.ps/cir12/", additionalSource: "https://www.moe.edu.ps/class12/books",
    action: "Keep separate from ريادي unless an official crosswalk confirms an equivalence." },
  { grade: 12, branch: "track-beb88e32d2aa41f674ea", label: "تكنولوجي", classification: "LEGACY_CURRICULUM",
    source: "https://moe.edu.ps/c/12970", additionalSource: "https://elearn.edu.ps/c12/12it/cur12it/",
    action: "Preserve the stand-alone library as historical evidence. The 2021 exam confirms the branch existed. Current applicability remains unconfirmed." },
  { grade: 12, branch: "track-93a4a11be20106e57243", label: "صناعي · الرسم الصناعي", classification: "GAZA_SUPPLEMENT",
    source: "https://www.moe.edu.ps/gaza/subjects", action: "Keep this Gaza package heading under industrial." },
  { grade: 12, branch: "track-d9b2a5b9405408287c65", label: "صناعي · علم الصناعة", classification: "GAZA_SUPPLEMENT",
    source: "https://www.moe.edu.ps/gaza/subjects", action: "Keep this Gaza package heading under industrial." },
  { grade: 12, branch: "track-b3c601cf6ec74f0d236e", label: "الاقتصاد المنزلي", classification: "GAZA_SUPPLEMENT",
    source: "https://www.moe.edu.ps/gaza/subjects",
    action: "This Grade 12 package is official. A current national Grade 12 textbook list remains unconfirmed." },
];
const normalize = (value) => value.toLowerCase().replace(/[\u064b-\u065f\u0670]/gu, "")
  .replace(/[أإآ]/gu, "ا").replace(/و\s+/gu, "و").replace(/[،/“”]/gu, " ").replace(/\s+/gu, " ").trim();
const terms = (term) => term === "both" ? ["1", "2"] : [term];
const key = (...parts) => JSON.stringify(parts);
const stable = (...parts) => createHash("sha256").update(key(...parts)).digest("hex").slice(0, 18);
const cleanUrl = (value) => {
  if (!value) return "";
  const uri = new URL(value);
  uri.hash = "";
  if (/^(www\.)?moe\.edu\.ps$/.test(uri.hostname)) uri.hostname = "moe.edu.ps";
  return uri.href;
};
const isAsset = (url) => {
  if (!url) return false;
  const u = new URL(url);
  return u.protocol === "https:" && (
    u.hostname === "elearn.azureedge.net" && u.pathname.startsWith("/Books/")
    || u.hostname === "elearnps.blob.core.windows.net" && u.pathname.startsWith("/public/Books/")
    || /^(?:www\.)?(?:moe|elearn)\.edu\.ps$/.test(u.hostname) && /\.pdf$/i.test(u.pathname)
  );
};
const semester = (label, fallback = "unknown") => {
  const text = normalize(label);
  if (/سنوي|الفصلين|الفصلان|العام الدراسي|both semesters/.test(text)) return "both";
  if (/فصل\s*(?:ال)?اول|جزء\s*(?:ال)?اول/.test(text)) return "1";
  if (/فصل\s*(?:ال)?ثاني|جزء\s*(?:ال)?ثاني/.test(text)) return "2";
  return fallback;
};
const classify = (subject, label, special) => {
  const value = normalize(subject + " " + label);
  if (/^الجدول\s*الدوري$/.test(normalize(label))) return "reference_table";
  if (/دليل المعلم/.test(value)) return "teacher_guide";
  if (/activity book|workbook|كتاب الانشطة/.test(value)) return "workbook";
  if (/reading plus|reading book|كتاب القراءة/.test(value)) return "reading_book";
  if (special) return "specialization_textbook";
  return "student_textbook";
};
const subjectKey = (subject) => {
  const s = normalize(subject);
  if (/reading plus/.test(s)) return "reading-plus";
  if (/^(english|pupil.?s book)$|اللغة الانجليزية/.test(s)) return "english";
  if (/مطالعة/.test(s)) return "arabic-reading-grammar";
  if (/الادب.*البلاغة/.test(s)) return "arabic-literature";
  if (/لغة\s+(?:ال)?عربية.*مهني/.test(s)) return "vocational-arabic";
  if (/الاحياء|العلوم الحياتية/.test(s)) return "biology";
  if (/ادارة.*اقتصاد/.test(s)) return "management-economics";
  if (/^الرياضيات\s*\|\s*صناعي$/.test(s)) return "الرياضيات";
  return s;
};
const coreTypes = new Set(["student_textbook", "reading_book", "specialization_textbook"]);
const candidates = [];
const scopeEvidence = [];
const gaza = [];
const add = ({ grade, branch = "", specialization = "", term, subject, title = subject, page, url, label = "", kind, reason = "" }) => {
  if (!subject) return;
  const resource = classify(subject, label, specialization);
  candidates.push({ grade, branch, specialization, semester: term, subject, book_title: title,
    official_page: page, official_pdf_url: isAsset(url) ? url : "", resource_type: resource, kind, reason,
    core: coreTypes.has(resource) });
};

for (const doc of evidence) {
  if (doc.kind === "gaza") {
    for (const table of doc.tables ?? []) for (const row of table.rows.slice(1)) {
      if (row.cells.length < 2) continue;
      gaza.push({ scope: table.section, title: row.cells[1], source: doc.url, url: row.links[0]?.[1] ?? "", classification: "GAZA_SUPPLEMENT" });
    }
    continue;
  }
  if (doc.kind === "vocational") {
    const branchKeys = { "الريادة والأعمال": "entrepreneurship", "الصناعي": "industrial", "الزراعي": "agricultural",
      "الفندقي": "hospitality", "الاقتصاد المنزلي": "home-economics" };
    for (const row of doc.tables.flatMap((t) => t.rows.slice(1))) {
      const [path, title] = row.cells;
      const branch = branchKeys[path];
      if (!branch) throw Error("Unmapped official branch " + path);
      const pieces = title.split("|").map((part) => part.trim());
      const subject = pieces[0];
      const specialization = branch === "agricultural" ? pieces[1] :
        (["industrial", "hospitality", "home-economics"].includes(branch) && !/^(الرسم الصناعي|الرسم المهني|ريادة الأعمال|المحاسبة الفندقية|السياحة)$/.test(subject) ? subject : "");
      add({ grade: 11, branch, specialization, term: semester(title), subject, title, label: title,
        page: doc.url, url: row.links[0]?.[1], kind: doc.kind });
    }
    continue;
  }
  if (doc.kind === "ministry" && doc.status === 200) {
    const branches = ["scientific", "literary", "entrepreneurship", "industrial", "sharia"];
    for (const [i, table] of doc.tables.entries()) for (const row of table.rows.slice(1)) {
      let subject = row.cells[1];
      if (i === 0 && subject === "اللغة العربية") subject = "المطالعة والقواعد";
      if (i === 2 && subject === "اللغة العربية") subject = "اللغة العربية | مهني";
      add({ grade:12, branch: branches[i], term:"unknown", subject, title:row.cells[1], page:doc.url,
        url:row.links[0]?.[1], kind:"ministry", reason:"Ministry listing has no semester or explicit crosswalk to the Portal edition." });
    }
    continue;
  }
  if (!["tabs", "cards"].includes(doc.kind) || doc.branch === "technological") continue;
  for (const [subject, fallback, label, url, panel] of doc.rows ?? []) {
    if (/^\d/.test(label) || url && !isAsset(url)) continue;
    if (doc.grade === 12 && doc.branch === "entrepreneurship"
      && subject === "التربية المسيحية" && url.endsWith("/ac12ri.pdf")) {
      scopeEvidence.push({ grade: 12, branch: doc.branch, subject, official_page: doc.final + "#" + panel,
        official_pdf_url: url, note: "The Christian education tab points to the accounting file. The library lists a separate Christian education PDF but does not state its semester." });
      continue;
    }
    if (doc.grade === 11 && doc.branch === "agricultural" && subject === "علم الزراعة" && !url) {
      scopeEvidence.push({ grade: 11, branch: doc.branch, subject, semester: fallback, official_page: doc.final + "#" + panel,
        note: "The generic portal tab has no linked PDF. The official vocational table lists two annual specialization editions." });
      continue;
    }
    const specialization = doc.grade === 12 && doc.branch === "agricultural" && subject.startsWith("علم الزراعة |")
      ? subject.split("|")[1].trim() : doc.grade === 12 && doc.branch === "industrial" && /رافيكي/.test(subject) ? subject : "";
    // The Grade 10 library gives direct evidence for named paths. Shared cards match the path tabs by exact URL.
    let branches = [doc.branch];
    if (doc.grade === 10 && doc.kind === "cards") {
      const exactPaths = evidence.filter((record) => record.grade === 10 && record.kind === "tabs"
        && record.rows.some((entry) => cleanUrl(entry[3]) === cleanUrl(url))).map((record) => record.branch);
      branches = exactPaths.length ? exactPaths : [/مهني/.test(subject) ? "vocational" : /أكاديمي/.test(subject) ? "academic" : ""];
    }
    for (const branch of branches) add({ grade: doc.grade, branch, specialization,
      term: semester(label, fallback), subject, page: doc.final + (panel ? "#" + panel : ""), url,
      label, kind: doc.kind,
      reason: !url ? "Official textbook control or subject exists without a linked PDF."
        : doc.grade === 10 && !branch ? "Grade 10 library lists the resource without a verified path." : "" });
  }
}

// Supersession is unresolved when two official listing surfaces publish different URLs.
// Same URL and scope inherit term evidence. Different URL editions stay visible as
// alternatives unless the local checksums independently establish identical bytes.
const normalizeSource = (row) => {
  const id = cleanUrl(row.official_pdf_url);
  return id && (localFiles[row.official_pdf_url]?.checksum ?? comparisonFiles[row.official_pdf_url]?.checksum ?? id);
};
const group = new Map();
for (const row of candidates) {
  const id = key(row.grade, row.branch, normalize(row.specialization), row.resource_type,
    normalizeSource(row) || subjectKey(row.subject));
  const found = group.get(id) ?? [];
  found.push(row);
  group.set(id, found);
}
const rank = (row) => ({ tabs: 4, vocational: 3, cards: 2, ministry: 1 }[row.kind]);
const official = [];
const usedAlternatives = new Set();
for (const rows of group.values()) {
  const order = rows.toSorted((a, b) => rank(b) - rank(a));
  const scoped = order.filter((r) => r.semester !== "unknown");
  const chosen = scoped[0] ?? order[0];
  const applicable = new Set(scoped.flatMap((r) => terms(r.semester)));
  if (applicable.size === 2 && !scoped.some((r) => r.semester === "both")) {
    scopeEvidence.push({ grade: chosen.grade, branch: chosen.branch, subject: chosen.subject, official_page: chosen.official_page,
      note: "The same official file is explicitly linked from both semester listings." });
  }
  const semester = applicable.size === 2 ? "both" : [...applicable][0] ?? "unknown";
  const excerpts = [...new Map(order.map((r) => [key(r.official_page, r.official_pdf_url, r.semester), r])).values()]
    .map(({ official_page, official_pdf_url, semester, kind, subject }) => ({ official_page, official_pdf_url, semester, kind, subject }));
  const registered = gapRequirements.find((row) => Number(row.grade) === chosen.grade && row.branch === chosen.branch &&
    row.specialization === chosen.specialization && row.semester === semester && row.official_pdf_url === chosen.official_pdf_url);
  official.push({ ...chosen, semester, listing_evidence: excerpts,
    requirement_id: registered?.requirement_id ?? "official-" + stable(chosen.grade, chosen.branch, chosen.specialization,
      chosen.resource_type, normalizeSource(chosen) || subjectKey(chosen.subject), semester) });
}
for (const row of official) {
  const sameSubject = official.filter((other) => other.grade === row.grade && other.branch === row.branch
    && normalize(other.specialization) === normalize(row.specialization) && other.resource_type === row.resource_type
    && subjectKey(other.subject) === subjectKey(row.subject) && other.semester !== "unknown"
    && other.kind === "tabs" && other.official_pdf_url);
  const competing = sameSubject.find((other) => row.semester === "unknown" || other.semester === row.semester);
  if (competing && (row.kind === "ministry" || row.kind === "vocational" && !row.specialization
      || row.kind === "cards" && row.semester === "unknown" &&
      ![404, 410].includes(assetChecks[row.official_pdf_url]?.status))) {
    // A competing Ministry edition is an open certification issue, not an
    // additional confirmed textbook. Keep the issue in the expected-tree evidence.
    row.requirement_kind = "edition_review";
    competing.competing_release = true;
    scopeEvidence.push({ grade: row.grade, branch: row.branch, subject: row.subject, official_page: row.official_page,
      official_pdf_url: row.official_pdf_url, note: "Two official listings link different files for a potentially overlapping requirement. Confirm edition identity or supersession." });
    usedAlternatives.add(row.requirement_id);
  }
}
const expected = [];
const editions = Object.values(db.books);
const matches = new Map();
for (const book of editions) for (const url of [book.canonicalUrl, ...book.sources
  .filter((s) => s.official).flatMap((s) => [s.url, s.finalUrl])]) {
  const id = cleanUrl(url);
  if (!id) continue;
  const owners = matches.get(id) ?? new Map();
  owners.set(book.id, book);
  matches.set(id, owners);
}
const pathOf = new Map(Object.entries(localFiles).map(([u, f]) => [cleanUrl(u), f]));
const isValidated = (book, evidence) => Boolean(book?.file?.checksum && book.file.pageCount > 0
  && ["parsed", "reviewed", "validated"].includes(book.status)
  && evidence?.checksum === book.file.checksum && evidence.path
  && existsSync(new URL("../" + evidence.path, root)));
const coveredScopes = new Set();
const seenDatabase = new Map();
for (const row of official) {
  const links = [row.official_pdf_url, ...row.listing_evidence.map((entry) => entry.official_pdf_url)].filter(Boolean);
  const observed = [];
  for (const url of new Set(links)) {
    for (const book of matches.get(cleanUrl(url))?.values() ?? []) {
      if (book.grade !== row.grade) continue;
      const correctPath = row.branch ? book.trackIds.includes(row.branch) : row.grade <= 9 && book.trackIds.length === 0;
      const correctTerm = row.semester !== "unknown" && terms(row.semester).every((value) => terms(book.semesterScope).includes(value));
      const assignment = (book.scopeAssignments ?? []).find((scope) => scope.grade === row.grade &&
        scope.branch === row.branch && (scope.specialization ?? "") === row.specialization &&
        scope.semester === row.semester && scope.subject === row.subject && scope.resourceType === row.resource_type &&
        cleanUrl(scope.canonicalUrl) === cleanUrl(url));
      const exactSpecialization = !row.specialization || Boolean(assignment);
      const valid = isValidated(book, pathOf.get(cleanUrl(url)));
      observed.push({ book, correctPath, correctTerm, exactSpecialization, valid, assignment });
      seenDatabase.set(book.id, row.requirement_id);
      if (correctPath) coveredScopes.add(key(book.id, row.branch));
    }
  }
  const match = observed.find((b) => b.valid && b.correctPath && b.correctTerm && b.exactSpecialization);
  const best = match ?? observed.find((b) => b.valid && b.correctPath) ?? observed.find((b) => b.valid) ?? observed[0];
  row.database_book_id = best?.book.id ?? "";
  row.other_database_book_ids = [...new Set(observed.map(({ book }) => book.id))].filter((id) => id !== row.database_book_id);
  row.database_checksum = best?.book.file?.checksum ?? "";
  row.production_status = match?.assignment?.productionStatus ??
    (match ? match.book.isCurrent ? "current" : "verified_not_published" : "");
  const live = assetChecks[row.official_pdf_url];
  const prior = pathOf.get(cleanUrl(row.official_pdf_url));
  const http = live?.status ?? prior?.httpStatus;
  row.http_status = http ?? "";
  let status;
  let note = row.reason;
  if (!row.official_pdf_url) status = "METADATA_ONLY";
  else if ([404, 410].includes(http)) status = row.grade === 11 && row.branch === "sharia" && row.semester === "2"
    ? "OFFICIAL_LINK_BROKEN_NO_REPLACEMENT" : "OFFICIAL_LINK_BROKEN";
  else if (row.requirement_kind === "edition_review" || row.competing_release) {
    status = "NEEDS_MANUAL_REVIEW";
    note = "Official listings link different files for this subject and branch. Confirm the current edition.";
  } else if (row.semester === "unknown" || row.grade === 10 && !row.branch) {
    status = "NEEDS_MANUAL_REVIEW";
    note ||= "Official listing has no verified semester. A single link does not establish full-year scope.";
  } else if (match) status = "MATCHED_VERIFIED";
  else if (best?.valid) {
    status = "NEEDS_MANUAL_REVIEW";
    note = "A validated PDF exists but the database edition lacks the exact official branch or semester mapping.";
  } else if (live?.verifiedPdf || prior?.status === "parsed") status = "OFFICIAL_EXISTS_BUT_NOT_INGESTED";
  else {
    status = "NEEDS_MANUAL_REVIEW";
    note ||= "Published URL did not return verifiable PDF headers, or the asset request is still unverified.";
  }
  row.coverage_status = status;
  row.notes = note;
}
for (const row of official) {
  if (usedAlternatives.has(row.requirement_id)) continue;
  if (!row.official_pdf_url && official.some((other) => other.official_pdf_url &&
      other.grade === row.grade && other.branch === row.branch && other.specialization === row.specialization &&
      other.resource_type === row.resource_type && subjectKey(other.subject) === subjectKey(row.subject) &&
      row.semester !== "unknown" && terms(row.semester).every((t) => terms(other.semester).includes(t)))) {
    scopeEvidence.push({ grade: row.grade, branch: row.branch, subject: row.subject, semester: row.semester,
      official_page: row.official_page, note: "Unlinked download control corroborates the subject and term of a separately listed official PDF." });
    continue;
  }
  if (row.kind === "cards" && row.coverage_status === "OFFICIAL_LINK_BROKEN" && official.some((other) =>
    other.kind === "tabs" && other.coverage_status === "MATCHED_VERIFIED" &&
    other.grade === row.grade && other.branch === row.branch && other.specialization === row.specialization &&
    other.resource_type === row.resource_type && subjectKey(other.subject) === subjectKey(row.subject) &&
    (row.semester === "unknown" || terms(row.semester).every((t) => terms(other.semester).includes(t))))) {
    row.requirement_kind = "broken_alternate_listing";
    row.notes = "The library URL is broken. The current branch tab supplies a validated edition for the same subject and applicable semester; edition equivalence is unverified.";
    continue;
  }
  expected.push(row);
}
const extras = [];
for (const book of editions) {
  for (const track of book.trackIds.length ? book.trackIds : [""]) {
    if (coveredScopes.has(key(book.id, track))) continue;
    const flagged = flaggedScopes.find((scope) => scope.grade === book.grade && scope.branch === track);
    const reason = book.canonicalUrl?.includes("/gaza/") ? "GAZA_SUPPLEMENT"
      : flagged?.classification === "LEGACY_CURRICULUM" ? "LEGACY_CURRICULUM"
      : !book.official ? "THIRD_PARTY_CLASSIFICATION"
      : book.resourceType === "teacher_guide" ? "TEACHER_GUIDE"
      : seenDatabase.has(book.id) ? "DUPLICATE_SCOPE"
      : "UNKNOWN";
    extras.push({ database_book_id:book.id, grade:book.grade, branch:track, semester:book.semesterScope,
      title:book.title, canonical_url:book.canonicalUrl, resource_type:book.resourceType,
      official:book.official, classification:reason, scope_disposition:flagged?.classification ?? "",
      coverage_status:"DATABASE_EXTRA_NOT_CURRENT" });
  }
}
const sortRows = (a, b) => a.grade - b.grade || a.branch.localeCompare(b.branch) ||
  a.specialization.localeCompare(b.specialization, "ar") || a.semester.localeCompare(b.semester) ||
  a.subject.localeCompare(b.subject, "ar");
official.sort(sortRows);
expected.sort(sortRows);
const quote = (value) => '"' + String(value ?? "").replaceAll('"', '""') + '"';
const csv = (name, rows, columns) =>
  write(name, [columns.join(","), ...rows.map((row) => columns.map((c) => quote(row[c])).join(","))].join("\n") + "\n");
const matrixColumns = ["grade","branch","specialization","semester","subject","book_title","official_page","official_pdf_url",
  "database_book_id","coverage_status","resource_type","core","requirement_id","requirement_kind","database_checksum","http_status","production_status","notes"];
csv("current-official-matrix.csv", expected, matrixColumns);
csv("OFFICIAL-MISSING.csv", expected.filter((row) => row.coverage_status !== "MATCHED_VERIFIED"), matrixColumns);
csv("DATABASE-EXTRAS.csv", extras, ["database_book_id","grade","branch","semester","title","canonical_url","resource_type",
  "official","classification","scope_disposition","coverage_status"]);
csv("DATABASE-SCOPE-CLASSIFICATIONS.csv", flaggedScopes.map((scope) => ({ ...scope,
  database_extra_rows: extras.filter((row) => row.grade === scope.grade && row.branch === scope.branch).length })),
  ["grade","branch","label","classification","database_extra_rows","source","additionalSource","action"]);
csv("gaza-program-resources.csv", [...new Map(gaza.map((r) => [key(r.scope,r.title,r.url),r])).values()],
  ["scope","title","source","url","classification"]);
csv("official-edition-conflicts.csv", official.filter((row) => row.requirement_kind === "edition_review"), matrixColumns);
const isBroken = (row) => row.coverage_status.startsWith("OFFICIAL_LINK_BROKEN");
csv("broken-official-links.csv", official.filter(isBroken), matrixColumns);

const gradeLabels = ["الأول", "الثاني", "الثالث", "الرابع", "الخامس", "السادس", "السابع", "الثامن",
  "التاسع", "العاشر", "الحادي عشر", "الثاني عشر"];
const observedGrades = [...new Set(evidence.filter((doc) => doc.kind === "tabs" && doc.status === 200)
  .map((doc) => doc.grade))].sort((a, b) => a - b);
const gradeNodes = observedGrades.map((number) => {
  const rows = expected.filter((row) => row.grade === number);
  const branches = [...new Set(rows.map((r) => r.branch))].map((branch) => {
    const offerings = rows.filter((r) => r.branch === branch);
    const makeSemesters = (content) => Object.fromEntries(["1", "2", "unknown"].map((term) => [term,
      Object.fromEntries([...new Set(content.filter((r) => terms(r.semester).includes(term)).map((r) => r.subject))]
        .map((subject) => [subject, content.filter((r) => r.subject === subject && terms(r.semester).includes(term))
          .map((r) => ({ title:r.book_title, resourceType:r.resource_type, semesterScope:r.semester,
            requirementId:r.requirement_id, officialPage:r.official_page, officialPdfUrl:r.official_pdf_url,
            listingEvidence:r.listing_evidence }))]))]));
    const specializationLabels = [...new Set(offerings.map((r) => r.specialization).filter(Boolean))];
    return { id:branch || null, label:labels[branch] ?? "عام",
      semesters:makeSemesters(offerings.filter((r) => !r.specialization)),
      specializations:specializationLabels.map((specialization) => ({ label:specialization,
        semesters:makeSemesters(offerings.filter((r) => r.specialization === specialization)) })) };
  });
  return { grade:number, label:"الصف " + gradeLabels[number - 1], branches };
});
json("OFFICIAL-EXPECTED-TREE.json", {
  sourcePolicy: "Only live first-party textbook listings establish requirements. Annual resources reference a single requirement in both semesters.",
  grades: gradeNodes, scopeEvidence, excludedOrHistoricalScopes: flaggedScopes,
  calendarNote: "Most live portal pages lack an explicit current academic-year or revision label."
});
if (process.argv.includes("--asset-check-queue")) {
  const urls = expected.filter((r) => !assetChecks[r.official_pdf_url] && !pathOf.get(cleanUrl(r.official_pdf_url)) && r.official_pdf_url);
  console.log(JSON.stringify([...new Set(urls.map((r) => r.official_pdf_url))]));
}

const count = (rows) => {
  const verified = rows.filter((r) => r.coverage_status === "MATCHED_VERIFIED").length;
  return { expected:rows.length, verified, missing:rows.length-verified,
    broken:rows.filter(isBroken).length,
    review:rows.filter((r) => ["METADATA_ONLY","NEEDS_MANUAL_REVIEW"].includes(r.coverage_status)).length,
    availableNotIngested:rows.filter((r) => r.coverage_status === "OFFICIAL_EXISTS_BUT_NOT_INGESTED").length,
    year:rows.filter((r) => r.semester === "both").length,
    s1:rows.filter((r) => terms(r.semester).includes("1")).length,
    s2:rows.filter((r) => terms(r.semester).includes("2")).length,
    subjects:new Set(rows.map((r) => subjectKey(r.subject))).size };
};
const core = expected.filter((r) => r.core);
const k = count(core);
const a = count(expected);
const branchData = gradeNodes.slice(9).flatMap((grade) => grade.branches.filter((b) => b.id).map((b) =>
  ({ grade:grade.grade, id:b.id, title:b.label, specializations:b.specializations.map((s) => s.label),
    ...count(core.filter((r) => r.grade === grade.grade && r.branch === b.id)) })));
const pct = (x) => x.expected ? (100*x.verified/x.expected).toFixed(1) + "%" : "—";
const gradeData = gradeNodes.map(({ grade }) => ({ grade, ...count(core.filter((r) => r.grade === grade)) }));
const tabHeader = "| Scope | Subjects | Core expected | Verified | Missing | Broken | Review | S1 | S2 | Annual | Coverage |\n| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |";
const tab = (label, x) => `| ${label} | ${x.subjects} | ${x.expected} | ${x.verified} | ${x.missing} | ${x.broken} | ${x.review} | ${x.s1} | ${x.s2} | ${x.year} | ${pct(x)} |`;
const detail = (label,x) => `\n## ${label}\n\nOfficial expected — ${x.expected}  \nVerified — ${x.verified}  \nMissing — ${x.missing}  \nStatus — ${x.missing ? "OPEN" : "COMPLETE FOR THE OBSERVED LISTING"}\n`;
write("GRADE-CERTIFICATION.md", "# Grade certification\n\n" + tabHeader + "\n" + gradeData.map((x) => tab("Grade " + x.grade,x)).join("\n") + "\n" +
  gradeData.map((x) => detail("Grade " + x.grade,x)).join("") +
  branchData.map((x) => detail("Grade " + x.grade + " · " + x.title,x)).join(""));
const branchMd = branchData.map((b) => {
  const rows = core.filter((r) => r.grade === b.grade && r.branch === b.id);
  const gaps = rows.filter((row) => row.coverage_status !== "MATCHED_VERIFIED");
  return `\n## Grade ${b.grade} · ${b.title}\n\nExpected subjects — ${[...new Set(rows.map((r) => r.subject))].join(" · ")}.\n\nSpecializations with named textbook evidence — ${b.specializations.join(" · ") || "None on the checked textbook pages"}.\n\n` +
    tabHeader + "\n" + [tab("Branch total",b), ...b.specializations.map((s) => tab(s,count(rows.filter((r) => r.specialization === s))))].join("\n") +
    "\n\nAnnual or shared across semesters — " + ([...new Set(rows.filter((r) => r.semester === "both").map((r) => r.book_title))].join(" · ") || "None confirmed") +
    ".\n\nMissing or pending — " + (gaps.map((r) => r.book_title + " [" + r.semester + "]").join(" · ") || "None in the observed listing") + ".\n";
}).join("");
write("BRANCH-CERTIFICATION.md", "# Branch and specialization certification\n" + branchMd);
const specializations = branchData.flatMap((b) => b.specializations.map((s) => key(b.grade,b.id,s)));
json("statistics.json", { grades:gradeNodes.length, core:k, allObservedResources:a, branchData, gradeData,
  specializationScopes:specializations.length, databaseExtraScopes:extras.length,
  databaseExtraEditions:new Set(extras.map((r) => r.database_book_id)).size, officialEditionConflicts:usedAlternatives.size,
  brokenLinks:new Set(official.filter(isBroken).map((r) => r.official_pdf_url)).size,
  unlinkedControls:expected.filter((r) => r.coverage_status === "METADATA_ONLY").length });
if (gradeNodes.length !== 12 || new Set(expected.map((r) => r.requirement_id)).size !== expected.length
    || k.verified + k.broken + k.review + k.availableNotIngested !== k.expected) throw Error("Certification totals do not reconcile");
