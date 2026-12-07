"""Keep lossless Poppler output, conservative normalization, and reviewer decisions separate."""
import csv
import hashlib
import json
import re
import unicodedata as ud
from collections import Counter
from pathlib import Path
from xml.etree import ElementTree as ET

VERSION = "arabic-text-normalizer-v1"
ZERO_WIDTH = set("\u200b\u200c\u200d\u2060\ufeff")
# Poppler's layout output uses these balanced wrappers around directional runs.
POPPLER_BIDI = set("\u202a\u202b\u202c")
SUPER = "⁰¹²³⁴⁵⁶⁷⁸⁹⁻⁺"
SUB = "₀₁₂₃₄₅₆₇₈₉"
EXPONENT = re.compile(r"(?<![\w.])(?:(\d+(?:[.٫]\d+)?)\s*×\s*)?10([" + SUPER + r"]+)(?!\w)")
VISUAL = re.compile(r"\b(?:الشكل|الرسم|المخطط|الصورة الآتية|الجدول|الشكل المجاور)\b")
MATH = re.compile(r"[×÷≤≥=±∑√⁰¹²³⁴⁵⁶⁷⁸⁹₀₁₂₃₄₅₆₇₈₉]|\d\s*[/⁄]\s*\d")
CHEMISTRY = re.compile(r"\b(?:[A-Z][a-z]?[0-9₀-₉]*){2,}\b")


def presentation(char):
    code = ord(char)
    if 0xFB50 <= code <= 0xFDFF or 0xFE70 <= code <= 0xFEFC:
        parts = ud.decomposition(char).split()
        if parts and parts[0] in {"<isolated>", "<final>", "<initial>", "<medial>"}:
            decoded = "".join(chr(int(part, 16)) for part in parts[1:])
            if decoded and len(decoded) <= 2 and all(ud.name(c, "").startswith("ARABIC LETTER") for c in decoded):
                return decoded
    return char


def normalize(raw, folio=None):
    depth, balanced = 0, True
    for char in raw:
        if char in "\u202a\u202b":
            depth += 1
        elif char == "\u202c":
            depth -= 1
            balanced &= depth >= 0
    balanced &= depth == 0
    changes = Counter()
    output = []
    for char in raw.replace("\r\n", "\n").replace("\r", "\n"):
        if ud.category(char) == "Cc" and char not in "\t\n":
            changes["PDF_CONTROL_REMOVED"] += 1
            continue
        if balanced and char in POPPLER_BIDI:
            changes["BALANCED_POPPLER_WRAPPER_REMOVED"] += 1
            continue
        converted = presentation(char)
        if converted != char:
            changes[f"U+{ord(char):04X}_DECOMPOSED"] += 1
        output.append(converted)
    value = "".join(output)
    text = ud.normalize("NFC", value)
    if value != text:
        changes["NFC"] += 1
    lines = [line.rstrip(" \t") for line in text.strip("\n \t").split("\n")]
    footer = ""
    if folio is not None and lines and re.fullmatch(r"\s*\d+\s*", lines[-1]) and int(lines[-1]) == folio:
        footer = lines.pop().strip()
        changes["BBOX_VERIFIED_PRINTED_FOLIO_REMOVED"] += 1
    return "\n".join(lines).rstrip(" \t\n"), footer, dict(changes)


def inspect(text):
    for i, char in enumerate(text):
        category, code = ud.category(char), ord(char)
        if char in ZERO_WIDTH:
            issue = "ZERO_WIDTH_CHARACTER"
        elif category in {"Cf", "Cc"} and char not in "\t\n\r":
            issue = "CONTROL_CHARACTER"
        elif category == "Co":
            issue = "PRIVATE_USE_CHARACTER"
        elif char == "\ufffd":
            issue = "BROKEN_ARABIC_GLYPH"
        elif category in {"Cs", "Cn"}:
            issue = "INVALID_UNICODE_SEQUENCE"
        elif 0xFB50 <= code <= 0xFDFF or 0xFE70 <= code <= 0xFEFC:
            issue = "ARABIC_PRESENTATION_FORM"
        elif category.startswith("M") and (i == 0 or text[i-1].isspace()):
            issue = "ARABIC_DIACRITIC_ANOMALY"
        elif char not in "\t\n\r " and category.startswith("C"):
            issue = "NON_PRINTABLE_CHARACTER"
        else:
            continue
        yield i, char, issue
    for match in re.finditer(r"([^\W\d_])\1{3,}", text):
        yield match.start(), match[1], "DUPLICATED_CHARACTER"


def notation(text):
    latin = str.maketrans(SUPER, "0123456789-+")
    result = []
    for match in EXPONENT.finditer(text):
        try:
            coefficient = float((match[1] or "1").replace("٫", "."))
            exponent = int(match[2].translate(latin))
        except ValueError:
            continue
        result.append({"type": "scientific_notation", "coefficient": coefficient,
                       "exponent": exponent, "sourceText": match[0]})
    return result


def folio_evidence(box):
    """Read the lower margin at its printed folio position, independently per page."""
    height, width = float(box.attrib["height"]), float(box.attrib["width"])
    candidates = []
    for word in box.findall(".//{*}word"):
        value = (word.text or "").strip()
        x, y = float(word.attrib["xMin"]) / width, float(word.attrib["yMin"]) / height
        if value.isdecimal() and .93 <= y <= .985 and (.08 < x < .22 or .78 < x < .92):
            candidates.append((int(value), value, round(x, 4), round(y, 4)))
    return candidates


def layout(box, body):
    blocks = []
    line_order = False
    width = float(box.attrib["width"])
    for block in box.findall(".//{*}block"):
        x1, y1, x2, y2 = (float(block.attrib[k]) for k in ("xMin", "yMin", "xMax", "yMax"))
        if len(block.findall(".//{*}word")) > 3:
            blocks.append((x1, y1, x2, y2))
        ys = [float(line.attrib["yMin"]) for line in block.findall("{*}line")]
        line_order |= any(a > b + 3 for a, b in zip(ys, ys[1:]))
    columns = any(a[2] + width * .02 < b[0] and min(a[3], b[3]) - max(a[1], b[1]) > 12
                  for a in blocks for b in blocks)
    tables = len(re.findall(r"(?m)\S[ \t]{4,}\S[ \t]{4,}\S", body)) >= 3 or bool(re.search(r"\bالجدول\b", body))
    return columns, tables, line_order


def dump(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    pending = path.with_suffix(path.suffix + ".tmp")
    pending.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    pending.replace(path)


def audit(output, raw_pages, boxes_xml, old_pages, lessons, units, file_sha, page_evidence):
    box_pages = ET.fromstring(boxes_xml).findall(".//{*}page")
    if len(box_pages) != len(raw_pages) or len(old_pages) != len(raw_pages):
        raise ValueError("The audit inputs must cover the same PDF pages")
    reviewed_dir = output / "reviewed"
    target = reviewed_dir / "pages.jsonl"
    old = [json.loads(line) for line in target.read_text().splitlines()] if target.exists() else []
    if old and [p["rawText"] for p in old] != raw_pages:
        raise ValueError("The immutable extraction differs. Preserve the existing audit before re-extraction.")
    pages, occurrences, mapping = [], [], []
    aggregate = Counter()
    for i, (raw, box, previous) in enumerate(zip(raw_pages, box_pages, old_pages, strict=True), 1):
        candidates = folio_evidence(box)
        printed = candidates[0][0] if len(candidates) == 1 else None
        if printed != previous["printedPage"]:
            raise ValueError(f"Visual/bbox folio reconciliation required on PDF page {i}: {candidates}")
        mapping.append({"pdfPage": i, "printedPage": printed, "evidence": candidates,
                        "status": "BBOX_VERIFIED" if printed is not None else "UNNUMBERED_FRONT_MATTER"})
        body, footer, changes = normalize(raw, printed)
        raw_issues, remaining = list(inspect(raw)), list(inspect(body))
        for offset, char, issue in raw_issues:
            occurrences.append((i, printed, ud.name(char, "UNNAMED"), f"U+{ord(char):04X}", char,
                                raw[max(0, offset-16):offset], raw[offset+1:offset+17], issue))
            aggregate[issue] += 1
        columns, tables, disordered = layout(box, body)
        has_math = bool(MATH.search(body)) or 50 <= i <= 63
        evidence = page_evidence.get(str(i), {})
        has_science = bool(CHEMISTRY.search(body)) or 66 <= i <= 83 or bool(notation(body)) or evidence.get("hasScientificNotation", False)
        visual_refs = [{"type": "REQUIRES_VISUAL_CONTEXT", "offset": m.start(), "cue": m[0],
                        "line": body.count("\n", 0, m.start()) + 1}
                       for m in VISUAL.finditer(body)]
        flags = {issue for _, _, issue in remaining}
        unresolved = flags.copy()
        flags.update(issue for _, _, issue in raw_issues)
        if footer:
            flags.add("PAGE_NUMBER_CONTAMINATION")
        if columns:
            flags.add("COLUMN_ORDER")
        if disordered:
            flags.add("LINE_ORDER")
        if tables:
            flags.add("TABLE_EXTRACTION")
        if visual_refs:
            flags.add("FIGURE_DEPENDENCY")
        if has_math:
            flags.add("MATH_EXTRACTION")
        if has_science:
            flags.add("SCIENTIFIC_NOTATION")
        flags.update(evidence.get("issues", []))
        review_flags = (["LAYOUT_REVIEW_REQUIRED"] if columns or tables or disordered else []) + (
            ["TABLE_EXTRACTION_REVIEW_REQUIRED"] if tables else []) + (
            ["MATH_EXTRACTION_REVIEW_REQUIRED"] if has_math or has_science else [])
        status = "BLOCKED" if not body else "NEEDS_REVIEW" if unresolved or review_flags or visual_refs else (
            "AUTO_NORMALIZED" if body != raw else "CLEAN")
        char_metrics = {"rawCharCount": len(raw), "normalizedCharCount": len(body),
                        "controlCharCount": sum(issue == "CONTROL_CHARACTER" for _, _, issue in raw_issues),
                        "suspiciousGlyphCount": sum(issue in {"BROKEN_ARABIC_GLYPH", "PRIVATE_USE_CHARACTER"}
                                                    for _, _, issue in remaining),
                        "mathIssueCount": int(has_math) + int(has_science),
                        "layoutIssueCount": sum((columns, tables, disordered))}
        base_hash = hashlib.sha256(body.encode()).hexdigest()
        record = {"pdfPage": i, "printedPage": printed, "rawText": raw, "normalizedText": body,
                  "reviewedText": None, "normalizationVersion": VERSION, "normalizedTextHash": base_hash,
                  "extractionStatus": status, "reviewStatus": "AUTO_NORMALIZED" if status == "AUTO_NORMALIZED" else
                  "BLOCKED" if status == "BLOCKED" else "UNREVIEWED", "issues": sorted(flags),
                  "remainingCharacterIssues": sorted(unresolved), "reviewFlags": review_flags, "metrics": char_metrics,
                  "header": "", "body": body, "footer": footer, "transformations": changes,
                  "hasMath": has_math, "hasScientificNotation": has_science, "hasFigures": previous["hasFigures"],
                  "notation": notation(body), "visualReferences": visual_refs, "visualAuditNote": evidence.get("note")}
        prior = old[i-1] if old else {}
        if "correctionHistory" in prior:
            record["correctionHistory"] = prior["correctionHistory"]
        if prior.get("normalizationVersion") == VERSION and prior.get("normalizedTextHash") == base_hash:
            for key in ("reviewedText", "reviewStatus", "reviewer", "reviewedAt", "reviewVersion", "reviewedTextHash", "notationVerified", "visualContextResolved", "reviewedAgainst", "reviewNote", "visualDependency", "sourceLayer", "reconstructionVersion", "fontMapVersion",
                        "reconstructionHash", "layoutVerified", "reviewRevision", "proposalDecisions", "structuredTables", "proposalEdits", "reviewedTextHash",
                        "candidateHash", "sourcePdfHash", "approvalHash", "visualDependencyLevel", "notationReviewed", "layoutReviewed", "decision"):
                if key in prior:
                    record[key] = prior[key]
        pages.append(record)
    audited = output / "text-audit"
    character_report = {"normalizationVersion": VERSION, "fileSha256": file_sha,
                        "totalCharacters": sum(len(p["rawText"]) for p in pages), "rawOccurrences": dict(aggregate),
                        "normalizedOccurrences": dict(Counter(issue for p in pages for _, _, issue in inspect(p["normalizedText"]))),
                        "invalidUnicodeSequences": aggregate["INVALID_UNICODE_SEQUENCE"],
                        "nonPrintableCharacters": sum(count for issue, count in aggregate.items() if issue in
                            {"NON_PRINTABLE_CHARACTER", "CONTROL_CHARACTER", "ZERO_WIDTH_CHARACTER",
                             "PRIVATE_USE_CHARACTER", "INVALID_UNICODE_SEQUENCE"})}
    dump(audited / "character-report.json", character_report)
    with (audited / "character-occurrences.csv").open("w", newline="", encoding="utf-8") as handle:
        writer = csv.writer(handle)
        writer.writerow(("pdf_page", "printed_page", "unicode", "codepoint", "character", "context_before", "context_after", "issue"))
        writer.writerows(occurrences)

    def summary(rows):
        counts = Counter(p["extractionStatus"] for p in rows)
        return {"pages": len(rows), "counts": counts,
                "deterministicallyNormalizedPages": sum(p["rawText"] != p["normalizedText"] for p in rows),
                "reviewCounts": Counter(p["reviewStatus"] for p in rows),
                "metrics": {k: sum(p["metrics"][k] for p in rows) for k in pages[0]["metrics"]}}

    dump(audited / "page-quality.json", {"book": summary(pages),
         "lessons": {l["id"]: summary(pages[l["startPdfPage"]-1:l["endPdfPage"]]) for l in lessons},
         "units": {u["id"]: summary(pages[u["startPdfPage"]-1:u["endPdfPage"]]) for u in units},
         "pages": [{k: p[k] for k in ("pdfPage", "printedPage", "extractionStatus", "issues", "reviewFlags", "metrics", "visualAuditNote")} for p in pages]})
    dump(reviewed_dir / "page-map-reviewed.json", {"method": "Independent bbox folio positions, verified against Phase 4 QA map",
                                                 "fileSha256": file_sha, "pages": mapping})
    pending = target.with_suffix(".tmp")
    pending.write_text("".join(json.dumps(p, ensure_ascii=False) + "\n" for p in pages), encoding="utf-8")
    pending.replace(target)
    approvals = reviewed_dir / "lesson-approvals.json"
    if not approvals.exists():
        dump(approvals, {})
