"""Normalize official curriculum evidence and reconcile every prior gap without publishing candidates."""
import csv
import hashlib
import json
import re
from collections import Counter, defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "curriculum-final"
MAP = ROOT / "curriculum-map"
CERT = ROOT / "curriculum-certification"
PROD = ROOT / "curriculum-production"
YEAR = "2026/27"
PORTAL = "https://elearn.edu.ps"
VOC = PORTAL + "/11m/"
GFX = "https://elearn.azureedge.net/Books/c12/12in/12mgf.pdf"
GFX_ID = "ps-edition-83f150fcd18dd9368089"


def load(path):
    return json.loads(path.read_text(encoding="utf-8"))


def csv_read(path):
    with path.open(encoding="utf-8-sig") as stream:
        return list(csv.DictReader(stream))


def dump(path, value):
    path.write_text(json.dumps(value, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def table(path, records, columns=None):
    with path.open("w", newline="", encoding="utf-8-sig") as stream:
        writer = csv.DictWriter(stream, fieldnames=columns or list(records[0]), extrasaction="ignore")
        writer.writeheader()
        writer.writerows(records)


def stable(prefix, *parts):
    return prefix + "-" + hashlib.sha256(json.dumps(parts, ensure_ascii=False, sort_keys=True).encode()).hexdigest()[:20]


def clean(text):
    return re.sub(r"[\u064b-\u065f\u0670]", "", text).strip()


def current(status):
    return "HISTORICAL_CONFIRMED" if status == "HISTORICAL" else (
        "CURRENT_CONFIRMED" if status == "BROKEN_OFFICIAL" else status)


def term(scope):
    return {"1":"semester_1","2":"semester_2","both":"annual","unknown":"unknown"}[scope]


official = load(MAP/"OFFICIAL-CURRICULUM-MAP.json")
prior_stats = load(MAP/"statistics.json")
db = load(ROOT/"curriculum-ingestion/curriculum-master.json")
old_audit = load(PROD/"ALL-KNOWN-CURRICULUM-TREE.json")
old_current = load(PROD/"CURRENT-CURRICULUM-TREE.json")
live = {p["kind"]:p for p in load(OUT/"evidence/official-review.json")}
targeted = load(OUT/"evidence/targeted-discovery.json")
school_sources = load(PROD/"evidence/specialization-sources.json")
files = load(ROOT/"curriculum-ingestion/.state/files.json")
compare = load(ROOT/"curriculum-ingestion/.state/gap-comparison-files.json")
map_rel = load(MAP/"DATABASE-RELATIONS.json")
audit_assign = {a["assignment_id"]:a for a in old_audit["assignments"] if a["scope_origin"]=="observed_core"}
by_path = {(b["grade"],b["branch_key"]):b for b in map_rel["branches"]}
assert live["sharia-missing"]["bookHttp"] == 404
assert any(url == GFX for _,url in live["industrial-library"]["rel"])
assert prior_stats["existing_specializations"] == 32 and len(map_rel["specializations"]) == 46

# Curated immutable semantic IDs. A label correction updates an alias, never an identity.
slug_labels = {
 "animal-food-processing":["الإنتاج الحيواني والتصنيع الغذائي"], "plant-food-processing":["الإنتاج النباتي والتصنيع الغذائي"],
 "animal-production":["إنتاج حيواني"], "plant-production":["إنتاج نباتي"],
 "beauty":["التجميل"], "clothing-design":["تصميم الملابس"],
 "food-production-services":["إنتاج الطعام وخدماته"], "hotel-management-reception":["التدبير الفندقي والاستقبال"],
 "automechatronics":["أوتوميكاترونكس"], "industrial-electronics":["الإلكترونيات الصناعية","الكترونيات صناعية"],
 "telecommunications":["الاتصالات"], "interior-design":["التصميم الداخلي والديكور"], "graphic-design":["التصميم الچرافيكي"],
 "hvac-refrigeration":["التكييف والتبريد"], "upholstery-decor":["التنجيد الفني والديكور"], "stone-marble":["الحجر والرخام"],
 "turning":["الخراطة"], "renewable-energy":["الطاقة المتجددة"], "welding":["اللحام"], "woodworking":["النجارة"],
 "woodworking-decor":["النجارة والديكور"], "vehicle-body-paint":["تجليس هياكل المركبات ودهانها"],
 "web-design":["تصميم صفحات الويب"], "mobile-applications":["تطبيقات الهواتف الذكية"], "audio-technology":["تقنيات الصوت وتطبيقاته"],
 "smart-buildings":["تكنولوجيا المباني الذكية"], "elevator-technology":["تكنولوجيا المصاعد"],
 "plumbing-central-heating":["تمديدات صحية وتدفأة مركزية"], "computer-maintenance":["صيانة أجهزة الحاسوب"],
 "industrial-machine-maintenance":["صيانة الآلات الصناعية"], "office-machine-maintenance":["صيانة الآلات المكتبية"],
 "electrical-installations":["كهرباء استعمال"], "automotive-electrical":["كهرباء السيارات"], "surveying-construction":["مساحة وبناء"],
 "automotive-mechanics":["ميكانيكا السيارات"], "aluminum-metal-forming":["الألمنيوم وتشكيل المعادن"],
}
canonical_labels = {"industrial-electronics":"الإلكترونيات الصناعية","graphic-design":"التصميم الجرافيكي",
                    "electrical-installations":"كهرباء الاستعمال","plumbing-central-heating":"تمديدات صحية وتدفئة مركزية"}
label_ids = {label:slug for slug,labels in slug_labels.items() for label in labels}
catalog = list(db["books"].values())
norm_specs, aliases, scopes, crosswalk = {}, {}, {}, []
scope_by_map_id = {}
book_associations = defaultdict(list)

def add_alias(cid, alias, relation, evidence):
    key = cid,alias,relation
    aliases[key] = {"canonical_id":cid,"alias_ar":alias,"relation":relation,"source_url":evidence}

def identity(label):
    slug = label_ids[label]
    return "specialization-"+slug, canonical_labels.get(slug, slug_labels[slug][0])

for grade in official["hierarchy"]:
    for branch in grade["branches"]:
        for spec in branch["specializations"]:
            grade_no, parent = grade["grade"], branch["id"]
            label = spec["specialization_label_ar"]
            cid, canonical = identity(label)
            scope_id = cid + f":grade-{grade_no:02}:{parent}"
            bid = by_path[grade_no,parent]["id"]
            status = current(spec["current_status"])
            norm_specs[cid] = {"id":cid,"label_ar":canonical}
            scope_by_map_id[spec["specialization_id"]] = scope_id
            scopes[scope_id] = {"id":scope_id,"canonical_id":cid,"branch_id":bid,"grade":grade_no,
                "branch":parent,"status":status,"source_url":spec["official_source"],"source_date":spec["source_date"],
                "confidence":spec["current_confidence"],"valid_from":None,"valid_to":None,
                "is_teacher_selectable":False,"book_ids":spec["textbook_assignments"],
                "regional_resources":spec.get("supplement_evidence",[])}
            official_aliases, historical, db_alias = set(), set(), set()
            if label != canonical:
                (historical if spec["source_date"]=="2021-02-16" else official_aliases).add(label)
                add_alias(cid,label,"HISTORICAL_LABEL" if spec["source_date"]=="2021-02-16" else "OFFICIAL_LABEL",spec["official_source"])
            if spec["database_status"]=="scoped book association" and label != canonical:
                db_alias.add(label)
                add_alias(cid,label,"DATABASE_LABEL",spec["official_source"])
            source_profile = school_sources["specialties"].get(label)
            if source_profile and source_profile[2] != "related" and source_profile[1] != canonical:
                alias = source_profile[1]
                official_aliases.add(alias)
                add_alias(cid,alias,"OFFICIAL_LABEL",school_sources["sources"][source_profile[0]]["url"])
            for v in spec.get("supplement_evidence",[]):
                if v["official_label_ar"] != canonical and v["official_label_ar"] != "الإنتاج النباتي+ التصنيع الغذائي":
                    add_alias(cid,v["official_label_ar"],"REGIONAL_RESOURCE_LABEL",v["url"])
            crosswalk.append({
                "canonical_id":cid,"canonical_label_ar":canonical,"grade":grade_no,"parent_branch":parent,
                "official_aliases":" | ".join(sorted(official_aliases)),"historical_aliases":" | ".join(sorted(historical)),
                "database_aliases":" | ".join(sorted(db_alias)),"current_status":status,
                "official_source":spec["official_source"],"source_date":spec["source_date"],
                "confidence":spec["current_confidence"],"notes":spec["notes"] + " " + spec["grade_availability"],
                "scope_id":scope_id,"school_evidence":spec.get("school_evidence"),
                "school_evidence_date":spec.get("school_evidence_date"),
            })

unplaced_source = official["unplaced_school_specializations"][0]
unplaced_id, unplaced_label = identity(unplaced_source["specialization_label_ar"])
norm_specs[unplaced_id] = {"id":unplaced_id,"label_ar":unplaced_label,"unplaced_evidence":unplaced_source | {"current_status":"CURRENT_UNCONFIRMED"}}
crosswalk.append({"canonical_id":unplaced_id,"canonical_label_ar":unplaced_label,"grade":"unknown",
                   "parent_branch":"unknown","official_aliases":"","historical_aliases":"","database_aliases":"",
                   "current_status":"CURRENT_UNCONFIRMED","official_source":unplaced_source["official_source"],
                   "source_date":unplaced_source["source_date"],"confidence":"LOW",
                   "notes":"School offering is confirmed. Grade, parent branch, textbook and semester are unconfirmed.",
                   "scope_id":"","school_evidence":unplaced_source["official_source"],"school_evidence_date":unplaced_source["source_date"]})
dump(OUT/"SPECIALIZATION-ALIASES.json",list(aliases.values()))

def provenance(url, title, date=None, kind="CURRICULUM_LISTING"):
    return {"source_url":url,"source_title":title,"source_date":date or None,
            "official_source":True,"evidence_type":kind,"retrieved_at":official["checked"]}

branches = [{**b,"status":current(b["current_status"])} for b in map_rel["branches"]]
by_cross = {(r["grade"],r["parent_branch"],r["scope_id"]):r for r in crosswalk}
for scope in scopes.values():
    row = by_cross[scope["grade"],scope["branch"],scope["id"]]
    scope["evidence"] = [provenance(scope["source_url"], row["canonical_label_ar"], scope["source_date"],
                                   "HISTORICAL_CATALOG" if scope["source_date"] == "2021-02-16" else "CURRICULUM_LISTING")]
    scope["evidence"].extend(provenance(resource["url"],resource["official_label_ar"],kind="REGIONAL_SUPPLEMENT")
                             for resource in scope["regional_resources"])
    if row["school_evidence"]:
        scope["evidence"].append(provenance(row["school_evidence"],row["canonical_label_ar"],row["school_evidence_date"],"SCHOOL_PROGRAM"))

book_by_id = {b["id"]:b for b in catalog}
gfx = compare[GFX]
assert gfx["httpStatus"] == 200 and gfx["contentType"] == "application/pdf" and gfx["pageCount"] > 0
with (ROOT/gfx["path"]).open("rb") as pdf:
    assert pdf.read(4) == b"%PDF"
    pdf.seek(0)
    assert hashlib.file_digest(pdf,"sha256").hexdigest() == gfx["checksum"]
assert not any(gfx["checksum"] == (b.get("file") or {}).get("checksum") for b in catalog)
gfx_book = {"id":GFX_ID,"title":"التصميم الجرافيكي","grade":12,"editionLabel":gfx["editionLabel"],
            "canonicalUrl":GFX,"checksum":gfx["checksum"],"pageCount":gfx["pageCount"],"rights":gfx["rights"],
            "textStatus":gfx["textStatus"],"needsOcr":gfx["needsOcr"],"units":[]}
ag_tech = "https://elearn.azureedge.net/Books/c12/12agr/agr12it.pdf"
ag_tech_id = "ps-edition-47f1c4d6e8a429e35c07"
assert compare[ag_tech]["checksum"] == book_by_id[ag_tech_id]["file"]["checksum"]

assignments = []
courses = {r["id"]:r["label_ar"] for r in map_rel["courses"]}
for r in official["resources"].values():
    aid = r["id"]
    observed = audit_assign.get(aid, {})
    scope = scope_by_map_id.get(r["specialization_id"])
    branch = by_path.get((r["grade"],r["branch"]),{})
    cid = r["course_code"]
    if scope:
        cid = "subject-" + scopes[scope]["canonical_id"]
        courses[cid] = norm_specs[scopes[scope]["canonical_id"]]["label_ar"]
    courses.setdefault(cid,r["subject"])
    bid = GFX_ID if r["official_pdf_url"] == GFX else r["existing_book_id"]
    is_broken = r["book_assignment_current_status"] == "BROKEN_OFFICIAL"
    status = current(r["book_assignment_current_status"])
    verified = bool(r["file_verified"] or bid == GFX_ID)
    assignment_verified = bool((observed.get("exact_scope_file_verified") or is_broken) and r["semester"]!="unknown")
    provenance_rows = [provenance(e["official_page"],e["subject"], observed.get("old_listing_date"),
                                  "HISTORICAL_CATALOG" if e["kind"]=="vocational" else "BOOK_LISTING")
                       for e in r["evidence"]]
    if observed.get("recent_evidence_url"):
        provenance_rows.append(provenance(observed["recent_evidence_url"],r["subject"],observed["recent_evidence_date"],"SCHOOL_PROGRAM"))
    if verified and r["official_pdf_url"]:
        provenance_rows.append(provenance(r["official_pdf_url"],r["title"],kind="TEXTBOOK_PDF"))
    row = {"id":aid,"grade":r["grade"],"branch":r["branch"],"branch_id":branch.get("id"),
           "specialization":r["specialization"],"specialization_scope_id":scope,"semester_scope":term(r["semester"]),
           "subject_id":cid,"subject":r["subject"],"title":r["title"],"book_edition_id":bid,"resource_type":r["resource_type"],
           "relationship_type":"SPECIALIZATION_SUBJECT" if scope else "COMMON_BRANCH_SUBJECT",
           "file_verified":verified,"assignment_verified":assignment_verified,"current_applicability":status,
           "is_teacher_selectable":bool(r["current_applicability_verified"] and verified and assignment_verified and
                                        branch.get("current_status")=="CURRENT_CONFIRMED" and observed.get("confidence")=="HIGH" and
                                        (not scope or scopes[scope]["status"]=="CURRENT_CONFIRMED")),
           "access_status":"BROKEN_OFFICIAL_NO_REPLACEMENT" if is_broken else ("VERIFIED" if verified else "UNVERIFIED"),
           "confidence":observed.get("confidence") or ("MEDIUM" if bid == GFX_ID else "LOW"),
           "valid_from":None,"valid_to":None,"evidence":provenance_rows,"official_pdf_url":r["official_pdf_url"],
           "notes":observed.get("reason","Live scope observation. The applicable textbook or semester needs official confirmation.")}
    if scope and bid and verified:
        book_associations[scope].append(bid)
    assignments.append(row)

assignments.append({"id":stable("assignment",12,"agricultural","unknown","technology"),"grade":12,"branch":"agricultural",
    "branch_id":by_path[12,"agricultural"]["id"],"specialization":None,"specialization_scope_id":None,
    "semester_scope":"unknown","subject_id":"technology","subject":"تكنولوجيا المعلومات","title":"تكنولوجيا المعلومات",
    "book_edition_id":ag_tech_id,"resource_type":"student_textbook","relationship_type":"COMMON_BRANCH_SUBJECT",
    "file_verified":True,"assignment_verified":False,"current_applicability":"CURRENT_UNCONFIRMED",
    "is_teacher_selectable":False,"access_status":"VERIFIED","confidence":"MEDIUM","valid_from":None,"valid_to":None,
    "evidence":[provenance(PORTAL+"/c12/12agr/cur12agr/","مكتبة الفرع الزراعي"),provenance(ag_tech,"تكنولوجيا المعلومات",kind="TEXTBOOK_PDF")],
    "official_pdf_url":ag_tech,"notes":"Byte-identical to the registered literary file. Agricultural listing does not establish a term or current assignment."})
courses.setdefault("technology","تكنولوجيا المعلومات")

def checksum(row):
    if row["book_edition_id"] == GFX_ID:
        return gfx["checksum"]
    return (book_by_id.get(row["book_edition_id"],{}).get("file") or {}).get("checksum")

vocational = {"industrial","agricultural","vocational","hospitality","home-economics"}
shared = defaultdict(list)
for row in assignments:
    if row["branch"] in vocational and not row["specialization"] and row["file_verified"] and row["assignment_verified"] and checksum(row):
        key = (row["grade"],row["subject_id"],row["semester_scope"],checksum(row))
        shared[key].append(row)
for group in shared.values():
    if len({r["branch"] for r in group}) > 1:
        for row in group:
            row["relationship_type"] = "SHARED_VOCATIONAL_SUBJECT"

for key, scope in scopes.items():
    scope["book_ids"] = sorted(set(book_associations[key]))
    records = [a for a in assignments if a["specialization_scope_id"] == key]
    scope["is_teacher_selectable"] = any(r["is_teacher_selectable"] for r in records)
    cross = by_cross[scope["grade"],scope["branch"],key]
    cross["associated_book_ids"] = " | ".join(scope["book_ids"])
    cross["semester_scope"] = " | ".join(sorted({r["semester_scope"] for r in records})) or "unknown"
    cross["national_grade_placement_current_verified"] = False
    cross["current_book_assignment_confirmed"] = scope["is_teacher_selectable"]
table(OUT/"SPECIALIZATION-CROSSWALK.csv",crosswalk)
by_id = {r["id"]:r for r in assignments}
assert set(courses) >= {a["subject_id"] for a in assignments}
assert sum(a["is_teacher_selectable"] for a in assignments) == 258
assert sum(bool(book_associations[s]) for s in scopes) == 33, [s for s in scopes if book_associations[s]]

gaps = []
def decision(problem, row, status, evidence, confidence, note, *, subject="", book="", specialization=""):
    grade, branch = row.get("grade",""), row.get("branch","") or ""
    spec = specialization or row.get("specialization","") or row.get("specialization_label_ar","") or ""
    subject = subject or row.get("subject","")
    book = book or row.get("database_book_id","")
    item = {"original_gap_id":row.get("requirement_id") or stable("gap",problem,row),"original_problem":problem,
            "final_status":status,"final_grade":grade,"final_branch":branch,
            "final_specialization":spec,"final_subject":subject,"final_book":book,
            "evidence":evidence,"confidence":confidence,"notes":note}
    gaps.append(item)
    return item

def gap_input(name):
    return csv_read(MAP/"gaps"/(name+".csv"))

def unresolved(name, records):
    table(OUT/"gaps"/(name+".csv"),records,list(gaps[0]))

for row in gap_input("MISSING-PATHS"):
    branch = by_path[int(row["grade"]),row["branch"]]
    decision("MISSING_PATH",row,"STRUCTURE_MAPPED_PROVISIONAL",branch["official_source"],"MEDIUM",
             "Grade-specific audit path created. National current branch and textbook assignment still require a Ministry roster.")
for row in gap_input("MISSING-SPECIALIZATIONS"):
    scope_id = scope_by_map_id.get(row["specialization_id"])
    if scope_id:
        scope = scopes[scope_id]
        books = scope["book_ids"]
        decision("MISSING_SPECIALIZATION",row,"STRUCTURE_MAPPED_BOOK_PENDING",row["official_source"],
                 scope["confidence"],"Exact grade and branch are recorded with evidence. " +
                 ("Verified file candidate; exact semester and current assignment unconfirmed." if books else
                  "No exact-scope validated textbook association."),book=" | ".join(books),
                 specialization=norm_specs[scope["canonical_id"]]["label_ar"])
    else:
        decision("MISSING_SPECIALIZATION",row,"UNKNOWN_PLACEMENT",row["official_source"],"LOW",
                 "School offering verified. National branch, grade, book and semester remain unknown.")

for row in gap_input("MISSING-SUBJECTS"):
    matched = [r for r in assignments if r["grade"]==int(row["grade"]) and r["branch"]==row["branch"] and
               (r["specialization"] or "") == row["specialization"] and r["subject"] == row["subject"] and
               (r["semester_scope"]==term(row["semester"]) or r["semester_scope"]=="annual")]
    assert len(matched)==1, (row,matched)
    a = matched[0]
    decision("MISSING_SUBJECT",row,"SUBJECT_MAPPED_BOOK_OR_TERM_PENDING",row["official_page"],"MEDIUM",
             "Subject mapping recorded. " + ("Imported validated edition; present term and assignment unconfirmed." if a["file_verified"] else
             "Portal has the subject but no validated textbook file."),book=a["book_edition_id"] or "")

for row in gap_input("WRONG-BRANCH-ASSIGNMENTS"):
    grade10 = row["grade"] == "10"
    decision("WRONG_SCOPE",row,"SHARED_SUBJECT_SCOPE" if grade10 else "UMBRELLA_SCOPE",
             PORTAL+("/c10-cur10/" if grade10 else "/11m/"),"HIGH",
             ("One supplemental periodic table appeared under two unsupported Grade 10 branches. Retained as an unassigned reference."
              if grade10 else "Generic vocational placement archived. The official table names branches. A title-only match cannot establish an exact parent."),
             subject=row["title"])

for row in official["excluded_or_historical_scopes"]:
    decision("LEGACY_OR_EXTRA_SCOPE",row,row["classification"],row["source"],"HIGH",row["action"],subject=row["label"])

expected = gap_input("CURRENT-STATUS-GAPS")
book_crosswalk = []
for row in expected:
    candidates = [a for a in audit_assign.values() if a["book_id"]==row["database_book_id"] and
        a["grade"]==int(row["grade"]) and (a["branch"] or "")==row["branch"] and
        (a["specialization"] or "")==row["specialization"] and a["semester"]==row["semester"] and a["subject"]==row["subject"]]
    assert len(candidates)==1, (row,candidates)
    a = candidates[0]
    r = by_id[a["assignment_id"]]
    note = r["notes"]
    status = "HOLD_NATIONAL_ASSIGNMENT_UNCONFIRMED"
    book_crosswalk.append({"book_id":a["book_id"],"grade":r["grade"],"branch":r["branch"],"specialization":r["specialization"],
        "semester":r["semester_scope"],"subject":r["subject"],"edition":book_by_id[a["book_id"]].get("editionLabel"),
        "file_verified":r["file_verified"],"assignment_verified":r["assignment_verified"],"current_applicability":r["current_applicability"],
        "official_listing_url":a["official_page"],"listing_date":a["old_listing_date"],
        "newer_evidence_url":a["recent_evidence_url"] or "","newer_evidence_date":a["recent_evidence_date"] or "",
        "decision":status,"confidence":r["confidence"],"notes":note})
    decision("UNCONFIRMED_ASSIGNMENT",row,status,a["official_page"],r["confidence"],note)
table(OUT/"BOOK-ASSIGNMENT-CROSSWALK.csv",book_crosswalk)

for row in gap_input("MISSING-BOOKS"):
    decision("MISSING_CURRENT_BOOK",row,"BROKEN_OFFICIAL_NO_REPLACEMENT",row["official_url"],"HIGH",
             "Official tab loads. The PDF returned 404 in Playwright; checked official alternatives supplied no replacement.",
             book=row["database_match"])
for row in csv_read(CERT/"broken-official-links.csv"):
    decision("BROKEN_OFFICIAL_URL",row,
        "ALTERNATE_LINK_BROKEN_CURRENT_TAB_AVAILABLE" if row["requirement_kind"]=="broken_alternate_listing" else "BROKEN_OFFICIAL_NO_REPLACEMENT",
        row["official_pdf_url"],"HIGH",row["notes"])

editions = csv_read(CERT/"gap-closure/OFFICIAL-EDITION-DECISIONS.csv")
for row in editions:
    classification = ("SAME_EDITION_ALT_URL" if row["alternate_sha256"] and row["alternate_sha256"]==row["portal_sha256"] else
                      "DISTINCT_RESOURCE" if row["classification"]=="same_book_different_edition" else "UNKNOWN")
    row["normalized_classification"] = classification
    decision("EDITION_CONFLICT",row,classification,row["alternate_pdf_url"]+" | "+row["portal_pdf_url"],
             row["confidence"],row["reviewer_note"],book=row["portal_database_book_id"])
table(OUT/"BOOK-EDITION-RECONCILIATION.csv",editions)

for row in gap_input("DATABASE-EXTRAS"):
    decision("DATABASE_EXTRA",row,"RETAINED_OUTSIDE_PRODUCTION",row["canonical_url"],"LOW",
             "Existing classification: " + row["classification"] + " / " + row["map_classification"],subject=row["title"])

for row in csv_read(PROD/"MANUAL-APPLICABILITY.csv"):
    decision("MANUAL_APPLICABILITY",row,row.get("current_status") or "UNKNOWN",row.get("official_page",""),
             row.get("confidence") or "LOW",row.get("reason") or "Pending official assignment evidence.")

table(OUT/"GAP-DECISIONS.csv",gaps)
names = {"MISSING-BRANCHES":{"MISSING_PATH"},"MISSING-SPECIALIZATIONS":{"MISSING_SPECIALIZATION"},
         "MISSING-SUBJECTS":{"MISSING_SUBJECT"},"MISSING-BOOKS":{"MISSING_CURRENT_BOOK"},
         "WRONG-SCOPE-ASSIGNMENTS":{"WRONG_SCOPE"},"UNKNOWN-PLACEMENT":{"MISSING_SPECIALIZATION"},
         "UNCONFIRMED-CURRENT-ASSIGNMENTS":{"UNCONFIRMED_ASSIGNMENT"},"BROKEN-OFFICIAL-LINKS":{"BROKEN_OFFICIAL_URL"},
         "LEGACY-ONLY":{"LEGACY_OR_EXTRA_SCOPE","DATABASE_EXTRA"}}
for name, types in names.items():
    unresolved(name,[r for r in gaps if r["original_problem"] in types and
        (name!="UNKNOWN-PLACEMENT" or r["final_status"]=="UNKNOWN_PLACEMENT") and
        (name!="LEGACY-ONLY" or ("LEGACY" in r["final_status"] or "LEGACY" in r["notes"]))])

outlines = {}
for book_id, manifest in load(OUT/"outline-manifest.json").items():
    copy = book_by_id[book_id]
    file = files[copy["canonicalUrl"]]
    with (ROOT/file["pagePath"]).open() as data:
        pages = {row["page"]:row["text"] for row in map(json.loads,data)}
    units = manifest["units"]
    offset = manifest["printedOffset"]
    digits = str.maketrans("٠١٢٣٤٥٦٧٨٩", "0123456789")
    toc_numbers = set(re.findall(r"\d+",pages[manifest["tocPage"]].translate(digits)))
    rows = []
    for n, (start,label,lessons) in enumerate(units,1):
        assert start in pages and pages[start].strip()
        stop = units[n][0]-1 if n<len(units) else manifest["lastPrintedPage"]+offset
        assert start <= stop <= file["pageCount"]
        children = []
        for i, (printed, title) in enumerate(lessons,1):
            page = printed+offset
            assert str(printed) in toc_numbers and start<=page<=stop and pages[page].strip()
            # Store certain starts. End boundaries require review, especially if exercises intervene.
            children.append({"id":stable("final-lesson",book_id,n,i),"title":title,"order":i,
                "pageStart":page,"pageEnd":None,"printedPageStart":printed,"sourceUrl":file["url"],"reviewStatus":"AUTO_EXTRACTED"})
        rows.append({"id":stable("final-unit",book_id,n),"title":label,"order":n,"pageStart":start,"pageEnd":stop,
            "sourceUrl":file["url"],"tocPdfPage":manifest["tocPage"],"reviewStatus":"AUTO_EXTRACTED","lessons":children})
    outlines[book_id] = rows

current_rows = [a for a in assignments if a["is_teacher_selectable"]]
safe_ids = {a["id"] for a in current_rows}
assert safe_ids == {aid for g in old_current["hierarchy"] for b in g["tracks"] for t in b["semesters"]
                    for s in t["subjects"] for aid in s["assignmentIds"]}
production = {**old_current,"assignments":{a["id"]:a for a in current_rows}}
dump(OUT/"CURRENT-PRODUCTION-TREE.json",production)
teacher = []
for grade in old_current["hierarchy"]:
    grade_branches = []
    for track in grade["tracks"]:
        branch = by_path[grade["number"],track["id"]]
        grade_branches.append({"id":branch["id"],"labelAr":track["label"],"status":"CURRENT_CONFIRMED",
            "specializations":[],"semesters":track["semesters"]})
    teacher.append({"id":grade["id"],"grade":grade["number"],"labelAr":grade["label"],"branches":grade_branches})
dump(OUT/"TEACHER-SELECTION-TREE.json",{"academicYear":YEAR,"grades":teacher,"subjects":old_current["subjects"],"books":old_current["books"]})

full = {"academicYear":YEAR,"grades":official["hierarchy"],"branches":branches,"specializations":list(norm_specs.values()),
        "specializationScopes":list(scopes.values()),"unplacedSpecializations":[crosswalk[-1]],
        "subjects":courses,"assignments":assignments,"candidateBookEditions":[gfx_book],"editionOutlines":outlines,
        "excludedOrHistoricalScopes":official["excluded_or_historical_scopes"],"priorAudit":old_audit}
dump(OUT/"ALL-KNOWN-CURRICULUM-TREE.json",full)

# Preserve all source rows, even where the same requirement occurs in multiple input audits.
for item in gaps:
    item["decision_id"] = stable("decision",item)
assert len({r["decision_id"] for r in gaps}) == len(gaps)
dump(OUT/"DATABASE-SEED.json",{"academicYear":YEAR,"specializations":list(norm_specs.values()),"scopes":list(scopes.values()),
     "aliases":list(aliases.values()),"courses":courses,"assignments":assignments,"gapDecisions":gaps,"outlines":outlines,
     "officialFileEvidence":[gfx_book],"alternateOfficialFiles":[{"url":ag_tech,"edition":ag_tech_id,
        "checksum":compare[ag_tech]["checksum"],"listing":PORTAL+"/c12/12agr/cur12agr/"}]})

stats = {"grades":len(official["hierarchy"]),"named_main_branches":prior_stats["current_branches"],"main_paths":23,
         "extended_paths":len(branches),"placed_specializations":len(scopes),"unplaced_specializations":1,
         "distinct_specialization_identities":len(norm_specs),"placed_by_status":dict(Counter(s["status"] for s in scopes.values())),
         "specializations_with_verified_file_candidate":sum(bool(s["book_ids"]) for s in scopes.values()),
         "baseline_specialization_exact_book_associations":32,
         "active_wrong_scopes":0,"original_wrong_scopes":13,"current_book_assignments":len(current_rows),
         "known_current_requirements":sum(r["current_applicability"]=="CURRENT_CONFIRMED" for r in assignments),
         "file_verified_exact_scope":sum(a["exact_scope_file_verified"] for a in audit_assign.values()),
         "observed_core":len(audit_assign),"observed_core_with_verified_candidate":sum(a["file_verified"] for a in audit_assign.values()),
         "validated_official_pdfs":len({f["checksum"] for f in [*files.values(),gfx] if f.get("checksum")}),
         "broken_urls":len(csv_read(CERT/"broken-official-links.csv")),"unconfirmed_assignments_reviewed":len(book_crosswalk),
         "decisions":len(gaps),"edition_conflicts":dict(Counter(r["normalized_classification"] for r in editions)),
         "production_with_outlines":sum(bool(b["units"]) for b in old_current["books"].values())}
dump(OUT/"statistics.json",stats)

# Questions are grouped by the specific decision the Ministry can resolve.
questions = [
    ("R11","11","Industrial, Agricultural, Home Economics, Hospitality","Placed scopes in the crosswalk",
     "Confirm the grade and named parent of the listed 2026/27 Grade 11 offerings and the textbook edition/term for each surviving 2021 row.",
     "The dated national table establishes archival scope. Recent school evidence establishes local offerings only.",VOC+" | https://www.moe.edu.ps/c/30830 | https://www.moe.edu.ps/c/30826"),
    ("R12","12","Industrial, Agricultural, Home Economics, Hospitality","14 new structural mappings",
     "Confirm the national grade/branch/subject scope and required edition and term for each held Grade 12 specialization row.",
     "Portal libraries and Gaza materials establish some labels or regional resources. They do not supply the national roster.",
     PORTAL+"/cir12/ | https://www.moe.edu.ps/gaza/subjects"),
    ("AL","11 or 12","Unplaced","الألمنيوم وتشكيل المعادن",
     "Specify grade, parent branch, subject and edition/term for the Yatta offering.",
     "The announcement does not partition Grades 11 and 12 or name textbooks.","https://www.moe.edu.ps/c/30830"),
    ("GFX","12","Industrial","التصميم الجرافيكي",
     "Confirm the required term and 2026/27 applicability of the registered pilot edition.",
     "Official library links the pilot PDF. Cover and listing did not establish term.",PORTAL+"/c12/12in/cur12in/ | "+GFX),
    ("AG","12","Agricultural","إنتاج نباتي | إنتاج حيواني",
     "Provide the required student editions for the two Semester 1 subject tabs, and clarify term eligibility for shared agricultural Technology.",
     "The specialization tabs provide no book link. The Agricultural Technology PDF matches Literary bytes and has no Agricultural term.",
     PORTAL+"/c12agr/ | "+ag_tech),
    ("SH11","11","Sharia","المطالعة والقواعد والعروض والتعبير",
     "Provide the official replacement URL for Semester 2.",
     "The current subject tab links a PDF returning 404. No validated official substitute was found.",
     live["sharia-missing"]["url"]+" | https://elearn.azureedge.net/Books/c11/11re/ar11-re1p2.pdf"),
    ("SH12","12","Sharia","العقيدة",
     "Confirm the assigned edition, applicable terms, and student PDF.",
     "The annual subject tab supplies no verified student PDF.",PORTAL+"/c12re/#3aqida"),
    ("ED","11–12","Named in book crosswalk","Rows marked probable or unresolved",
     "Identify the controlling 2026/27 editions for conflicting releases, including Grade 11 Entrepreneurship Management, Accounting and Small Projects.",
     "Files can be validated, but distinct bytes or a historical imprint do not establish supersession.",
     PORTAL+"/c11ri/ | "+VOC+" | https://www.moe.edu.ps/class12/books"),
    ("LEG","12","Legacy / third-party labels","تكنولوجي | تجاري",
     "Confirm whether either historic or third-party label is still an authorized 2026/27 scope and whether a formal alias exists.",
     "Current Portal branches do not include either label as a standalone path. Ministry historic evidence establishes a past Technology branch.",
     PORTAL+"/cir12/ | https://moe.edu.ps/c/12970 | https://www.moe.edu.ps/class12/books"),
]
cols = ["id","grade","branch","specialization_or_book","question","why_unresolved","evidence_checked"]
table(OUT/"MINISTRY-UNRESOLVED.csv",[dict(zip(cols,r)) for r in questions])
lines = ["# Ministry clarification pack","","The nine questions refer to the exact grade and scope rows in the crosswalks. Local school evidence, regional materials and national book assignments have separate status fields.","",
    "| ID | Affected grade | Branch | Specialization or book | Question | Why unresolved | Evidence already checked |",
    "|---|---|---|---|---|---|---|"]
for row in questions:
    values = [x.replace(" | "," · ") for x in row]
    values[-1] = " ".join(f"[Source {i}]({u})" for i,u in enumerate(row[-1].split(" | "),1))
    lines.append("| " + " | ".join(values) + " |")
(OUT/"MINISTRY-CLARIFICATION-PACK.md").write_text("\n".join(lines)+"\n",encoding="utf-8")
