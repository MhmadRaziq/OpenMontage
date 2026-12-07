"""Reconcile current official listings with the pre-map curriculum database."""
import csv
import hashlib
import json
import re
from collections import Counter, defaultdict
from pathlib import Path
from urllib.parse import urldefrag

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "curriculum-map"
CERT = ROOT / "curriculum-certification"
PROD = ROOT / "curriculum-production"


def read(path):
    return json.loads(path.read_text(encoding="utf-8"))


def rows(path):
    with path.open(encoding="utf-8-sig") as f:
        return list(csv.DictReader(f))


def write_json(path, data):
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def write_csv(path, values, fields=None):
    with path.open("w", encoding="utf-8-sig", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=fields or list(values[0]), extrasaction="ignore")
        writer.writeheader()
        writer.writerows(values)


def norm(value):
    return re.sub(r"\s+", " ", re.sub(r"[\u064b-\u065f\u0670]", "", value)
                  .replace("أ", "ا").replace("إ", "ا").replace("آ", "ا").replace("چ", "ج")).strip()


def identifier(prefix, *parts):
    return prefix + "-" + hashlib.sha256(json.dumps(parts, ensure_ascii=False).encode()).hexdigest()[:16]


def term_values(term):
    return ("1", "2") if term == "both" else (term,)


def pct(a, b):
    return f"{a / b:.1%}" if b else "n/a"


main_paths = {
    10: {"academic": "c10_aca", "vocational": "c10_meh"},
    11: {"scientific": "c11s", "industrial": "c11en", "agricultural": "c11agr",
         "literary": "c11h", "sharia": "c11re", "entrepreneurship": "c11ri"},
    12: {"scientific": "c12s", "industrial": "c12in", "agricultural": "c12agr",
         "literary": "c12h", "sharia": "c12re", "entrepreneurship": "c12ri"},
}
live = {e["url"]: e for e in read(OUT / "evidence/live-portal.json") if e.get("status") == 200}
nav = live["https://elearn.edu.ps/"]["nav"]
vocational_url = "https://elearn.edu.ps/11m/"
gaza_url = "https://www.moe.edu.ps/gaza/subjects"
yearbook = "https://www.moe.edu.ps/uploads/2026_book.pdf#page=26"
qalqilya = "https://www.moe.edu.ps/c/30227"
expected = read(CERT / "OFFICIAL-EXPECTED-TREE.json")
master = read(ROOT / "curriculum-ingestion/curriculum-master.json")
audit = read(PROD / "ALL-KNOWN-CURRICULUM-TREE.json")
current = read(PROD / "CURRENT-CURRICULUM-TREE.json")
scope_audit = {r["assignment_id"]: r for r in audit["assignments"] if r["scope_origin"] == "observed_core"}
source_profiles = read(PROD / "evidence/specialization-sources.json")
catalog = master["books"]
vlookup = {u: (x["cells"][0], x["cells"][1]) for x in live[vocational_url]["rows"]
           if len(x["cells"]) > 1 for _, u in x["links"]}
assert len(vlookup) == 68
assert len(expected["grades"]) == 12
assert live[gaza_url]["status"] == 200
for grade, branches in list(main_paths.items()) + [(n, {None: f"c{n}"}) for n in range(1, 10)]:
    for path in branches.values():
        assert live[f"https://elearn.edu.ps/{path}/"]["tabs"], (grade, path)
assert all(any(path in url for _, url in nav) for grade in (10, 12) for path in main_paths[grade].values())
assert len([url for _, url in nav if "/landing3/c11" in url]) >= 6

branch_labels = {(g["grade"], b["id"]): b["label"] for g in expected["grades"] for b in g["branches"]}
branch_labels.update({(12,"home-economics"): "الاقتصاد المنزلي", (12,"hospitality"): "الفندقي"})
path_exclusions = {(10,None)}
specials = {}
resources = {}
portal_links = {
    (page["url"], tab["panel"], pdf): label
    for page in live.values() for tab in page["tabs"] for label, pdf in tab["books"]
}

for g in expected["grades"]:
    grade = g["grade"]
    for branch in g["branches"]:
        bid = branch["id"]
        for scope in [branch, *branch["specializations"]]:
            label = scope["label"] if scope is not branch else None
            if label:
                specials[(grade,bid,label)] = {"source":vocational_url if grade == 11 else "", "date":"2021-02-16" if grade == 11 else None,
                    "scope":"textbook_listing", "resources":set(), "supplemental":set()}
            for subjects in scope["semesters"].values():
                for subject, entries in subjects.items():
                    for entry in entries:
                        rid = entry["requirementId"]
                        old = scope_audit.get(rid, {})
                        edition = catalog.get(old.get("book_id"), {})
                        if label:
                            spec = specials[(grade,bid,label)]
                            spec["source"] = spec["source"] or entry["officialPage"]
                            spec["resources"].add(rid)
                        observed_vocational = vlookup.get(entry["officialPdfUrl"]) if grade == 11 else None
                        if observed_vocational:
                            assert {"agricultural":"الزراعي","entrepreneurship":"الريادة والأعمال",
                                    "home-economics":"الاقتصاد المنزلي","hospitality":"الفندقي",
                                    "industrial":"الصناعي"}[bid] == observed_vocational[0]
                        if grade == 11 and label:
                            assert observed_vocational, (grade,bid,label)
                        page, panel = urldefrag(entry["officialPage"])
                        resources[rid] = {
                            "id":rid, "grade":grade, "branch":bid, "specialization":label,
                            "semester":entry["semesterScope"], "subject":subject,
                            "course_code":"vocational-specialization-course" if label else old.get("subject_id", subject),
                            "title":entry["title"], "resource_type":entry["resourceType"], "official_page":entry["officialPage"],
                            "official_pdf_url":entry["officialPdfUrl"], "evidence":entry["listingEvidence"],
                            "live_listing_label_ar":observed_vocational[1] if observed_vocational else
                                portal_links.get((page,panel,entry["officialPdfUrl"])),
                            "source_branch_label_ar":observed_vocational[0] if observed_vocational else None,
                            "existing_book_id":old.get("book_id"), "file_verified":old.get("file_verified", False),
                            "current_applicability_verified":old.get("current_applicability_verified", False),
                            "book_assignment_current_status":old.get("current_status", "CURRENT_UNCONFIRMED"),
                            "units":[{"title":u["title"], "page_start":u.get("pageStart"),"page_end":u.get("pageEnd"),
                                      "lessons":[{"title":l["title"],"page_start":l.get("pageStart"),"page_end":l.get("pageEnd")}
                                                 for l in u["lessons"]]} for u in edition.get("units", [])],
                        }

gaza_alias = {"التصميم الجرافيكي":"التصميم الچرافيكي", "الالكترونيات الصناعية":"الإلكترونيات الصناعية",
              "تصميم صفحات الويب":"تصميم صفحات الويب", "تطبيقات الهواتف":"تطبيقات الهواتف الذكية",
              "طاقة متجددة":"الطاقة المتجددة", "ميكانيك سيارات":"ميكانيكا السيارات",
              "كهرباء سيارات":"كهرباء السيارات", "صيانة حاسوب":"صيانة أجهزة الحاسوب", "كهرباء استعمال":"كهرباء استعمال",
              "النجارة والديكور":"النجارة والديكور"}
gaza_alias = {norm(k):v for k,v in gaza_alias.items()}
for row in rows(CERT / "gaza-program-resources.csv"):
    scope, title = row["scope"], row["title"]
    if "الثاني عشر" not in scope:
        continue
    if "الرسم الصناعي" in scope:
        label = gaza_alias.get(norm(title), title)
        parent = "industrial"
    elif "اقتصاد منزلي" in scope and "خاصة" in title:
        label = "التجميل" if "تجميل" in title else "تصميم الملابس"
        parent = "home-economics"
    elif "زراعي" in scope:
        label = "إنتاج حيواني" if "حيواني" in title else "إنتاج نباتي"
        parent = "agricultural"
    else:
        continue
    entry = specials.setdefault((12,parent,label), {"source":gaza_url,"date":None,"scope":"regional_supplement",
                                                    "resources":set(),"supplemental":set()})
    entry["supplemental"].add((row["title"], row["scope"], row["url"]))

# Public school offerings with no exact grade placement are retained separately.
unplaced = [{"specialization_label_ar":"الألمنيوم وتشكيل المعادن","grades_at_school":[11,12],"grade":None,"branch":None,
             "official_source":"https://www.moe.edu.ps/c/30830","source_date":"2026-11-05",
             "evidence_type":"specialization_exists","current_status":"CURRENT_CONFIRMED",
             "current_confidence":"HIGH","book_assignment_current_status":"UNKNOWN",
             "notes":"Yatta names this offering. No grade split, national branch placement or textbook assignment is stated. Keep separate from welding and turning."}]

db_special = {(b["grade"], a["branch"], norm(a["specialization"])) for b in catalog.values()
              for a in b.get("scopeAssignments", []) if a.get("specialization")}
special_inventory = []
for (grade,branch,label), value in sorted(specials.items()):
    sid = identifier("spec", grade, branch, norm(label))
    book_ids = sorted(value["resources"])
    school = source_profiles["specialties"].get(label)
    school_info = source_profiles["sources"][school[0]] if school else None
    current_exists = bool(school and school[2] != "related")
    if grade == 11 and current_exists:
        status = "CURRENT_CONFIRMED"
        confidence = "HIGH"
    elif grade == 12 and (value["scope"] == "textbook_listing" or current_exists):
        status,confidence = "CURRENT_PROBABLE","MEDIUM"
    elif value["scope"] == "regional_supplement":
        status,confidence = "CURRENT_UNCONFIRMED","LOW"
    else:
        status,confidence = "HISTORICAL","MEDIUM"
    if label in ("تطبيقات الهواتف الذكية", "تجليس هياكل المركبات ودهانها") and grade == 11:
        school_info = {"url":qalqilya,"date":"2024-08-28","coverage":"school-specific historical"}
        status,confidence = "HISTORICAL","MEDIUM"
    available = "no 2026/27 exact-grade placement confirmed"
    if grade == 11 and school and school[0] == "kafr":
        available = "Grade 11 at one named school, not a national roster"
    eligibility = any(resources[r]["book_assignment_current_status"] == "CURRENT_CONFIRMED" for r in book_ids)
    special_inventory.append({
        "grade":grade,"branch":branch,"specialization_id":sid,"specialization_label_ar":label,
        "official_source":value["source"],"source_date":value["date"],"current_status":status,
        "specialization_current_status":status,"current_confidence":confidence,
        "book_assignment_current_status":"CURRENT_CONFIRMED" if eligibility else "CURRENT_UNCONFIRMED" if book_ids else "UNKNOWN",
        "school_evidence":school_info["url"] if school_info else None,
        "school_evidence_date":school_info["date"] if school_info else None,
        "evidence_type":"related_school_program" if school and school[2] == "related" else (
            "specialization_exists" if school_info else value["scope"]),
        "grade_availability":available,"textbook_assignments":book_ids,
        "supplement_urls":[url for _,_,url in sorted(value["supplemental"])],
        "supplement_evidence":[{"official_label_ar":title,"official_scope_ar":scope,"url":url,
                                "evidence_type":"regional_supplement"} for title,scope,url in sorted(value["supplemental"])],
        "database_status":"scoped book association" if (grade,branch,norm(label)) in db_special else "no normalized specialization mapping",
        "notes":"Historical evidence records the older listing only. School and regional evidence does not establish current textbook use."
                 if status == "HISTORICAL" else "School and regional evidence does not establish national textbook use.",
    })
    for rid in book_ids:
        resources[rid]["specialization_id"] = sid

for row in unplaced:
    row["specialization_id"] = identifier("spec-unplaced", row["specialization_label_ar"])

for r in resources.values():
    r.setdefault("specialization_id",None)

existing_paths = {(g["number"],t["id"]) for g in master["hierarchy"] for t in g["tracks"]
                  if any(s["subjects"] for s in t["semesters"])}
published = {(a["grade"],a["branch"]) for a in scope_audit.values() if a["current_status"] == "CURRENT_CONFIRMED"}
by_branch = defaultdict(list)
for r in resources.values():
    by_branch[(r["grade"],r["branch"],r["specialization_id"])].append(r)
branches = []
live_subjects = []
for (grade,bid),label in sorted(branch_labels.items(), key=lambda i:(i[0][0],i[0][1] or "")):
    if (grade,bid) in path_exclusions:
        continue
    main = grade <= 9 or bid in main_paths.get(grade,{})
    url = f"https://elearn.edu.ps/{main_paths.get(grade,{}).get(bid,f'c{grade}')}/" if main else yearbook
    if main:
        for tab in live[url]["tabs"]:
            if tab["books"] or tab["subject"] and not tab["subject"].startswith(("اختر", "الفصل")):
                live_subjects.append({"grade":grade,"branch":bid,"semester":tab["term"],"subject":tab["subject"],
                                      "official_page":url+"#"+tab["panel"],"available_book_links":[u for _,u in tab["books"]]})
    branches.append({"grade":grade,"id":bid,"label_ar":label,"status":"CURRENT_CONFIRMED" if main else "CURRENT_PROBABLE",
                     "official_source":url,"source_date":"2026-11-24" if main else "2026",
                     "source_date_kind":"live observation" if main else "prior 2025/26 cohort yearbook",
                     "common_assignments":[r["id"] for r in by_branch[(grade,bid,None)]],
                     "specializations":[s["specialization_id"] for s in special_inventory if (s["grade"],s["branch"])==(grade,bid)],
                     "teacher_visibility":(grade,bid) in published})

def term_nodes(assignments):
    values = defaultdict(lambda:defaultdict(list))
    for r in assignments:
        for term in term_values(r["semester"]):
            values[term][r["subject"]].append(r["id"])
    return {k:dict(v) for k,v in values.items()}

by_id = {x["specialization_id"]:x for x in special_inventory}
hierarchy = []
for g in expected["grades"]:
    hierarchy.append({"grade":g["grade"],"label":g["label"],"branches":[{
        **b,"semesters":term_nodes(by_branch[(b["grade"],b["id"],None)]),
        "specializations":[{**by_id[sid],"inherits_branch_common":True,
            "semesters":term_nodes(by_branch[(b["grade"],b["id"],sid)])} for sid in b["specializations"]],
    } for b in branches if b["grade"]==g["grade"]]})
map_data = {"authority":"Palestinian Education Portal and Ministry only","academic_year":"2026/27","checked":"2026-11-24",
            "hierarchy":hierarchy,"resources":resources,"live_subject_observations":live_subjects,
            "unplaced_school_specializations":unplaced,
            "scope_evidence":expected["scopeEvidence"],"excluded_or_historical_scopes":expected["excludedOrHistoricalScopes"]}
write_json(OUT/"OFFICIAL-CURRICULUM-MAP.json",map_data)
write_json(OUT/"CURRENT-CURRICULUM-TREE.json",current)
write_json(OUT/"ALL-KNOWN-CURRICULUM-TREE.json",{**audit,"official_map":map_data})
write_csv(OUT/"VOCATIONAL-SPECIALIZATIONS.csv",special_inventory+unplaced)

gaps = OUT / "gaps"
missing_paths = [{"grade":b["grade"],"branch":b["id"],"specialization":"","official_status":b["status"],
                  "database_status":"no exact grade/branch scope","gap_type":"missing_branch_scope"}
                 for b in branches if (b["grade"],b["id"]) not in existing_paths]
missing_specials = []
for s in special_inventory:
    if s["database_status"] == "scoped book association":
        continue
    linked = [resources[i] for i in s["textbook_assignments"]]
    gap_type = "book_or_subject_without_specialization" if any(b["existing_book_id"] for b in linked) else (
        "regional_scope_no_assignment" if s["supplement_urls"] else "official_scope_no_database_assignment")
    missing_specials.append({**s,"gap_type":gap_type,"database_match":" | ".join(
        b["existing_book_id"] for b in linked if b["existing_book_id"])})
missing_specials.extend({**s,"gap_type":"ministry_placement_required","database_match":""} for s in unplaced)
write_csv(gaps/"MISSING-PATHS.csv",missing_paths,["grade","branch","specialization","official_status","database_status","gap_type"])
write_csv(gaps/"MISSING-SPECIALIZATIONS.csv",missing_specials,
          ["grade","branch","specialization_id","specialization_label_ar","official_source","source_date","school_evidence",
           "school_evidence_date","current_status","database_status","database_match","gap_type","notes"])

normalized_labels = {(x["number"],t["id"],str(term["number"]),norm(next(
    (s["label"] for s in master["subjects"] if s["id"] == subj["id"]), subj["id"])))
    for x in master["hierarchy"] for t in x["tracks"] for term in t["semesters"] for subj in term["subjects"]}
def subject_record(grade, branch, specialization, term, subject, official_page, note):
    return {"grade":grade,"branch":branch,"specialization":specialization,"semester":term,
            "subject":subject,"official_page":official_page,"reason":note}
missing_subjects = []
for r in resources.values():
    if r["resource_type"] == "reference_table":
        continue
    recorded = r["existing_book_id"] or all((r["grade"],r["branch"],t,norm(r["subject"])) in normalized_labels
                                            for t in term_values(r["semester"]))
    exact_special = not r["specialization"] or (r["grade"],r["branch"],norm(r["specialization"])) in db_special
    if not recorded or not exact_special:
        missing_subjects.extend(subject_record(r["grade"],r["branch"],r["specialization"],t,r["subject"],
            r["official_page"],"No exact subject or specialization-course association.")
                                for t in term_values(r["semester"]))
listed = {(r["grade"],r["branch"],t,norm(r["subject"])) for r in resources.values()
          for t in term_values(r["semester"])}
for t in live_subjects:
    if t["available_book_links"] or t["semester"] == "unknown":
        continue
    k = (t["grade"],t["branch"],t["semester"],norm(t["subject"]))
    if k not in listed and k not in normalized_labels:
        note = ("Specialization umbrella. See the two named agricultural specializations." if
                t["grade"] == 11 and t["branch"] == "agricultural" and t["subject"] == "علم الزراعة"
                else "Live portal subject tab. No exact database subject mapping or linked required book established.")
        if note.startswith("Specialization umbrella"):
            continue
        missing_subjects.append(subject_record(t["grade"],t["branch"],None,t["semester"],t["subject"],t["official_page"],note))
missing_subjects = list({tuple(r[k] for k in ("grade","branch","specialization","semester","subject")):r
                         for r in missing_subjects}.values())
write_csv(gaps/"MISSING-SUBJECTS.csv",missing_subjects,
          ["grade","branch","specialization","semester","subject","official_page","reason"])
missing_books = []
status_gaps = []
for r in resources.values():
    if r["current_applicability_verified"] and not r["file_verified"]:
        missing_books.append({"grade":r["grade"],"branch":r["branch"],"specialization":r["specialization"],
            "semester":r["semester"],"subject":r["subject"],"official_book_title":r["title"],
            "official_url":r["official_pdf_url"] or r["official_page"],
            "database_match":r["existing_book_id"],"reason":r["book_assignment_current_status"]})
    if r["file_verified"] and r["existing_book_id"] and not r["current_applicability_verified"]:
        status_gaps.append({"grade":r["grade"],"branch":r["branch"],"specialization":r["specialization"],
            "semester":r["semester"],"subject":r["subject"],"title":r["title"],"database_book_id":r["existing_book_id"],
            "official_source":r["official_page"],"current_status":r["book_assignment_current_status"],
            "reason":scope_audit.get(r["id"],{}).get("reason","")})
write_csv(gaps/"MISSING-BOOKS.csv",missing_books,
          ["grade","branch","specialization","semester","subject","official_book_title","official_url","database_match","reason"])
write_csv(gaps/"CURRENT-STATUS-GAPS.csv",status_gaps)

extras = rows(CERT/"DATABASE-EXTRAS.csv")
wrong = []
for r in extras:
    grade,bid = int(r["grade"]), r["branch"]
    if (grade,bid) == (11,"vocational"):
        r["map_classification"] = "wrong-scope"
        wrong.append({**r,"official_parent":"multiple named branches","reason":"Vocational is an umbrella. The specific parent for this record needs authoritative crosswalk."})
    elif grade == 10 and bid in {"scientific","agricultural"}:
        r["map_classification"] = "wrong-scope"
        wrong.append({**r,"official_parent":"academic or vocational (verify individual record)","reason":"Branch label is absent from official Grade 10 paths."})
    elif r["classification"] == "LEGACY_CURRICULUM":
        r["map_classification"] = "legacy"
    elif r["classification"] == "GAZA_SUPPLEMENT":
        r["map_classification"] = "unknown"
    elif r["classification"] == "DUPLICATE_SCOPE":
        r["map_classification"] = "duplicate"
    else:
        r["map_classification"] = "third-party-only" if r["official"] == "false" else "unknown"
write_csv(gaps/"DATABASE-EXTRAS.csv",extras)
write_csv(gaps/"WRONG-BRANCH-ASSIGNMENTS.csv",wrong)

map_courses = {}
associations = []
for r in resources.values():
    if (r["grade"],r["branch"]) in path_exclusions or r["resource_type"] == "reference_table":
        continue
    branch_key = identifier("path",r["grade"],r["branch"])
    course_code = r["course_code"]
    map_courses[course_code] = {"id":course_code,
        "label_ar":"مبحث التخصص المهني" if r["specialization_id"] else r["subject"]}
    associations.append({"id":r["id"],"branch_id":branch_key,"specialization_id":r["specialization_id"],
        "course_id":course_code,"official_subject":r["subject"],"semester_scope":r["semester"],
        "book_id":r["existing_book_id"],"official_source":r["official_page"],
        "assignment_status":r["book_assignment_current_status"]})
write_json(OUT/"DATABASE-RELATIONS.json", {
    "branches":[{"id":identifier("path",b["grade"],b["id"]),"grade":b["grade"],"branch_key":b["id"],
                 "label_ar":b["label_ar"],"current_status":b["status"],"official_source":b["official_source"]} for b in branches],
    "specializations":[{"id":s["specialization_id"],"branch_id":identifier("path",s["grade"],s["branch"]),
                        "grade":s["grade"],"label_ar":s["specialization_label_ar"],"current_status":s["current_status"],
                        "official_source":s["official_source"],"source_date":s["source_date"],
                        "inherits_branch_common":True} for s in special_inventory],
    "courses":list(map_courses.values()),"resource_assignments":associations})

def inspector_semesters(mapping):
    terms = []
    for term, subjects in mapping.items():
        data = []
        for subject, ids in subjects.items():
            sid = identifier("map-subject",subject)
            inspector_subjects[sid] = {"id":sid,"label":subject}
            data.append({"id":sid,"assignmentIds":ids,"bookIds":list(dict.fromkeys(resources[i]["existing_book_id"]
                         for i in ids if resources[i]["existing_book_id"]))})
        terms.append({"number":int(term) if term in {"1","2"} else "unknown",
            "label":{"1":"الفصل الأول","2":"الفصل الثاني","unknown":"غير محدد"}[term],"subjects":data})
    return terms
inspector_subjects = {}
inspector = []
for g in hierarchy:
    tracks = []
    for b in g["branches"]:
        specs = [{"id":s["specialization_id"],"label":s["specialization_label_ar"],"status":s["current_status"],
                  "officialSource":s["official_source"],"sourceDate":s["source_date"],"semesters":inspector_semesters(s["semesters"])}
                 for s in b["specializations"]]
        tracks.append({"id":b["id"],"label":b["label_ar"],"status":b["status"],"officialSource":b["official_source"],
                       "semesters":inspector_semesters(b["semesters"]),"specializations":specs})
    inspector.append({"id":f"grade-{g['grade']:02}","label":g["label"],"number":g["grade"],"tracks":tracks})
book_ids = {r["existing_book_id"] for r in resources.values() if r["existing_book_id"]}
write_json(OUT/"DEV-MAP.json",{"hierarchy":inspector,"subjects":list(inspector_subjects.values()),
           "books":{key:catalog[key] for key in sorted(book_ids)},
           "assignments":{rid:{"status":r["book_assignment_current_status"],"url":r["official_page"],
                               "title":r["title"],"fileVerified":r["file_verified"]} for rid,r in resources.items()}})

main = [b for b in branches if b["status"] == "CURRENT_CONFIRMED"]
main_match = sum((b["grade"],b["id"]) in existing_paths for b in main)
spec_existing = sum(s["database_status"] == "scoped book association" for s in special_inventory)
current_matched = sum(r["current_applicability_verified"] and r["file_verified"] for r in resources.values())
count = Counter(s["current_status"] for s in special_inventory+unplaced)
stats = {
    "grades_mapped":len(hierarchy),"current_branches":sum(b["grade"] >= 10 for b in main),
    "historical_or_provisional_branches":sum(b["status"]!="CURRENT_CONFIRMED" for b in branches),
    "grade_placed_specializations":len(special_inventory),"unplaced_specializations":len(unplaced),
    "specialization_statuses":dict(count),
    "missing_scoped_specializations":len(special_inventory)-spec_existing,
    "wrong_branch_rows":len(wrong),"missing_current_books":len(missing_books),"current_status_gaps":len(status_gaps),
    "missing_subject_rows":len(missing_subjects),"main_paths_matched":main_match,"main_paths":len(main),
    "extended_paths_matched":sum((b["grade"],b["id"]) in existing_paths for b in branches),"extended_paths":len(branches),
    "existing_specializations":spec_existing,
    "current_book_matches":current_matched,"current_book_requirements":current_matched+len(missing_books),
    "subjects":len({norm(r["subject"]) for r in resources.values()} | {norm(t["subject"]) for t in live_subjects}),
    "core_assignments":len(scope_audit),"database_extras":len(extras),
}
write_json(OUT/"statistics.json",stats)
print(json.dumps(stats,ensure_ascii=False,indent=2))

def markdown(name, text):
    (OUT/name).write_text(text.strip()+"\n", encoding="utf-8")

grade_text = ["# Per-grade curriculum map", "Semester lists preserve the official subject labels. Annual assignments appear in both terms but have a single resource ID. A blank specialty syllabus needs official confirmation."]
for g in hierarchy:
    grade_text += [f"## {g['label']}", ""]
    for b in g["branches"]:
        grade_text.append(f"### {b['label_ar']} · {b['status']}")
        source = b["official_source"]
        for term, subjects in sorted(b["semesters"].items()):
            label = {"1":"الفصل الأول","2":"الفصل الثاني","unknown":"الفصل غير محدد"}[term]
            grade_text.append(f"- {label} — " + " · ".join(subjects) + f". [Official listing]({source})")
        for s in b["specializations"]:
            semesters = " / ".join(sorted(s["semesters"])) or "no exact book semester established"
            grade_text.append(f"- {s['specialization_label_ar']} — {s['current_status']}, {semesters}. [Official evidence]({s['official_source']})")
        if not b["semesters"] and not b["specializations"]:
            grade_text.append(f"- The yearbook confirms prior enrollment. The current subject and textbook roster is unavailable. [Official evidence]({source})")
        grade_text.append("")
markdown("PER-GRADE-MAP.md","\n".join(grade_text))

special_text = ["# Specialization evidence", "",
    "School-level existence, grade placement and textbook assignment are independent. HISTORICAL means the older scope is attested and current use is unconfirmed.", "",
    "| Grade | Branch | Specialization | Status | Book assignment | Database | Evidence |",
    "| --- | --- | --- | --- | --- | --- | --- |"]
for s in special_inventory + unplaced:
    url, date = s["official_source"], s["source_date"] or "undated"
    recent = f" · [School]({s['school_evidence']}) ({s.get('school_evidence_date') or 'undated'})" if s.get("school_evidence") else ""
    ids = s.get("textbook_assignments", [])
    book_labels = " · ".join(f"[{resources[i]['semester']}]({resources[i]['official_pdf_url'] or resources[i]['official_page']})" for i in ids)
    special_text.append(f"| {s['grade'] or 'unplaced'} | {branch_labels.get((s['grade'],s['branch']),s['branch'] or 'unplaced')} | "
        f"{s['specialization_label_ar']} | {s['current_status']} | {s['book_assignment_current_status']} {book_labels} | "
        f"{s.get('database_status','exact placement unverified')} | [Official]({url}) ({date}){recent} |")
special_text += ["", "## Mobile Applications and Vehicle Body Repair and Paint", ""]
for name in ["تطبيقات الهواتف الذكية", "تجليس هياكل المركبات ودهانها"]:
    s = next(x for x in special_inventory if x["grade"] == 11 and x["specialization_label_ar"] == name)
    special_text.append(f"### {name}")
    special_text.append("")
    special_text.append("The Ministry identified the school offering in Qalqilya on 28 August 2024. The older Portal table expressly places the textbook scope in Grade 11 Industrial. No recent school or national record established a 2026/27 exact assignment for this Grade 11 specialty. [Qalqilya announcement](https://www.moe.edu.ps/c/30227) · [Vocational listings](https://elearn.edu.ps/11m/)")
    special_text.append("")
    for rid in s["textbook_assignments"]:
        r = resources[rid]
        label = "annual, both semesters" if r["semester"] == "both" else "Semester " + r["semester"]
        special_text.append(f"- {label}, scoped course `vocational-specialization-course`, database edition `{r['existing_book_id']}`. File verified. Current book assignment unconfirmed. [Textbook]({r['official_pdf_url']})")
    spec_shot = "mobile-applications" if "الهواتف" in name else "vehicle-body-paint"
    special_text += ["", f"[Playwright capture](evidence/{spec_shot}.png)", ""]
special_text += ["Automotive Electricity, Automotive Mechanics, Automechatronics, and Vehicle Body Repair and Paint have distinct specialization IDs and exact book associations. Kafr Rai's recent Grade 11 Automotive Electricity evidence does not extend to other specialties. Yatta's aluminum and metal forming offering remains separately unplaced. [Kafr Rai](https://www.moe.edu.ps/c/30826) · [Yatta](https://www.moe.edu.ps/c/30830)"]
special_text += ["", "## Scope decisions", "",
    "- **Hospitality** — The Grade 11 table lists food production and services and hotel management and reception in separate semester volumes. It lists hotel accounting and tourism as annual common branch subjects, without evidence that they are standalone specializations. Grade 12 enrollment is recorded in the 2025/26 yearbook, but the exact 2026/27 courses and books remain unresolved. [Vocational table](https://elearn.edu.ps/11m/) · [Ministry yearbook](https://www.moe.edu.ps/uploads/2026_book.pdf#page=26)",
    "- **Home Economics** — Grade 11 clothing design and beauty are specialist labels. Vocational drawing is an annual branch subject. The Grade 12 Gaza packages provide related regional evidence only. New fashion design evidence is recorded as related to the older clothing design label. [Vocational table](https://elearn.edu.ps/11m/) · [Sinjil](https://www.moe.edu.ps/c/30580) · [Jericho](https://www.moe.edu.ps/c/30817)",
    "- **Agricultural** — The Grade 11 textbook titles explicitly combine food processing with plant or animal production. The Grade 12 Portal lists plant production and animal production. The Gaza package also mentions food processing. This does not establish a standalone national food-processing path. [Grade 11 vocational table](https://elearn.edu.ps/11m/) · [Grade 12 agricultural](https://elearn.edu.ps/c12agr/) · [Gaza packages](https://www.moe.edu.ps/gaza/subjects)",
    "- **Entrepreneurship** — Administration and Economics, Accounting, and Small Projects are branch subjects. They remain outside the Industrial specialization hierarchy. Grade 11 Accounting Semester 2 has a verified exact assignment, while other release conflicts remain visible. [Grade 11 entrepreneurship](https://elearn.edu.ps/c11ri/)"]
markdown("SPECIALIZATION-EVIDENCE.md","\n".join(special_text))

main_metric = f"{main_match}/{len(main)} ({pct(main_match,len(main))})"
extended_metric = f"{stats['extended_paths_matched']}/{len(branches)} ({pct(stats['extended_paths_matched'],len(branches))})"
spec_metric = f"{spec_existing}/{len(special_inventory)} ({pct(spec_existing,len(special_inventory))})"
book_metric = f"{current_matched}/{stats['current_book_requirements']} ({pct(current_matched,stats['current_book_requirements'])})"
markdown("MAP-COMPLETENESS.md",f"""
# Curriculum map completeness

| Measure | Result |
| --- | --- |
| Grades | {len(hierarchy)} |
| Current branches/paths in Grades 10–12 | {stats['current_branches']} |
| Provisional branches with 2025/26 enrollment evidence | {stats['historical_or_provisional_branches']} grade-specific rows |
| Grade-placed specializations | {len(special_inventory)} |
| School specializations without exact grade/branch placement | {len(unplaced)} |
| Current school-level existence confirmed | {count['CURRENT_CONFIRMED']}, including one unplaced |
| Current-probable specializations | {count['CURRENT_PROBABLE']} |
| Historical-only evidence | {count['HISTORICAL']} |
| Current-unconfirmed specializations | {count['CURRENT_UNCONFIRMED']} |
| Unknown specialization statuses | {count['UNKNOWN']} |
| Distinct normalized subject labels observed | {stats['subjects']} |
| Core assignments mapped | {len(scope_audit)} |
| Missing scoped specialization associations in the existing database | {stats['missing_scoped_specializations']} |
| Exact subject-scope rows missing | {len(missing_subjects)} |
| Wrong or unsupported branch scope rows flagged | {len(wrong)} |
| Confirmed current book mappings missing | {len(missing_books)} |
| Existing verified files with unconfirmed current assignment | {len(status_gaps)} |
| Main portal structural paths already represented | {main_metric} |
| Extended structural paths, including provisional scopes | {extended_metric} |
| Pre-map specialization association completeness | {spec_metric} |
| Confirmed current book file completeness | {book_metric} |

Official inventory includes observed linked textbooks and published subject tabs. Regional supplementary records contribute evidence to existing or new specialties, with no inferred national assignment. The 2025/26 Ministry enrollment counts establish Hospitality and Home Economics at Grades 11 and 12 in northern directorates. The main Portal menu is a narrower set. Grade 11 vocational is an umbrella. The old Grade 12 technological scope and third-party commercial labels remain in audit data. [Official portal](https://elearn.edu.ps/) · [Vocational table](https://elearn.edu.ps/11m/) · [Yearbook, Table 8](https://www.moe.edu.ps/uploads/2026_book.pdf#page=26)

Specialization completeness measures exact scoped associations in the existing catalog before the map migration. The separate map tables can preserve every observed named scope, including provisional rows with no exact book. Database-only or inferred subjects do not establish authoritative requirements.
""")
markdown("FINAL-MAP-VERDICT.md",f"""
OFFICIAL CURRICULUM MAP STILL HAS GAPS

# Palestinian curriculum map · 2026/27

- **Structural coverage** — {main_metric} main paths. The extended evidence set is {extended_metric}. The database needs exact Grade 12 Hospitality and Home Economics scopes, pending the active roster. [Missing paths](gaps/MISSING-PATHS.csv)
- **Specialization coverage** — {spec_metric} grade-placed specialties have an exact existing database association. {stats['missing_scoped_specializations']} lack one. One additionally evidenced specialty, aluminum and metal forming, has no exact grade and parent placement. [Missing specializations](gaps/MISSING-SPECIALIZATIONS.csv)
- **Wrong or unsupported scopes** — {len(wrong)} records, including 11 Grade 11 vocational-umbrella entries and two Grade 10 entries with unsupported branch labels. Exact reassignment needs a crosswalk. [Wrong branch assignments](gaps/WRONG-BRANCH-ASSIGNMENTS.csv)
- **Subjects** — {len(missing_subjects)} exact scope rows are missing, including Grade 12 Agricultural specializations, Industrial graphic design, and Sharia creed. [Missing subject scopes](gaps/MISSING-SUBJECTS.csv)
- **Current books** — {book_metric}. Grade 11 Sharia Semester 2 Arabic reading and grammar remains the one broken and missing confirmed requirement. The official PDF returned HTTP 404. [Missing current books](gaps/MISSING-BOOKS.csv)
- **Current assignment unconfirmed** — {len(status_gaps)} existing validated files remain outside automatic selection for the audited scopes. A current national vocational roster and exact edition assignment list were not available. [Current-state gaps](gaps/CURRENT-STATUS-GAPS.csv)
- **Historical inventory** — {count['HISTORICAL']} specialization scopes have only historical proof. Legacy editions remain in the audit. {len(extras)} extra database scope rows are categorized and retained. [Database extras](gaps/DATABASE-EXTRAS.csv)

The confirmed tree retains the existing production allowlist. The official and audit trees retain provincial, provisional and historical evidence. A school can confirm it teaches a specialization without establishing a nationally assigned textbook. [Per-grade map](PER-GRADE-MAP.md) · [Specialization evidence](SPECIALIZATION-EVIDENCE.md) · [Ministry questions](MINISTRY-CLARIFICATION-PACK.md)
""")
