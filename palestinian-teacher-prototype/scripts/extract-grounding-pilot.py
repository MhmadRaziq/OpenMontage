"""Extract one checksum-pinned textbook using Poppler, with no OCR."""
import importlib
import hashlib
import json
import re
import subprocess
import unicodedata
from pathlib import Path
from xml.etree import ElementTree

ROOT = Path(__file__).resolve().parents[1]
STORE = ROOT / "curriculum-data"
CONFIG = json.loads((ROOT / "textbook-grounding/pilot.json").read_text())
EDITION = CONFIG["bookEditionId"]
OUTPUT = STORE / "catalog/lesson-spans" / EDITION
REPORT_COPY = ROOT / "textbook-grounding" / EDITION


def read(path):
    return json.loads(path.read_text())


def write(name, data):
    path = OUTPUT / name
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n")


def text_layer(value):
    # Strip only Poppler's bidi controls and layout padding. Retain glyph failures and formulas.
    return "\n".join(line.rstrip() for line in re.sub(r"[\u200e\u200f\u202a-\u202e\u2066-\u2069]", "", value).splitlines()).strip()


def header(value):
    return "".join(c for c in unicodedata.normalize("NFKC", value)
                   if unicodedata.category(c) not in {"Mn", "Cf", "Cc"} and c not in "�ـ" and not c.isspace())


def run(*command):
    return subprocess.check_output(command, stderr=subprocess.PIPE).decode("utf8")


def extract():
    published = read(ROOT / "curriculum-final/TEACHER-LIBRARY-TREE.json")
    stored = next(a for a in read(STORE / "catalog/assignments.json") if a["assignmentId"] == CONFIG["assignmentId"])
    assignment = published["assignments"][CONFIG["assignmentId"]]
    book = published["books"][EDITION]
    if (assignment["bookEditionId"] != EDITION or stored["bookEditionId"] != EDITION or
        not book["file_verified"] or stored["workingCopyStatus"] != "OFFICIAL_CURRENT" or
        not stored["teacherSelectable"] or not stored["officialSourceVerified"] or
        stored["currentApplicability"] != "CURRENT_CONFIRMED" or stored["temporaryWorkingCopy"]):
        raise ValueError("The pilot no longer resolves to its verified official edition")
    pdf = (STORE / stored["physicalFile"]).resolve()
    if not pdf.is_relative_to(STORE.resolve()) or hashlib.sha256(pdf.read_bytes()).hexdigest() != CONFIG["fileSha256"]:
        raise ValueError("Pilot file checksum mismatch")
    raw = run("pdftotext", "-layout", str(pdf), "-").split("\f")
    if raw[-1] == "":
        raw.pop()
    boxes = ElementTree.fromstring(re.sub(r"[\x00-\x08\x0b\x0c\x0e-\x1f]", "", run("pdftotext", "-bbox", str(pdf), "-")))
    boxes = boxes.findall(".//{*}page")
    if len(raw) != len(boxes) or len(raw) != CONFIG["pageCount"]:
        raise ValueError("Unexpected PDF page count")
    figures = {int(fields[0]) for line in run("pdfimages", "-list", str(pdf)).splitlines()[2:]
               if (fields := line.split()) and fields[2] == "image" and min(int(fields[3]), int(fields[4])) >= 60}
    page_map = {}
    pages = []
    for number, (raw_page, box) in enumerate(zip(raw, boxes, strict=True), 1):
        text = text_layer(raw_page)
        height = float(box.get("height"))
        footers = {int(w.text.strip()) for w in box.findall(".//{*}word") if w.text and
                   w.text.strip().isdecimal() and float(w.get("yMin")) >= height * 0.93}
        printed = number - 4 if number > CONFIG["contentsPage"] and number - 4 in footers else None
        if printed is not None:
            page_map[printed] = number
        glyph_errors = text.count("�") + sum(unicodedata.category(c) == "Cc" and c not in "\n\t" for c in text)
        quality = ("IMAGE_ONLY" if number in figures else "EMPTY") if not text else "PARTIAL" if glyph_errors else "GOOD"
        pages.append({"page": number, "printedPage": printed, "text": text, "charCount": len(text),
                      "extractionQuality": quality, "glyphErrors": glyph_errors, "hasFigures": number in figures,
                      "needsOcr": quality == "IMAGE_ONLY"})
    if len(page_map) != len(pages) - CONFIG["contentsPage"]:
        raise ValueError(f"Unmapped printed folios: {[p['page'] for p in pages[5:] if not p['printedPage']]}")
    contents = pages[CONFIG["contentsPage"] - 1]["text"]
    # Titles are a literal transcription of the visually checked contents.
    # Extract row numbers independently, including Eastern Arabic digits.
    starts = [int(n) for n in re.findall(r"^\s*(\d+)\s+\S.*$", contents, re.M)]
    unit_starts = []
    unit_reviews = []
    end_matter = None
    for page in pages[5:]:
        lines = [line for line in page["text"].splitlines() if line.strip()]
        if not lines:
            continue
        first = header(lines[0])
        if first == "الوحدة":
            unit_starts.append(page["page"])
        elif first == "أسئلةالوحدة":
            unit_reviews.append(page["page"])
        elif first == "المشروع" and len(unit_reviews) == len(CONFIG["units"]):
            end_matter = page["page"]
            break
    if not end_matter or len(unit_starts) != len(unit_reviews) or len(unit_starts) != len(CONFIG["units"]):
        raise ValueError(f"Unit/end-matter mismatch: {unit_starts}, {unit_reviews}, {end_matter}")
    if len(starts) != sum(len(unit["lessons"]) for unit in CONFIG["units"]):
        raise ValueError(f"Unexpected TOC rows: {starts}")
    units, lessons, toc = [], [], []
    for index, unit in enumerate(CONFIG["units"]):
        unit_id = f"unit-{index+1:02}"
        unit_start = unit_starts[index]
        next_start = (unit_starts + [end_matter])[index+1]
        units.append({"id": unit_id, "titleAr": unit["title"], "startPdfPage": unit_start,
                      "endPdfPage": next_start - 1, "reviewStartPdfPage": unit_reviews[index], "status": "AUTO_EXTRACTED"})
        printed = [starts.pop(0) for _ in unit["lessons"]]
        toc.append({"title": unit["title"], "printedStartPage": pages[unit_start-1]["printedPage"],
                    "lessons": [{"title": title, "printedStartPage": n} for title, n in zip(unit["lessons"], printed)]})
        physical = [page_map[n] for n in printed]
        for position, title in enumerate(unit["lessons"]):
            start = physical[position]
            stop = (physical + [unit_reviews[index]])[position+1] - 1
            if not unit_start < start <= stop < next_start:
                raise ValueError("Invalid lesson boundary")
            marker = header("\n".join(pages[start-1]["text"].splitlines()[:9]))
            found = "الدرس" in marker or "رسال" in marker or "رسالصيغة" in marker
            lesson = {"id": f"lesson-{index+1:02}-{position+1:02}", "unitId": unit_id, "titleAr": title,
                      "startPdfPage": start, "endPdfPage": stop, "startPrintedPage": printed[position],
                      "endPrintedPage": pages[stop-1]["printedPage"],
                      "status": "AUTO_EXTRACTED" if found else "NEEDS_REVIEW", "confidence": "HIGH" if found else "MEDIUM",
                      "needsReview": not found}
            text_pages = pages[start-1:stop]
            # These topics contain layout-sensitive equations or formulas in this edition.
            if (index in (1, 2) or start <= 26 <= stop) and any(p["glyphErrors"] for p in text_pages):
                lesson["textReviewFlags"] = ["MATH_EXTRACTION_REVIEW_REQUIRED"]
            lessons.append(lesson)
            sections = []
            for page in text_pages:
                for line in page["text"].splitlines():
                    match = re.match(r"^\s*(نشاط|مثال|سؤال|تمرين|تعريف|ملخص)", line)
                    if match:
                        sections.append({"type": match[1], "page": page["page"], "text": line.strip()})
            write(f"lesson-text/{lesson['id']}.json", {
                "lessonId": lesson["id"], "assignmentId": CONFIG["assignmentId"], "bookEditionId": EDITION,
                "fileSha256": CONFIG["fileSha256"], "startPage": start, "endPage": stop,
                "pages": [p["page"] for p in text_pages], "text": "\n\n".join(p["text"] for p in text_pages),
                "sourceSpans": [{"pdfPage": p["page"], "startChar": 0, "endChar": p["charCount"]} for p in text_pages],
                "sections": sections})
    audit = importlib.import_module("pilot-text-audit").audit
    audit(OUTPUT, raw, re.sub(r"[\x00-\x08\x0b\x0c\x0e-\x1f]", "", run("pdftotext", "-bbox-layout", str(pdf), "-")),
          pages, lessons, units, CONFIG["fileSha256"], CONFIG.get("pageEvidence", {}))
    write("front-matter.json", {"coverPages":[1], "copyrightPages":[2], "introductionPages":[3,4],
                                "contentsPages":[CONFIG["contentsPage"]], "instructionalStartPage":unit_starts[0],
                                "unitReviewStartPages":unit_reviews, "endMatterStartPage":end_matter})
    write("page-map.json", {"printedToPdf": page_map, "pdfPageOffset": 4})
    write("toc.json", {"units": toc})
    write("units.json", units)
    write("lessons.json", lessons)
    write("source.json", {**{k: CONFIG[k] for k in ("assignmentId", "bookEditionId", "fileSha256", "pageCount")},
                          "officialUrl": assignment["officialPdfUrl"], "physicalFile":stored["physicalFile"],
                          "rights": book["rights"], "academicYear": published["academicYear"]})
    (OUTPUT / "pages.jsonl").write_text("".join(json.dumps(p, ensure_ascii=False) + "\n" for p in pages))
    review_path = OUTPUT / "review.json"
    if not review_path.exists():
        write("review.json", {})
    reviews = read(review_path)
    index = []
    for raw_lesson in lessons:
        lesson = {**raw_lesson}
        if correction := reviews.get(lesson["id"]):
            lesson.update(correction)
            lesson.update(needsReview=False,
                          startPrintedPage=pages[lesson["startPdfPage"] - 1]["printedPage"],
                          endPrintedPage=pages[lesson["endPdfPage"] - 1]["printedPage"])
        if lesson["status"] in {"AUTO_EXTRACTED", "HUMAN_REVIEWED"}:
            index.append(lesson)
    write("lesson-index.json", index)
    subprocess.run(["node", "--experimental-strip-types", "scripts/sync-pilot-approval-index.ts"], cwd=ROOT, check=True)
    if not REPORT_COPY.exists():
        REPORT_COPY.symlink_to(Path("../curriculum-data/catalog/lesson-spans") / EDITION, target_is_directory=True)


if __name__ == "__main__":
    extract()
