"""Offline page-8 extraction experiment. Does not import or invoke any provider."""
import argparse
import collections
import hashlib
import html
import json
from pathlib import Path
import re
import subprocess
import unicodedata as ud

import pymupdf
from extraction_experiment import is_vocalization, rebuild_line, strip_tashkeel

ROOT = Path(__file__).resolve().parents[1]
EDITION = 'ps-edition-af90ad4f440bab1d9789'
SHA = '4c343a5e21d34a558e94ca775904c9a49b309664f932042874492d13bc3ce567'
SOURCE = ROOT / 'curriculum-data/catalog/lesson-spans' / EDITION
REGIONS = {'introduction': (185, 270), 'quotation': (450, 625),
           'question1': (645, 665), 'question2': (670, 690),
           'activity': (160, 175), 'number': (90, 100)}


def digest(data):
    return hashlib.sha256(data).hexdigest()


def inventory(text):
    return collections.Counter(c for c in text if not c.isspace())


def protected_snapshot():
    # All source/candidate/review files, not merely the two protected text blocks.
    return {str(p.relative_to(SOURCE)): digest(p.read_bytes())
            for p in SOURCE.rglob('*') if p.is_file()}


def production_candidate():
    code = """
import {textbookRepository} from './server/curriculum/textbook.ts';
import {readReconstruction} from './server/curriculum/reconstruction-dev.ts';
const r=textbookRepository();const c=readReconstruction('ps-edition-af90ad4f440bab1d9789',r.audited[7]);
console.log(JSON.stringify({text:c.reconstructedText,hash:c.reconstructedTextHash,
 state:r.audited[7].reviewStatus,lesson:r.approvals['lesson-01-01'].status,
 activationReady:r.activationReady(),activeSourceCount:r.activeSources().length}));
"""
    result = subprocess.run(['node', '--experimental-strip-types', '--input-type=module', '-e', code],
                            cwd=ROOT, check=True, text=True, capture_output=True)
    candidate = json.loads(result.stdout)
    sidecar = json.loads((SOURCE / 'reconstructed/page8-number-layout.json').read_text())
    assert candidate['hash'] == sidecar['textHash'] == digest(candidate['text'].encode())
    assert candidate['text'] == sidecar['text']
    candidate['sourceIndices'] = sidecar['sourceIndices']
    return candidate


def extract(output):
    before = protected_snapshot()
    source = json.loads((SOURCE / 'source.json').read_text())
    pdf = ROOT / 'curriculum-data' / source['physicalFile']
    assert source['fileSha256'] == SHA == digest(pdf.read_bytes()), 'PINNED_PDF_CHECKSUM_MISMATCH'
    output.mkdir(parents=True, exist_ok=True)
    def binary(value):
        if not isinstance(value, bytes):
            raise TypeError(type(value).__name__)
        name = 'native-blob-' + digest(value) + '.bin'
        (output / name).write_bytes(value)
        return dict(bytes=len(value), sha256=digest(value), localFile=name)
    def save(name, data):
        (output / name).write_text(json.dumps(data, ensure_ascii=False, indent=2, default=binary) + '\n')
    a = production_candidate()
    document = pymupdf.open(pdf)
    page = document[7]
    modes = {name: page.get_text(name) for name in ('text', 'words', 'dict', 'rawdict')}
    trace = page.get_texttrace() if hasattr(page, 'get_texttrace') else None
    for name, data in modes.items():
        save('raw-' + name + '.json', data)
    save('raw-texttrace.json', trace)
    page.get_pixmap(matrix=pymupdf.Matrix(1.6, 1.6)).save(output / 'reference.png')
    lines, removed_folio = [], []
    for bi, block in enumerate(modes['rawdict']['blocks']):
        for li, line in enumerate(block.get('lines', [])):
            chars = []
            for si, span in enumerate(line['spans']):
                for ci, char in enumerate(span['chars']):
                    chars.append(dict(id=f'{bi}:{li}:{si}:{ci}', text=char['c'],
                                      origin=char['origin'], bbox=char['bbox'],
                                      font=span['font'], size=span['size']))
            if not any(not c['text'].isspace() for c in chars):
                continue
            text = ''.join(c['text'] for c in chars)
            baseline = sorted(c['origin'][1] for c in chars)[len(chars) // 2]
            record = dict(id=f'{bi}:{li}', baseline=baseline, bbox=line['bbox'], chars=chars)
            if baseline > page.rect.height * .90 and text.strip() == '4':
                removed_folio.append(record)
            else:
                lines.append(record)
    lines.sort(key=lambda line: (line['baseline'], -line['bbox'][2]))
    b_lines = [dict(**line, **rebuild_line(line['chars'])) for line in lines]
    c_lines = [dict(**line, **rebuild_line(line['chars'], semantic=True)) for line in lines]
    b = '\n'.join(line['text'] for line in b_lines)
    c = '\n'.join(line['text'] for line in c_lines)
    raw_chars = [char for line in lines for char in line['chars']]
    assert inventory(b) == inventory(''.join(char['text'] for char in raw_chars))
    assert inventory(c) == inventory(strip_tashkeel(b))
    for values, semantic in ((b_lines, False), (c_lines, True)):
        expected = [char['id'] for char in raw_chars if not char['text'].isspace()
                    and not (semantic and is_vocalization(char['text']))]
        ids = [identity for line in values for identity, char in zip(line['sourceIds'], line['text'])
               if not char.isspace()]
        assert collections.Counter(ids) == collections.Counter(expected)
    save('source-characters.json', dict(lines=lines, excludedPrintedFolio=removed_folio))
    save('candidate-A.json', a)
    save('candidate-B.json', dict(text=b, lines=b_lines))
    save('candidate-C.json', dict(text=c, lines=c_lines,
         removedVocalizationIds=[ch['id'] for ch in raw_chars if is_vocalization(ch['text'])]))
    for name, text in [('A', a['text']), ('B', b), ('C', c)]:
        (output / f'candidate-{name}.txt').write_text(text)
    metrics = dict(version=pymupdf.VersionBind, pdfSha256=SHA, physicalPage=8,
                   sourceCharacters=len(raw_chars), rawModes=list(modes), texttraceSupported=trace is not None,
                   rawTraceSpans=len(trace) if trace else 0, productionState=a['state'],
                   candidateAHash=a['hash'], removedPrintedFolio=len(removed_folio),
                   productionUnchanged=before == protected_snapshot(), regions={})
    # A region membership follows its source identities, not new guessed offsets.
    initial = json.loads((SOURCE / 'reconstructed/page8-graphemes.json').read_text())
    parents = {'introduction':'graphemes','quotation':'intro-layout','question1':'quotation-layout',
               'question2':'question1-layout','activity':'question2-layout','number':'activity-layout'}
    layer_names = {'introduction':'intro', 'quotation':'quotation','question1':'question1',
                   'question2':'question2','activity':'activity','number':'number'}
    for region, (low, high) in REGIONS.items():
        layer = json.loads((SOURCE / f'reconstructed/page8-{layer_names[region]}-layout.json').read_text())
        parent = initial if region == 'introduction' else json.loads(
            (SOURCE / f'reconstructed/page8-{parents[region]}.json').read_text())
        start, end = layer['scope']
        ids = set(parent['sourceIndices'][start:end]) - {None}
        indices = [i for i, src in enumerate(a['sourceIndices']) if src in ids]
        a_text = a['text'][min(indices):max(indices)+1]
        region_lines = [[line for line in values if low < line['baseline'] < high]
                        for values in (b_lines, c_lines)]
        metrics['regions'][region] = dict(pdfLines=len(region_lines[0]), A=a_text,
             B='\n'.join(line['text'] for line in region_lines[0]),
             C='\n'.join(line['text'] for line in region_lines[1]))
    for name, text in [('A', a['text']), ('B', b), ('C', c)]:
        base = strip_tashkeel(text)
        baseline = strip_tashkeel(a['text'])
        extra, missing = inventory(base)-inventory(baseline), inventory(baseline)-inventory(base)
        metrics[name] = dict(characters=len(text), combiningMarks=sum(ud.category(ch).startswith('M') for ch in text),
            replacementCharacters=text.count('\ufffd'),
            detachedCombiningMarks='N/A' if name == 'C' else len(re.findall(r'(?:^|\s)[\u064B-\u0652]',text)),
            baseCharactersLost=sum(n for ch,n in missing.items() if ud.category(ch).startswith('L')),
            numbersLost=sum(n for ch,n in missing.items() if ch.isdigit()),
            punctuationLost=sum(n for ch,n in missing.items() if ud.category(ch).startswith('P')),
            extraCodePoints=dict(extra), missingCodePoints=dict(missing),
            sourceCharactersLost=0, sourceCharactersDuplicated=0)
    # Separate layout scoring from unresolved encoding, without repairing B/C.
    # Only code points absent from A are omitted in this diagnostic comparison.
    # The original candidates and every one of those source characters stay saved.
    for name in ('A', 'B', 'C'):
        extra = set(metrics[name]['extraCodePoints'])
        false_boundaries = 0
        order_failures = 0
        line_failures = 0
        numeric_failures = 0
        for region in metrics['regions'].values():
            reference = strip_tashkeel(region['A'])
            candidate = ''.join(ch for ch in strip_tashkeel(region[name]) if ch not in extra)
            def boundaries(text):
                position, result = 0, set()
                for ch in text:
                    if ch.isspace():
                        result.add(position)
                    else:
                        position += 1
                return result
            sequence_matches = ''.join(reference.split()) == ''.join(candidate.split())
            false_boundaries += len(boundaries(candidate) - boundaries(reference)) if sequence_matches else 0
            order_failures += not sequence_matches
            line_failures += len(reference.splitlines()) != len(candidate.splitlines())
            tokens = re.findall(r'\([0-9٠-٩]+\)', reference)
            numeric_failures += sum(candidate.count(token) != reference.count(token) for token in set(tokens))
            region.setdefault('assessment', {})[name] = dict(
                lineCount=len(region[name].splitlines()), layoutSequence='MATCH' if sequence_matches else 'MISMATCH',
                fidelity='MATCH' if region[name] == (region['A'] if name != 'C' else reference) else 'PARTIAL',
                encodingArtifacts=sum(region[name].count(ch) for ch in extra))
        metrics[name].update(splitArabicWords=false_boundaries, falseInternalSpaces=false_boundaries,
             rtlOutOfOrderRegionGroups=order_failures, incorrectLineGroups=line_failures,
             misorderedNumericParenthesisTokens=numeric_failures,
             expectedBaseCharactersDuplicated=sum(n for ch,n in metrics[name]['extraCodePoints'].items()
                 if ch in strip_tashkeel(a['text']) and ud.category(ch).startswith('L')),
             unrecognizedEncodingCharacters=sum(metrics[name]['extraCodePoints'].values()))
    metrics['layoutScoringNote'] = ('Layout-only matching omits extra encoding code points absent from A; '
        'it does not remove them from B/C or count these candidates as textually validated.')
    assert metrics['productionUnchanged'], 'PRODUCTION_MUTATION'
    save('metrics.json', metrics)
    panels = ''.join(f'<section><h2>Candidate {name}</h2><pre dir="rtl">{html.escape(text)}</pre></section>'
                     for name,text in [('A',a['text']),('B',b),('C',c)])
    (output / 'comparison.html').write_text('<!doctype html><meta charset="utf-8"><title>Page 8 local extraction diagnostic</title>'
        '<style>body{font-family:Arial;background:#f5f7fa;margin:24px;color:#152030}main{display:grid;grid-template-columns:repeat(4,minmax(300px,1fr));gap:16px}'
        'section{background:white;padding:16px;border:1px solid #ddd}pre{font-family:Arial,sans-serif;white-space:pre-wrap;font-size:16px;line-height:1.9}img{width:100%}</style>'
        '<h1>Page 8 A/B/C experiment — B/C unreviewed; A retains its saved review</h1><main><section><h2>PDF reference</h2><img src="reference.png"></section>'+panels+
        '</main><h2>Machine metrics; visual assessment required</h2><pre>'+html.escape(json.dumps(
            {key:value for key,value in metrics.items() if key!='regions'},ensure_ascii=False,indent=2))+'</pre>')
    print(json.dumps({key:value for key,value in metrics.items() if key!='regions'},ensure_ascii=False,indent=2))
    return metrics


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--output', type=Path, default=ROOT/'.ai-cache/extraction-experiment/page8')
    args = parser.parse_args()
    target = args.output.resolve()
    assert target.is_relative_to(ROOT/'.ai-cache/extraction-experiment'), 'OUTPUT_MUST_BE_PRIVATE_DIAGNOSTIC'
    extract(target)
