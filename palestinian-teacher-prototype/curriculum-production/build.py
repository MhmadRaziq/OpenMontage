"""Build the public 2026/27 allowlist and the private applicability audit from captured evidence."""
import csv
import json
from collections import Counter, defaultdict
from pathlib import Path
from urllib.parse import urldefrag

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "curriculum-production"
CERT = ROOT / "curriculum-certification"
LATEST = "2026/27"
PROBABLE = "CURRENT_PROBABLE"
CONFIRMED = "CURRENT_CONFIRMED"
UNCONFIRMED = "CURRENT_UNCONFIRMED"
BROKEN = "BROKEN_OFFICIAL"
BRANCHES = {
    10: {"academic": "أكاديمي", "vocational": "مهني"},
    11: {"scientific": "علمي", "industrial": "صناعي", "agricultural": "زراعي",
         "literary": "أدبي", "sharia": "شرعي", "entrepreneurship": "ريادي"},
}
BRANCHES[12] = BRANCHES[11]
ALLOWED = {CONFIRMED, PROBABLE, "HISTORICAL_CONFIRMED", UNCONFIRMED, "LEGACY", BROKEN, "UNKNOWN"}


def read(path):
    return json.loads(path.read_text())


def write(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n")


def records(path):
    with path.open(encoding="utf-8-sig") as stream:
        return list(csv.DictReader(stream))


def export_csv(path, rows):
    with path.open("w") as stream:
        writer = csv.DictWriter(stream, fieldnames=list(rows[0]))
        writer.writeheader()
        writer.writerows(rows)


def scope_terms(term):
    return [1, 2] if term == "both" else [int(term)] if term in ("1", "2") else ["unknown"]


db = read(ROOT / "curriculum-ingestion/curriculum-master.json")
files = read(ROOT / "curriculum-ingestion/.state/files.json")
source_profiles = read(OUT / "evidence/specialization-sources.json")
portal = read(OUT / "evidence/portal-checks.json")
exception = read(OUT / "evidence/portal-exception.json")
live = {p["url"]: p for p in portal if p.get("status") == 200}
refs = {i: label for page in live.values() for i, label in page.get("refs", {}).items()}
old = {r["requirement_id"]: r for r in read(CERT / "gap-closure/verified-scopes.json")}
manual = {r["requirement_id"]: r for r in records(CERT / "gap-closure/MANUAL-REVIEW-DECISIONS.csv")}
manual_by_link = {(r["grade"], r["branch"], r["specialization"], r["semester"], r["official_pdf_url"]): r
                  for r in manual.values() if r["official_pdf_url"]}
official = [r for r in records(CERT / "current-official-matrix.csv") if r["core"] == "true"]
assert len(official) == 356 and sum(r["coverage_status"] == "MATCHED_VERIFIED" for r in official) == 319
nav_urls = {url for _, url in live["https://elearn.edu.ps/"]["navigation"]}
assert sum("/c11" in u and "/landing3/" in u for u in nav_urls) >= 6
assert sum("/c12" in u and "/landing3/" in u for u in nav_urls) >= 6
assert any("/c10_aca" in u for u in nav_urls) and any("/c10_meh" in u for u in nav_urls)
assert any("cur11in" in u for _, u in live["https://elearn.edu.ps/c11/11-meh/"]["navigation"])


def book_file_verified(book):
    file = book.get("file") or {}
    if not book.get("official") or not file.get("checksum") or not file.get("pageCount"):
        return False
    return file["checksum"] in local_checksums


local_checksums = {
    f["checksum"] for f in files.values() if f.get("checksum") and f.get("path")
    and f.get("pageCount", 0) > 0 and (ROOT / f["path"]).is_file() and f.get("status") in ("parsed", "validated", "reviewed")
}
books = db["books"]
labels = {s["id"]: s["label"] for s in db["subjects"]}
paths = {t["id"]: t["label"] for t in db["tracks"]}


def special_evidence(row):
    name = row["specialization"]
    choices = source_profiles["specialties"]
    source_key, current_name, match = choices.get(name, ("", "", ""))
    if source_key:
        source = source_profiles["sources"][source_key]
        return source, current_name, match, match != "related"
    if row["branch"] == "hospitality":
        return source_profiles["sources"]["yearbook"], "الفندقة", "prior-year branch enrollment only", None
    if row["branch"] == "home-economics":
        return source_profiles["sources"]["sinjil"], "الاقتصاد المنزلي", "branch evidence only", None
    if name in {"الطاقة المتجددة", "تطبيقات الهواتف الذكية", "صيانة أجهزة الحاسوب", "الإلكترونيات الصناعية",
                "تصميم صفحات الويب", "النجارة", "ميكانيكا السيارات", "الإنتاج الحيواني والتصنيع الغذائي",
                "الإنتاج النباتي والتصنيع الغذائي"}:
        return source_profiles["sources"]["gaza"], name, "regional evidence only", None
    if name in {"مساحة وبناء", "تجليس هياكل المركبات ودهانها"}:
        return source_profiles["sources"]["qalqilya"], name, "historical evidence only", None
    return {}, "", "", None


def evaluate(row):
    key, grade, branch = row["requirement_id"], int(row["grade"]), row["branch"]
    book = books.get(row["database_book_id"], {})
    file_ok = bool(row["database_checksum"] and book_file_verified(book)
                   and book["file"]["checksum"] == row["database_checksum"])
    url = urldefrag(row["official_page"]).url
    direct = key in refs and refs[key] is not None or all((
        exception["url"] == row["official_page"], exception["pdf"] == row["official_pdf_url"],
        exception["term"] == row["semester"], exception["found"]))
    source = live.get(url, {})
    known_branch = grade <= 9 and not branch or branch in BRANCHES.get(grade, {})
    dated = key in old
    term_known = row["semester"] != "unknown"
    matched = row["coverage_status"] == "MATCHED_VERIFIED"
    current = False
    reason = ""
    if row["coverage_status"].startswith("OFFICIAL_LINK_BROKEN"):
        current = bool(known_branch and term_known and direct and source)
        status, reason = BROKEN, "Exact current branch/term listing remains available. The linked official file returns HTTP 404."
    elif dated:
        status, reason = UNCONFIRMED, "The dated 2021 listing establishes the book scope. School or regional program evidence cannot confirm the 2026/27 book assignment."
    elif matched and file_ok and term_known and known_branch and direct and not row["specialization"]:
        current = True
        status, reason = CONFIRMED, "Live official grade or branch page links the validated exact-scope edition and states its term or annual coverage."
    elif file_ok and known_branch and direct and term_known:
        status, reason = PROBABLE, "Live exact-term listing and validated file. Edition precedence or exact assignment remains unresolved. Admin review required."
    elif file_ok or direct:
        status, reason = UNCONFIRMED, "Official book evidence exists but does not resolve current exact placement, edition or semester."
    else:
        status, reason = "UNKNOWN", "No validated exact-scope file or no official link proving the current book."
    prior_review = manual.get(key) or manual_by_link.get(
        (row["grade"], branch, row["specialization"], row["semester"], row["official_pdf_url"])
    )
    if status != CONFIRMED and prior_review:
        reason += " " + prior_review["reviewer_note"]
    recent, current_label, label_match, offered = special_evidence(row) if dated else ({}, "", "", None)
    return {
        "assignment_id": key, "scope_origin": "observed_core", "grade": grade, "branch": branch or None,
        "specialization": row["specialization"] or None, "semester": row["semester"],
        "subject_id": book.get("subjectId") or row["subject"], "subject": row["subject"], "book": row["book_title"],
        "book_id": row["database_book_id"] or None, "resource_type": row["resource_type"],
        "file_verified": file_ok, "exact_scope_file_verified": bool(matched and file_ok),
        "current_applicability_verified": current, "current_status": status,
        "official_page": row["official_page"], "official_pdf_url": row["official_pdf_url"],
        "live_book_link_rechecked": bool(direct), "source_listing_year": 2021 if dated else None,
        "old_listing_date": "2021-02-16" if dated else None,
        "recent_evidence_url": recent.get("url"),
        "recent_evidence_date": recent.get("date"),
        "recent_evidence_scope": recent.get("coverage"),
        "specialization_current": offered, "recent_official_label": current_label or None,
        "specialization_label_match": label_match or None,
        "prior_manual_review_id": prior_review["requirement_id"] if prior_review else None,
        "confidence": "HIGH" if status in (CONFIRMED, BROKEN) else "MEDIUM" if status == PROBABLE or offered else "LOW",
        "reason": reason,
    }


observed = [evaluate(row) for row in official]
relations = {(r["grade"], r["branch"], r["book_id"], term)
             for r in observed if r["book_id"] for term in scope_terms(r["semester"])}
assignments = list(observed)
# Preserve exact observed requirements and all remaining prior database editions/scopes.
# Database-only entries never inherit publication permission from another scope sharing bytes.
seen = set(relations)
indexed = defaultdict(list)
for grade in db["hierarchy"]:
    for track in grade["tracks"]:
        for term in track["semesters"]:
            for subject in term["subjects"]:
                for book_id in subject["bookIds"]:
                    indexed[book_id].append((grade["number"], track["id"], term["number"]))
legacy_track = "track-beb88e32d2aa41f674ea"
for book_id, book in books.items():
    scopes = indexed[book_id] or [(book["grade"], branch, term)
        for branch in book["trackIds"] or [None] for term in scope_terms(book["semesterScope"])]
    for grade, branch, term in scopes:
        relation = (grade, branch, book_id, term)
        if relation in seen:
            continue
        seen.add(relation)
        status = "LEGACY" if branch == legacy_track else (
            "HISTORICAL_CONFIRMED" if book.get("academicYearId") and book["academicYearId"] != LATEST
            else BROKEN if book.get("official") and book.get("status") == "broken" else "UNKNOWN"
        )
        assignments.append({
            "assignment_id": "catalog:" + str(grade) + ":" + str(branch or "general") + ":" + str(term) + ":" + book_id,
            "scope_origin": "database_only", "grade": grade, "branch": branch, "specialization": None,
            "semester": str(term), "subject_id": book["subjectId"], "subject": labels.get(book["subjectId"], book["title"]),
            "book": book["title"], "book_id": book_id, "resource_type": book["resourceType"],
            "file_verified": book_file_verified(book), "exact_scope_file_verified": False,
            "current_applicability_verified": False, "current_status": status, "official_page": None,
            "official_pdf_url": book.get("canonicalUrl"), "live_book_link_rechecked": False, "source_listing_year": None,
            "old_listing_date": None, "recent_evidence_url": None, "recent_evidence_date": None,
            "recent_evidence_scope": None, "specialization_current": None, "recent_official_label": None,
            "specialization_label_match": None, "confidence": "HIGH" if status in {"LEGACY", "HISTORICAL_CONFIRMED"} else "LOW",
            "reason": "Retained database edition or scope with no independent current assignment decision.",
        })


def hierarchy(rows):
    grades = {}
    for r in rows:
        grade = grades.setdefault(r["grade"], {})
        path = grade.setdefault(r["branch"], {})
        branch = path.setdefault(r["specialization"], {})
        for term in scope_terms(r["semester"]):
            subject = branch.setdefault(term, {}).setdefault(r["subject_id"], [])
            subject.append(r)
    def semesters(scope):
        return [{"number": term, "label": {1:"الفصل الأول",2:"الفصل الثاني","unknown":"الفصل غير محدد"}[term],
                 "subjects": [{"id": subject, "bookIds": list(dict.fromkeys(r["book_id"] for r in items if r["book_id"])),
                               "assignmentIds": [r["assignment_id"] for r in items]}
                              for subject, items in subjects.items()]} for term, subjects in scope.items()]
    return [{"id": f"grade-{number:02}", "number": number,
             "label": next(g["label"] for g in db["hierarchy"] if g["number"] == number),
             "tracks": [{"id": name, "label": BRANCHES.get(number, {}).get(name, paths.get(name, "عام")),
                         "semesters": semesters(options.get(None, {})),
                         "specializations": [{"id": special, "label": special, "semesters": semesters(scope)}
                                             for special, scope in options.items() if special]}
                        for name, options in grade.items()]}
            for number, grade in sorted(grades.items())]


confirmed = [r for r in observed if r["current_status"] == CONFIRMED and r["file_verified"] and r["current_applicability_verified"]]
public_ids = {r["book_id"] for r in confirmed}
public = {
    "academicYear": LATEST, "hierarchy": hierarchy(confirmed),
    "subjects": [{"id":key,"label":value} for key,value in
                 dict((r["subject_id"], labels.get(r["subject_id"],r["subject"])) for r in confirmed).items()],
    "books": {bid: {**{k: book[k] for k in ("id","title","grade","editionLabel")},
                     "current_status": CONFIRMED, "file_verified": True, "current_applicability_verified": True,
                     "units": [{"title": u["title"], "order": u["order"],
                                "lessons": [{"title": l["title"], "order": l["order"]} for l in u["lessons"]]}
                               for u in book["units"]]}
              for bid, book in sorted(books.items()) if bid in public_ids},
}
assert len({r["assignment_id"] for r in assignments}) == len(assignments)
assert all(r["current_status"] in ALLOWED for r in assignments)
assert {r["book_id"] for r in assignments if r["book_id"]} == set(books)
assert len([r for r in observed if r["assignment_id"] in old]) == 61
assert all(r["file_verified"] and r["current_status"] == UNCONFIRMED for r in observed if r["assignment_id"] in old)
assert all(r["book_id"] and r["semester"] != "unknown" for r in confirmed)
write(OUT / "CURRENT-CURRICULUM-TREE.json", public)
write(ROOT / "public/curriculum/CURRENT-CURRICULUM-TREE.json", public)
write(ROOT / "public/curriculum/catalog.json", public)
write(OUT / "ALL-KNOWN-CURRICULUM-TREE.json", {
    "academicYear": LATEST, "hierarchy": hierarchy(assignments),
    "subjects": db["subjects"] + [{"id": sid, "label": label}
        for sid, label in {r["subject_id"]: r["subject"] for r in assignments if r["subject_id"] not in labels}.items()],
    "books": books, "assignments": assignments,
})
export_csv(OUT / "VOCATIONAL-APPLICABILITY.csv", [r for r in observed if r["assignment_id"] in old])
reviewed = [r for r in observed if r["prior_manual_review_id"] and r["current_status"] != CONFIRMED]
assert len(reviewed) == sum(r["decision"] != "MATCHED_VERIFIED" for r in manual.values())
export_csv(OUT / "MANUAL-APPLICABILITY.csv", reviewed)
unresolved = [r for r in observed if r["current_status"] != CONFIRMED]
scope_extras = [
    (11, "hospitality", "The yearbook confirms 167 northern Grade 11 enrollments in 2025/26. Confirm the 2026/27 school and textbook roster."),
    (12, "hospitality", "The yearbook confirms 144 northern Grade 12 enrollments in 2025/26. Confirm the 2026/27 roster and relationship to regional packages."),
    (11, "home-economics", "The yearbook confirms 1048 northern Grade 11 enrollments in 2025/26. Confirm the 2026/27 school and textbook roster."),
    (12, "home-economics", "The yearbook confirms 837 northern Grade 12 enrollments in 2025/26. Confirm the 2026/27 roster and relationship to regional packages."),
    (11, "vocational", "Confirm the current Grade 11 specialization roster under the named branches and whether the 2021 list remains applicable."),
    (12, "industrial", "Confirm the current Grade 12 specialization roster and approved textbooks."),
    (12, legacy_track, "Confirm whether the legacy technological branch remains eligible in 2026/27."),
    (12, "commercial", "Confirm whether the commercial legacy label has a 2026/27 designation or a link to another branch."),
]
scope_rows = [{
    "grade":grade, "branch":branch, "reason":reason, "scope_origin":"ministry_scope_question",
    "assignment_id":f"scope-{grade}-{branch}", "current_status":"UNKNOWN",
} for grade,branch,reason in scope_extras]
for row in scope_rows:
    if row["branch"] in {"hospitality", "home-economics"}:
        source = source_profiles["sources"]["yearbook"]
        row.update(recent_evidence_url=source["url"], recent_evidence_date=source["date"],
                   recent_evidence_scope=source["coverage"])
export_csv(OUT / "MINISTRY-UNRESOLVED.csv", unresolved + scope_rows)
source_local = {r["specialization"] for r in observed if r["specialization_current"] is True}
summary = {
    "academicYear":LATEST, "distinctValidatedOfficialPdfs":len(local_checksums),
    "observedCoreRequirements":len(observed), "verifiedExactScopeFiles":sum(r["exact_scope_file_verified"] for r in observed),
    "verifiedPdfCandidates":sum(r["file_verified"] for r in observed), "publishedAssignments":len(confirmed),
    "publishedBookEditions":len(public_ids), "confirmedRequirements":sum(r["current_applicability_verified"] for r in observed),
    "observedStatusCounts":dict(Counter(r["current_status"] for r in observed)),
    "wholeDatabaseStatusCounts":dict(Counter(r["current_status"] for r in assignments)),
    "historicalAndLegacyBookEditions":len({r["book_id"] for r in assignments if r["current_status"] in ("LEGACY","HISTORICAL_CONFIRMED")}),
    "currentBranchPathsInPortal":sum(len(v) for v in BRANCHES.values()),
    "publishedGrades":len(public["hierarchy"]),
    "namedSchoolSpecialtiesMatched":sorted(source_local),
    "vocationalRowsWithSchoolEvidence":sum(r["specialization_current"] is True for r in observed if r["assignment_id"] in old),
    "ministryAssignmentRows":len(unresolved), "ministryScopeRows":len(scope_rows),
}
write(OUT / "statistics.json", summary)
print(json.dumps(summary, ensure_ascii=False, indent=2))
