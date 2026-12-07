"""Reconstruct only traced, visually verified Unicode continuations in the pinned pilot."""
import csv
import difflib
import hashlib
import importlib
import json
import re
import shlex
import subprocess
import sys
import tempfile
import unicodedata
from collections import Counter, defaultdict
from dataclasses import dataclass
from pathlib import Path


sys.dont_write_bytecode = True
normalize = importlib.import_module("pilot-text-audit").normalize
ROOT = Path(__file__).resolve().parents[1]
REGULAR, BOLD = 6481, 6875
VERSION = "pdf-font-reconstruction-v1"
MAP_VERSION = "scheherazade-pilot-context-v1"
REPLACEMENT, MARKER = "\ufffd", "\ufffc"
SAMPLE_PAGES = (8, 9, 26, 52, 80, 81, 96)
# Keyed by PDF object, physical glyph ID and replacement channel. A candidate
# is a continuation only when the preceding encoded Arabic letter is intact.
RULES = {
    ("A", BOLD, 524): {1087: "623", 1088: "625"},
    ("G", BOLD, 1341): {1086: "622", 1087: "623", 1088: "625", 1316: "623"},
    ("A", REGULAR, 257): {912: "622", 913: "623", 914: "625", 1111: "623"},
    ("G", REGULAR, 1177): {912: "622", 913: "623", 914: "625", 1111: "623"},
    ("A", REGULAR, 455): {912: "622", 913: "623", 914: "625"},
    ("A", BOLD, 273): {1087: "623", 1088: "625"},
    ("A", REGULAR, 1192): {913: "623", 914: "625"},
}
LAM = {(BOLD, 1341): 1330, (REGULAR, 1177): 1167, (REGULAR, 1192): 1182}


@dataclass(frozen=True)
class Glyph:
    id: int
    page: int
    group: int
    font: int
    code: int
    gid: int
    bytes: int
    x: float
    y: float
    dx: float
    dy: float
    unicode: str


def matching_context(key, glyph, previous, following):
    if key not in RULES or previous is None:
        return False
    if (previous.page != glyph.page or previous.font != glyph.font or previous.group or
        RULES[key].get(previous.gid) != previous.unicode or abs(glyph.x - previous.x) > 3 or
        abs(glyph.y - previous.y) > 3 or glyph.code != glyph.gid):
        return False
    lam = LAM.get(key[1:])
    return lam is None or (following is not None and following.page == glyph.page and
        following.font == glyph.font and following.gid == lam and following.unicode == "644" and
        not following.group and abs(following.x - glyph.x) <= 6 and abs(following.y - glyph.y) <= 2)


def candidates(glyphs, groups):
    members = Counter(g.group for g in glyphs if g.group)
    observations = defaultdict(list)
    for i, glyph in enumerate(glyphs):
        actual = groups.get(glyph.group)
        if actual == "FEFFFFFD":
            channel = "A"
        elif glyph.unicode == "FFFD" and not glyph.group:
            channel = "G"
        else:
            continue
        key = (channel, glyph.font, glyph.gid)
        prev = glyphs[i-1] if i else None
        following = glyphs[i+1] if i + 1 < len(glyphs) else None
        shape = glyph.unicode == ("627" if channel == "A" else "FFFD")
        single = channel == "G" or members[glyph.group] == 1
        observations[key].append((glyph, prev, following, shape and single and matching_context(key, glyph, prev, following)))
    # A contradictory occurrence invalidates the entire key.
    selected = {key: rows for key, rows in observations.items() if key in RULES and all(row[3] for row in rows)}
    return observations, selected


def partition_trace(path):
    glyphs, groups = [], {}
    for line in path.read_text().splitlines():
        row = line.split("\t")
        if row[0] == "A":
            groups[int(row[1])] = row[3]
        else:
            glyphs.append(Glyph(*map(int, row[1:8]), *map(float, row[8:12]), row[12]))
    return glyphs, groups


def pdf_pages(path):
    text = path.read_text(encoding="utf-8")
    return text.removesuffix("\f").split("\f")


def page_reconstruction(marked, source):
    # Formatting and byte-order effects must be reversible before any removal.
    if marked.replace(MARKER, REPLACEMENT) != source["rawText"] or MARKER in source["rawText"]:
        raise ValueError(f"Marker round trip failed on PDF page {source['pdfPage']}")
    layout, _, _ = normalize(marked, source["printedPage"])
    normal = source["normalizedText"]
    if layout.replace(MARKER, REPLACEMENT) != normal:
        raise ValueError(f"Normalization round trip failed on PDF page {source['pdfPage']}")
    offsets = []
    for match in re.finditer(MARKER, layout):
        start = match.start()
        # A marker between two digits or within an ASCII chemistry token could
        # change its meaning and is kept for human review.
        if re.search(r"[0-9A-Za-z₀-₉⁰¹²³⁴⁵⁶⁷⁸⁹]$", layout[:start]) and re.match(
            r"[0-9A-Za-z₀-₉⁰¹²³⁴⁵⁶⁷⁸⁹]", layout[start+1:]
        ):
            continue
        offsets.append(start)
    removed = set(offsets)
    rebuilt = "".join(char for i, char in enumerate(normal) if i not in removed)
    if normal.count(REPLACEMENT) - rebuilt.count(REPLACEMENT) != len(offsets) or any(normal[i] != REPLACEMENT for i in offsets):
        raise ValueError("A reconstruction would alter non-placeholder content")
    return rebuilt, offsets


def read_cmap(data):
    mapping, conflicts = {}, set()

    def add(src, dst):
        code = int(src, 16)
        try:
            value = bytes.fromhex(dst).decode("utf-16-be")
        except (ValueError, UnicodeError):
            value = REPLACEMENT
        if code in mapping and mapping[code] != value:
            conflicts.add(code)
        mapping[code] = value

    for block in re.findall(r"beginbfchar(.*?)endbfchar", data, re.S):
        for a, b in re.findall(r"<([\da-fA-F]+)>\s*<([\da-fA-F]+)>", block):
            add(a, b)
    for block in re.findall(r"beginbfrange(.*?)endbfrange", data, re.S):
        for a, b, single, array in re.findall(r"<([\da-fA-F]+)>\s*<([\da-fA-F]+)>\s*(?:<([\da-fA-F]+)>|\[([^\]]*)\])", block):
            start, stop = int(a, 16), int(b, 16)
            values = re.findall(r"<([\da-fA-F]+)>", array) if array else [
                f"{int(single, 16) + i:0{len(single)}X}" for i in range(stop - start + 1)]
            for code, value in zip(range(start, stop + 1), values):
                add(f"{code:X}", value)
    return mapping, sorted(conflicts)


def inventory(doc, glyphs):
    import fitz

    resources = {}
    for page in doc:
        for xref, _, _, name, _, encoding, _ in page.get_fonts(full=True):
            info = resources.setdefault(xref, {"fontId": xref, "name": name, "encoding": encoding, "resourcePages": set()})
            info["resourcePages"].add(page.number + 1)
    usage = defaultdict(list)
    for glyph in glyphs:
        if glyph.font > 0:
            usage[glyph.font].append(glyph)
    for xref, info in sorted(resources.items()):
        _, extension, subtype, font_data = doc.extract_font(xref)
        ref, target = doc.xref_get_key(xref, "ToUnicode")
        present = ref == "xref"
        entries, conflicts = read_cmap(doc.xref_stream(int(target.split()[0])).decode("latin1")) if present else ({}, [])
        observed = usage[xref]
        codes = {g.code for g in observed}
        missing = codes - entries.keys()
        invalid = {code for code in codes & entries.keys() if not entries[code] or REPLACEMENT in entries[code]}
        encoding = doc.xref_get_key(xref, "Encoding")[1]
        info.update(subtype=subtype, embedded=bool(font_data), fontFileType=extension, encoding=encoding,
            glyphCount=fitz.Font(fontbuffer=font_data).glyph_count if font_data else None, cidFont=subtype == "Type0",
            identityH=encoding == "/Identity-H", usedPages=sorted({g.page for g in observed}),
            resourcePages=sorted(info["resourcePages"]), toUnicodePresent=present, toUnicodeMappings=len(entries),
            unmappedUsedCodes=sorted(missing), replacementMappedCodes=sorted(invalid), conflictingCodes=conflicts,
            unmappedUsedGlyphIds=sorted({g.gid for g in observed if g.gid >= 0 and g.code in missing | invalid}),
            toUnicodeStatus="TOUNICODE_MISSING" if not present else
                "TOUNICODE_PARTIAL" if missing or invalid or conflicts else "TOUNICODE_COMPLETE_FOR_USED_CODES")
        yield info


def write_csv(path, headers, rows):
    with path.open("w", newline="", encoding="utf-8") as handle:
        writer = csv.writer(handle)
        writer.writerow(headers)
        writer.writerows(rows)


def dump(path, value):
    path.write_text(json.dumps(value, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def jsonl(path, rows):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text("".join(json.dumps(row, ensure_ascii=False) + "\n" for row in rows), encoding="utf-8")


def sample_evidence(doc, output, key, rows):
    import fitz
    from PIL import Image, ImageDraw

    samples = [rows[0], rows[len(rows) // 2], rows[-1]]
    # Inspect each retained base letter and additional head/body contexts.
    signatures = {(row[1].unicode, row[2].unicode if row[2] else "", row[1].gid) for row in samples}
    for row in rows:
        signature = (row[1].unicode, row[2].unicode if row[2] else "", row[1].gid)
        if row[1].unicode not in {item[0] for item in signatures}:
            samples.append(row)
            signatures.add(signature)
    canvas = Image.new("RGB", (1100, len(samples) * 126), "white")
    drawer = ImageDraw.Draw(canvas)
    for i, (glyph, prev, following, _) in enumerate(samples):
        page = doc[glyph.page - 1]
        left = max(0, min(glyph.x, prev.x) - 94)
        crop = fitz.Rect(left, max(0, glyph.y - 26), min(page.rect.width, glyph.x + 94), glyph.y + 12)
        pix = page.get_pixmap(matrix=fitz.Matrix(3, 3), clip=crop, alpha=False)
        canvas.paste(Image.frombytes("RGB", [pix.width, pix.height], pix.samples), (0, i * 126 + 12))
        marker_x = round((glyph.x-left) * 3)
        drawer.line((marker_x, i*126+10, marker_x, i*126+17), fill="red", width=2)
        drawer.text((580, i*126+30), f"{key} | PDF page {glyph.page} | prior U+{prev.unicode}", fill="black")
    canvas.save(output / f"{key[1]}-{key[2]}-{key[0]}.png")
    return [row[0].page for row in samples]


def compare_engines(output, original, variants):
    rows = []
    for name, texts in variants.items():
        jsonl(output / "extractors" / name / "pages.jsonl",
            ({"pdfPage": i, "text": text} for i, text in enumerate(texts, 1)))
        for i, (baseline, text) in enumerate(zip(original, texts, strict=True), 1):
            edits = difflib.SequenceMatcher(None, baseline, text).get_opcodes()
            counts = Counter()
            for tag, a, b, c, d in edits:
                if tag != "equal":
                    counts["changed"] += max(b-a, d-c)
            rows.append((i, name, text.count(REPLACEMENT),
                sum(0x600 <= ord(char) <= 0x6FF and char.isalpha() for char in text),
                sum(unicodedata.category(ch) == "Co" for ch in text),
                sum(unicodedata.category(ch) in ("Cc", "Cf") for ch in text),
                len(text.split()), len(text.splitlines()), counts["changed"]))
    write_csv(output / "EXTRACTOR-COMPARISON.csv", ("pdf_page", "extractor", "replacement_characters", "arabic_letters",
        "private_use", "controls_including_whitespace", "words", "lines", "character_diff_from_raw_layout"), rows)


def main():
    import fitz
    from pypdf import PdfReader

    pilot = json.loads((ROOT / "textbook-grounding/pilot.json").read_text())
    store = ROOT / "curriculum-data"
    edition = store / "catalog/lesson-spans" / pilot["bookEditionId"]
    metadata = json.loads((edition / "source.json").read_text())
    pdf = store / metadata["physicalFile"]
    if hashlib.sha256(pdf.read_bytes()).hexdigest() != pilot["fileSha256"]:
        raise ValueError("Pilot checksum mismatch")
    protected = [name for name in ("pages.jsonl", "lessons.json", "lesson-index.json", "review.json",
        "reviewed/pages.jsonl", "reviewed/lesson-approvals.json", "reviewed/repair-proposals.json")]
    pinned = {name: hashlib.sha256((edition/name).read_bytes()).hexdigest() for name in protected}
    audited = [json.loads(line) for line in (edition/"reviewed/pages.jsonl").read_text().splitlines()]
    lessons = json.loads((edition/"lessons.json").read_text())
    lesson_pages = {n: l["id"] for l in lessons for n in range(l["startPdfPage"], l["endPdfPage"]+1)}
    output = edition / "font-recovery"
    output.mkdir(exist_ok=True)
    evidence = output / "evidence"
    evidence.mkdir(exist_ok=True)
    doc = fitz.open(pdf)
    with tempfile.TemporaryDirectory(prefix="pilot-font-") as temp:
        tmp = Path(temp)
        exe = tmp/"trace"
        flags = shlex.split(subprocess.check_output(["pkg-config", "--cflags", "--libs", "poppler"], text=True))
        subprocess.run(["c++", "-std=c++20", ROOT/"scripts/pdf-font-trace.cpp", *flags, "-o", exe], check=True)
        subprocess.run([exe, pdf, tmp/"base.txt", tmp/"trace.tsv"], check=True)
        baseline = pdf_pages(tmp/"base.txt")
        if baseline != [p["rawText"] for p in audited] or len(baseline) != pilot["pageCount"]:
            raise ValueError("Native Poppler layout must match the immutable raw extraction")
        glyphs, groups = partition_trace(tmp/"trace.tsv")
        observations, safe = candidates(glyphs, groups)
        selection = "".join(f"{key[0]} {g.group if key[0] == 'A' else g.id}\n"
            for key, rows in safe.items() for g, *_ in rows)
        (tmp/"selected").write_text(selection)
        subprocess.run([exe, pdf, tmp/"marked.txt", "/dev/null", tmp/"selected"], check=True)
        marked = pdf_pages(tmp/"marked.txt")
        # Validate the requested test pages first, then evaluate every other page.
        samples = {n: page_reconstruction(marked[n-1], audited[n-1]) for n in SAMPLE_PAGES}
        if len(samples) != len(SAMPLE_PAGES) or any(not offsets for _, offsets in samples.values()):
            raise ValueError("Sample pages did not demonstrate a traceable reconstruction")
        rebuilt = [samples[page["pdfPage"]] if page["pdfPage"] in samples else page_reconstruction(text, page)
            for text, page in zip(marked, audited, strict=True)]
        subprocess.run(["pdftotext", "-raw", pdf, tmp/"raw.txt"], check=True)
        reader = PdfReader(pdf)
        compare_engines(output, baseline, {"poppler-layout": baseline, "poppler-raw": pdf_pages(tmp/"raw.txt"),
            "pymupdf": [page.get_text() for page in doc], "pypdf": [page.extract_text() or "" for page in reader.pages]})

    dump(output/"FONT-INVENTORY.json", list(inventory(doc, glyphs)))
    rows, coordinate_rows = [], []
    for key, observed in observations.items():
        channel, font, gid = key
        applied = key in safe
        sample_pages = sample_evidence(doc, evidence, key, observed) if applied else []
        rows.append((font, gid, "U+FFFD", "EMPTY_CONTINUATION" if applied else "", len(observed),
            " ".join(map(str, sample_pages)), "PDF crops first/middle/last and alternate base" if applied else "unverified",
            sum(not row[3] for row in observed), "CONFIRMED" if applied else "AMBIGUOUS", applied, channel))
        for glyph, previous, following, matches in observed:
            coordinate_rows.append((glyph.page, glyph.x, glyph.y, glyph.dx, glyph.dy, font, gid, glyph.code, channel,
                glyph.unicode, previous.unicode if previous else "", following.unicode if following else "", applied and matches))
    # Multi-character ActualText overrides remain unresolved. Attribution to a
    # visible glyph is ambiguous when an override also carries text or tabs.
    ambiguous_groups = {group: raw for group, raw in groups.items()
        if raw.startswith("FEFF") and raw != "FEFFFFFD" and REPLACEMENT in bytes.fromhex(raw[4:]).decode("utf-16-be")}
    records = defaultdict(list)
    for glyph in glyphs:
        if glyph.group in ambiguous_groups:
            records[glyph.group].append(glyph)
    ambiguous_by_signature = defaultdict(list)
    for group, raw in ambiguous_groups.items():
        ambiguous_by_signature[raw].append(group)
    for raw, ids in ambiguous_by_signature.items():
        used_pages = sorted({g.page for group in ids for g in records[group]})
        rows.append(("", "", "U+FFFD", "", len(ids), " ".join(map(str, used_pages)),
            "multi-character override kept", 0, "AMBIGUOUS", False, raw))
    dump(output / "UNRESOLVED-ACTUALTEXT.json", [{"group": group, "actualTextHex": raw,
        "glyphs": [{"pdfPage": g.page, "fontId": g.font, "glyphId": g.gid, "x": g.x, "y": g.y}
            for g in records[group]]} for group, raw in ambiguous_groups.items()])
    write_csv(output/"FONT-GLYPH-MAP.csv", ("font_id","glyph_id","raw_unicode","candidate_unicode","occurrence_count",
        "sample_pages","visual_checks","conflicts","confidence","apply_safe","encoding_context"), rows)
    write_csv(output/"GLYPH-POSITIONS.csv", ("pdf_page","x","y","advance_x","advance_y","font_id","glyph_id","font_code",
        "channel","underlying_unicode_hex","prior_unicode_hex","next_unicode_hex","selected"), coordinate_rows)
    results, queue, diff = [], [], []
    for page, (text, offsets) in zip(audited, rebuilt, strict=True):
        n = page["pdfPage"]
        glyphs_left = text.count(REPLACEMENT)
        notation = "MATH_EXTRACTION_REVIEW_REQUIRED" in page["reviewFlags"]
        layout = "LAYOUT_REVIEW_REQUIRED" in page["reviewFlags"]
        private_use = sum(unicodedata.category(char) == "Co" for char in text)
        flags = (["NEEDS_GLYPH_REVIEW"] if glyphs_left or private_use else []) + (["NEEDS_NOTATION_REVIEW"] if notation else []) + (
            ["NEEDS_LAYOUT_REVIEW"] if layout else [])
        status = "BLOCKED" if page["reviewStatus"] == "BLOCKED" else flags[0] if flags else (
            "TEXT_RECONSTRUCTED_HIGH_CONFIDENCE" if offsets else "TEXT_CLEAN")
        before = page["normalizedText"].count(REPLACEMENT)
        record = {"pdfPage": n, "printedPage": page["printedPage"], "lessonId": lesson_pages.get(n),
            "replacementsBefore": before, "replacementsAfter": glyphs_left, "fontRepairsApplied": len(offsets),
            "notationIssues": int(notation), "status": status, "issues": flags,
            "diacriticAuditSignalPreserved": "ARABIC_DIACRITIC_ANOMALY" in page["remainingCharacterIssues"],
            "reviewStatus": page["reviewStatus"], "removedCodePointOffsets": offsets}
        results.append({**record, "normalizedTextHash": page["normalizedTextHash"], "reconstructedText": text,
            "reconstructedTextHash": hashlib.sha256(text.encode()).hexdigest(),
            "reconstructionVersion": VERSION, "fontMapVersion": MAP_VERSION})
        if n in lesson_pages and flags:
            queue.append(record)
        diff.append((n, before, glyphs_left, len(offsets), 0, len(offsets), status, "|".join(flags)))
    write_csv(output/"RECONSTRUCTION-DIFF.csv", ("pdf_page","normalizedReplacementCount","reconstructedReplacementCount",
        "recoveredCharacters","newCharacters","changedCharacters","status","issues"), diff)
    jsonl(edition/"reconstructed/pages.jsonl", results)
    dump(edition/"REVIEW-QUEUE-V2.json", {"version": VERSION, "fontMapVersion": MAP_VERSION,
        "pages": sorted(queue, key=lambda r: (not r["replacementsAfter"], not r["notationIssues"], r["pdfPage"])),
        "pagesWithoutUnresolvedIssueFlags": [r["pdfPage"] for r in results if r["lessonId"] and not r["issues"]],
        "humanApprovalRequiredForAllLessonPages": True})
    if any(hashlib.sha256((edition/name).read_bytes()).hexdigest() != checksum for name, checksum in pinned.items()):
        raise ValueError("A protected source layer changed during reconstruction")
    dump(output/"PROTECTED-HASHES.json", pinned)


if __name__ == "__main__":
    main()
