"""Offline layout experiment; bridge existing recovered characters to native geometry.

The diagnostic driver defaults to pages 9/8. The layout engine has no page rules.
"""
import argparse
import collections
import hashlib
import html
import json
import os
import re
from pathlib import Path
import runpy
import shlex
import statistics
import subprocess
import tempfile
import unicodedata as ud

from block_layout import reconstruct

ROOT=Path(__file__).resolve().parents[1]
POPPLER_BIDI=set('\u202a\u202b\u202c')


def sha(data):return hashlib.sha256(data).hexdigest()
def read(path):return json.loads(path.read_text())
def save(path,value):path.write_text(json.dumps(value,ensure_ascii=False,indent=2)+'\n')
def inventory(text):return collections.Counter(c for c in text if not c.isspace())
def snapshot(root):return {str(p.relative_to(root)):sha(p.read_bytes()) for p in root.rglob('*') if p.is_file()}


def marker_for(char,raw):
    kind=ud.bidirectional(char[0])
    if kind=='AL':return '\u06ff'
    if kind=='ON':return '\ufffc'
    return next(chr(i) for i in range(0x600,0xFFFF) if ud.bidirectional(chr(i))==kind
                and (ud.category(chr(i))[0] in 'LNPS' or kind=='NSM' and ud.category(chr(i)).startswith('M')) and chr(i) not in raw)


def is_normalized_footer_marker(raw, marker, restored, folio):
    """Identify a glyph in the physical printed folio using raw text only."""
    if folio is None or raw.count(marker) != 1:
        return False
    target=raw.replace(marker,restored)
    lines=target.splitlines()
    marker_line=next((line for line in raw.splitlines() if marker in line),None)
    if marker_line is None:
        return False
    position=raw.splitlines().index(marker_line)
    if position != max((i for i,line in enumerate(lines) if line.strip()),default=-1):
        return False
    cleaned=''.join(char for char in lines[position]
        if char not in POPPLER_BIDI and ud.category(char) != 'Cc').strip()
    return cleaned.isdecimal() and int(cleaned)==folio


def trace_physical_mark_sources(trace,pdf,temp,page_number,glyph_offset,group_offset,mark,page,normalize,font,recovered):
    """Return source indices by selecting each physical mark glyph directly.

    Other occurrences of the same Unicode mark are masked for this diagnostic
    trace. The selected glyph retains its original Unicode, so its location is
    not inferred from spelling, proximity, or a second mark-transfer pass.
    """
    mark_id=mark['id']; points=list(mark['text']); mapped_by_character={}
    native_row=next((row for row in temp['native'] if int(row[1])==mark_id),None)
    if native_row is None: raise ValueError(f'PHYSICAL_MARK_GLYPH_NOT_FOUND {mark_id}')
    if int(native_row[3])!=0:
        raise ValueError(f'PHYSICAL_MARK_ACTUALTEXT_SCOPE_UNSUPPORTED {mark_id}:{native_row[3]}')
    for point in dict.fromkeys(points):
        code=ord(point); marker=marker_for(point,page['rawText'])
        selected=temp['dir']/'selected-mark'; selected.write_text(f'I {mark_id}\n')
        env={**os.environ,'PDF_TRACE_TARGET_CODES':format(code,'X'),
             'PDF_TRACE_MASK_CODE':format(ord(marker),'X'),
             'PDF_TRACE_GROUP_OFFSET':str(group_offset)}
        subprocess.run([str(trace),str(pdf),str(temp['dir']/'mark-probe.txt'),
            str(temp['dir']/'mark-probe.tsv'),str(selected),'%d'%page_number,str(glyph_offset)],
            check=True,stderr=subprocess.DEVNULL,env=env)
        raw=(temp['dir']/'mark-probe.txt').read_text().removesuffix('\f')
        expected=points.count(point)
        if raw.count(point)!=expected or raw.replace(marker,point)!=page['rawText']:
            raise ValueError(f'PHYSICAL_MARK_TRACE_NOT_ISOLATED {mark_id}:U+{code:04X}')
        normalized,_,_=normalize(raw,page['printedPage'])
        offsets=[i for i,c in enumerate(normalized) if c==point]
        if len(offsets)!=expected:
            raise ValueError(f'PHYSICAL_MARK_NORMALIZATION_AMBIGUOUS {mark_id}:U+{code:04X}')
        source_ids=[]
        for offset in offsets:
            font_index=offset-sum(i<offset for i in font['removedCodePointOffsets'])
            if font_index<0 or font_index>=len(recovered['text']):
                raise ValueError(f'PHYSICAL_MARK_SOURCE_INDEX_OUT_OF_RANGE {mark_id}:{font_index}')
            source_index=recovered['sourceIndices'][font_index]
            if source_index is None or recovered['text'][font_index]!=point:
                raise ValueError(f'PHYSICAL_MARK_SOURCE_IDENTITY_MISMATCH {mark_id}:{font_index}')
            source_ids.append(source_index)
        mapped_by_character[point]=source_ids
    # Keep codepoint/source identity pairs in the physical glyph's own Unicode
    # order. Repeated same-codepoint marks remain grouped under one glyph ID.
    return [mapped_by_character[point].pop(0) for point in points]


def bridge(page_number,root,output,trace,pdf,rows,groups,metrics,ownership_records=None):
    font=json.loads((root/'reconstructed/pages.jsonl').read_text().splitlines()[page_number-1])
    common_file=root/f'reconstructed/page{page_number}-graphemes.json'
    frozen_input=not common_file.exists()
    if not frozen_input:
        recovered=read(common_file)
        input_hash=sha(common_file.read_bytes())
        if 'glyphs' not in recovered:
            shared=root/'reconstructed/grapheme-diagnostic.json'
            common=next(row for row in read(shared) if row['page']==page_number)
            recovered['glyphs']=common['glyphs']
            input_hash=sha(json.dumps([input_hash,sha(shared.read_bytes())]).encode())
    else:
        if ownership_records is None:raise ValueError('COMMON_OWNERSHIP_INPUT_REQUIRED')
        # Authorized exception: consume only immutable ownership identities. Never
        # use legacy layout text, line order, sourceIndices or layout coordinates.
        saved=read(ownership_records)['markAttachments']
        owners=[dict(markId=item['mark']['id'],baseId=item['baseId'],baseUnicode=item['baseUnicode']) for item in saved]
        common=next(row for row in read(root/'reconstructed/grapheme-diagnostic.json') if row['page']==page_number)
        glyphs=common['glyphs'];by_id={g['id']:g for g in glyphs}
        attachments=[dict(mark=by_id[item['markId']],baseId=item['baseId'],baseUnicode=item['baseUnicode']) for item in owners]
        text=font['reconstructedText']
        recovered=dict(text=text,textHash=font['reconstructedTextHash'],sourceIndices=[None if c.isspace() else i for i,c in enumerate(text)],
            glyphs=glyphs,markAttachments=attachments)
        input_hash=sha(json.dumps([common,owners,font],sort_keys=True).encode())

    page=json.loads((root/'reviewed/pages.jsonl').read_text().splitlines()[page_number-1])
    signature=sha(json.dumps([input_hash,
         sha(json.dumps(font,sort_keys=True).encode()),page['normalizedTextHash'],sha(pdf.read_bytes()),
         sha((ROOT/'scripts/pdf-font-trace.cpp').read_bytes()),'native-identity-bridge-v6-direct-source-map']).encode())
    cache=output/f'page{page_number}-source-geometry.json'
    native=[row for row in rows if int(row[2])==page_number]
    by_id={int(row[1]):row for row in native}
    if cache.exists() and read(cache).get('signature')==signature:
        cached=read(cache)
        for unit in cached['units']:
            native_row=by_id[unit['glyphIds'][0]]
            unit.update(fontGlyphId=int(native_row[6]),fontCharCode=int(native_row[5]))
        save(cache,cached)
        return cached
    glyphs=[]
    existing={g['id'] for g in recovered['glyphs']}
    for g in recovered['glyphs']:
        # Combining marks are represented through their recovered base cluster.
        # In frozen-owner mode their geometry is deliberately never used; only
        # the permitted immutable mark→base identity is retained below.
        if not g['text'].strip() or all(ud.category(c).startswith('M') for c in g['text']):continue
        record=dict(g)
        raw=by_id[g['id']];actual=groups.get(raw[3],'')
        if len(actual)==8 and actual.startswith('FEFF') and actual!='FEFFFFFD':
            record.update(text=chr(int(actual[4:],16)),actualGroup=int(raw[3]))
        if record['text']!='\ufffd':glyphs.append(record)
    for raw in native:
        actual=groups.get(raw[3],'')
        if int(raw[1]) not in existing and len(actual)==8 and actual.startswith('FEFF') and actual!='FEFFFFFD':
            glyphs.append(dict(id=int(raw[1]),font=int(raw[4]),x=float(raw[8]),y=float(raw[9]),
                 dx=float(raw[10]),text=chr(int(actual[4:],16)),actualGroup=int(raw[3])))
        elif raw[-1]=='FFFD' and len(actual)==8 and actual.startswith('FEFF') and actual!='FEFFFFFD':
            # read_glyphs retains the underlying missing-glyph code for explicit
            # ActualText. Carry its already-existing character identity once.
            if not any(g['id']==int(raw[1]) for g in glyphs):
                glyphs.append(dict(id=int(raw[1]),font=int(raw[4]),x=float(raw[8]),y=float(raw[9]),
                    dx=float(raw[10]),text=chr(int(actual[4:],16)),actualGroup=int(raw[3])))
    # Existing recovered characters may represent coalesced overlapping draw
    # occurrences. Probe a complete overlapping elongation component together;
    # accept only if restoring the marker reproduces raw/normalized text exactly.
    elongated=[row for row in native if row[-1]=='640']
    components=[]
    for row in sorted(elongated,key=lambda row:(row[4],float(row[9]),float(row[8]))):
        x,y,dx=float(row[8]),float(row[9]),float(row[10])
        group=next((c for c in components if c['font']==int(row[4]) and abs(c['y']-y)<.01 and x<c['right']-.01),None)
        if group is None:
            group=dict(font=int(row[4]),y=y,x=x,right=x+dx,rows=[]);components.append(group)
        group['rows'].append(row);group['right']=max(group['right'],x+dx)
    replacements=[]
    for group in components:
        ids=[int(row[1]) for row in group['rows']]
        representatives=[g for g in glyphs if g['id'] in ids and g['text']=='ـ']
        if not representatives:continue
        record=dict(representatives[0]);record.update(x=group['x'],dx=group['right']-group['x'],probeIds=ids)
        replacements.append(record)
    glyphs=[g for g in glyphs if g['text']!='ـ']+replacements
    inv={src:i for i,src in enumerate(recovered['sourceIndices']) if src is not None}
    normalize=runpy.run_path(str(ROOT/'scripts/pilot-text-audit.py'))['normalize']
    before=min(int(row[1]) for row in native)-1
    group_offset=min((int(row[3]) for row in native if int(row[3])>0),default=1)-1
    units=[];excluded=[]
    with tempfile.TemporaryDirectory() as temp:
        temp=Path(temp)
        for count,g in enumerate(glyphs):
            marker=marker_for(g['text'],page['rawText'])
            ids=g.get('probeIds',[g['id']])
            selected='T '+str(g['actualGroup'])+'\n' if 'actualGroup' in g else ''.join('I '+str(i)+'\n' for i in ids)
            (temp/'selected').write_text(selected)
            subprocess.run([str(trace),str(pdf),str(temp/'marked'),str(temp/'log'),str(temp/'selected'),
                str(page_number),str(before)],check=True,stderr=subprocess.DEVNULL,
                env={**os.environ,'PDF_TRACE_IDENTITY_CODE':format(ord(marker),'X'),'PDF_TRACE_GROUP_OFFSET':str(group_offset)})
            raw=(temp/'marked').read_text().removesuffix('\f')
            if raw.count(marker)<1 or (raw.count(marker)!=1 and g['text']!='ـ') or raw.replace(marker,g['text'])!=page['rawText']:
                save(output/'identity-failure.json',dict(page=page_number,glyph=g,selected=ids,marker=marker,raw=raw,expected=page['rawText']))
                raise ValueError(f'GLYPH_IDENTITY_ROUNDTRIP_FAILED {page_number}:{g["id"]}')
            normal,_,_=normalize(raw,page['printedPage'])
            if normal.replace(marker,g['text'])!=page['normalizedText']:
                if is_normalized_footer_marker(raw,marker,g['text'],page['printedPage']):
                    excluded.append(dict(glyph=g,reason='printed-folio-removed-by-normalization'));continue
                # Explicitly retain evidence for a glyph previously excluded by
                # normalization (e.g. printed folio); do not create source text.
                if ''.join(normal.replace(marker,'').split())==''.join(page['normalizedText'].split()):
                    excluded.append(dict(glyph=g,reason='already-excluded-by-normalization'));continue
                raise ValueError(f'NORMALIZATION_ROUNDTRIP_FAILED {page_number}:{g["id"]}')
            starts=[];cluster_text=[];cluster_ids=[]
            offsets=[i for i,c in enumerate(normal) if c==marker]
            if not offsets:
                excluded.append(dict(glyph=g,reason='removed-by-normalization'));continue
            for offset in offsets:
                font_index=offset-sum(i<offset for i in font['removedCodePointOffsets'])
                if font_index not in inv:raise ValueError('MISSING_RECOVERED_SOURCE_ID')
                start=inv[font_index];end=start+1
                while end<len(recovered['text']) and ud.category(recovered['text'][end]).startswith('M'):end+=1
                starts.append(start);cluster_text.append(recovered['text'][start:end]);cluster_ids.extend(recovered['sourceIndices'][start:end])
            size,ascent,descent=metrics[g['id']]
            x,y,dx=g['x'],g['y'],g['dx']
            attached=[m['mark'] for m in recovered['markAttachments'] if m['baseId']==g['id']]
            units.append(dict(text=''.join(cluster_text),sourceIndices=cluster_ids,
                glyphIds=[*ids,*[m['id'] for m in attached]],fontGlyphId=int(by_id[g['id']][6]),fontCharCode=int(by_id[g['id']][5]),font=g['font'],size=abs(size),x=x,y=y,
                bbox=[min(x,x+dx),y-max(ascent,.5)*abs(size),max(x,x+dx),y-min(descent,-.1)*abs(size)],
                bboxKind='font-metric-advance-box',marks=attached,page=page_number,
                originalCandidatePosition=min(starts),actualTextGroup=g.get('actualGroup')))
            if count and count%250==0:print(f'page {page_number}: mapped {count} glyph identities',flush=True)
    if frozen_input:
        by_id={u['glyphIds'][0]:u for u in units}
        # Discard every inherited combining-mark assignment before rebuilding
        # it from direct physical-glyph traces. This removes the prior
        # codepoint/proximity transfer path entirely.
        mark_records={}
        for attachment in recovered['markAttachments']:
            mark=attachment['mark'];mark_id=mark['id'];base_id=attachment['baseId']
            previous=mark_records.get(mark_id)
            if previous and previous['baseId']!=base_id:
                raise ValueError(f'PHYSICAL_MARK_MULTIPLE_OWNERS {mark_id}:{previous["baseId"]},{base_id}')
            if any(not ud.category(c).startswith('M') for c in mark['text']):
                raise ValueError(f'PHYSICAL_GLYPH_RECORD_IS_NOT_COMBINING_MARK {mark_id}')
            if base_id not in by_id or by_id[base_id]['text'][0]!=attachment['baseUnicode']:
                raise ValueError(f'PHYSICAL_MARK_OWNER_MISMATCH {mark_id}:{base_id}')
            mark_records.setdefault(mark_id,attachment)
        mark_ids=set(mark_records)
        for unit in units:
            pairs=list(zip(unit['sourceIndices'],unit['text']))
            if len(pairs)!=len(unit['sourceIndices']): raise ValueError('BRIDGE_SOURCE_TEXT_INDEX_LENGTH_MISMATCH')
            keep=[(source_id,char) for source_id,char in pairs if not ud.category(char).startswith('M')]
            unit['sourceIndices']=[source_id for source_id,_ in keep]
            unit['text']=''.join(char for _,char in keep)
            unit['baseSourceIndices']=list(unit['sourceIndices'])
            unit['glyphIds']=[glyph_id for glyph_id in unit['glyphIds'] if glyph_id not in mark_ids]
            unit['marks']=[]
        direct_mark_indices={};emitted_physical_marks=set();physical_mark_sources=[]
        with tempfile.TemporaryDirectory() as mark_temp:
            native_context=dict(dir=Path(mark_temp),native=native)
            for mark_id,attachment in mark_records.items():
                if mark_id in emitted_physical_marks: continue
                mark=attachment['mark'];base=by_id[attachment['baseId']]
                mapped=trace_physical_mark_sources(trace,pdf,native_context,page_number,before,group_offset,
                    mark,page,normalize,font,recovered)
                direct_mark_indices[mark_id]=mapped
                emitted_physical_marks.add(mark_id)
                physical_mark_sources.append(dict(physicalGlyphId=mark_id,ownerBaseGlyphId=attachment['baseId'],
                    ownerBaseUnicode=attachment['baseUnicode'],markUnicode=mark['text'],sourceIndices=mapped,
                    emissionCount=1,provenance='DIRECT_SOURCE'))
                base['sourceIndices'].extend(mapped)
                base['glyphIds'].append(mark_id)
                base['marks'].append(dict(mark=mark,sourceIndices=mapped,provenance='DIRECT_SOURCE'))
        all_combining_ids={source_id for index,source_id in enumerate(recovered['sourceIndices'])
            if source_id is not None and ud.category(recovered['text'][index]).startswith('M')}
        seen_mark_ids=[]
        for mark_id,mapped in direct_mark_indices.items():
            seen_mark_ids.extend(mapped)
        if collections.Counter(seen_mark_ids)!=collections.Counter(all_combining_ids):
            raise ValueError('PHYSICAL_MARK_SOURCE_COVERAGE_FAILED missing=%s extra=%s' % (
                sorted(all_combining_ids-set(seen_mark_ids)),sorted(set(seen_mark_ids)-all_combining_ids)))
        for unit in units:
            if len(unit['baseSourceIndices'])!=1:
                raise ValueError(f'PHYSICAL_MARK_BASE_CLUSTER_NOT_SINGLE {unit["glyphIds"]}')
            base_source=unit['baseSourceIndices'][0]
            base_char=recovered['text'][inv[base_source]]
            marks=unit['marks']
            mark_text=''.join(''.join(item['mark']['text']) for item in marks)
            mark_source=[source_id for item in marks for source_id in item['sourceIndices']]
            if any(recovered['text'][inv[source_id]]!=char for item in marks
                   for char,source_id in zip(item['mark']['text'],item['sourceIndices'])):
                raise ValueError(f'PHYSICAL_MARK_SOURCE_CODEPOINT_ORDER_MISMATCH {unit["glyphIds"]}')
            unit['sourceIndices']=[base_source,*mark_source]
            unit['text']=base_char+mark_text
        physical_emissions=[glyph_id for unit in units for glyph_id in unit['glyphIds'] if glyph_id in mark_ids]
        if len(physical_emissions)!=len(set(physical_emissions)) or set(physical_emissions)!=mark_ids:
            raise ValueError('PHYSICAL_MARK_EMISSION_NOT_UNIQUE')
    expected=[i for i in recovered['sourceIndices'] if i is not None]
    actual=[i for unit in units for i in unit['sourceIndices']]
    if collections.Counter(expected)!=collections.Counter(actual):
        save(output/'identity-failure.json',dict(page=page_number,error='BRIDGE_NOT_BIJECTIVE',
            missing=list((collections.Counter(expected)-collections.Counter(actual)).elements()),
            extra=list((collections.Counter(actual)-collections.Counter(expected)).elements()),
            excluded=excluded))
        raise ValueError('BRIDGE_NOT_BIJECTIVE')
    spaces=[dict(x=g['x'],y=g['y'],font=g['font'],glyphId=g['id'])
            for g in recovered['glyphs'] if g['text'].isspace()]
    result=dict(signature=signature,sourceHash=recovered['textHash'],sourceText=recovered['text'],
         sourceIndices=recovered['sourceIndices'],units=units,spaces=spaces,excluded=excluded,
         physicalMarkSources=physical_mark_sources if frozen_input else [],
         bboxNote='Font-wide ascent/descent with native glyph advance; not per-glyph ink outlines.',
         inputKind='font-source-plus-frozen-owner-identities' if frozen_input else 'standalone-recovered-graphemes')
    save(cache,result)
    return result


def visualize(output,page_number,result,page):
    import pymupdf
    name=f'page{page_number}'
    page.get_pixmap(matrix=pymupdf.Matrix(1.5,1.5)).save(output/(name+'-reference.png'))
    width,height=page.rect.width,page.rect.height
    svg=[f'<svg viewBox="0 0 {width} {height}" xmlns="http://www.w3.org/2000/svg">',
      '<defs><marker id="a" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto"><path d="M0 0 L6 3 L0 6" fill="#2563eb"/></marker></defs>',
      f'<image href="{name}-reference.png" width="{width}" height="{height}"/>']
    points=[]
    for bi,block in enumerate(result['blocks']):
        x0,y0,x1,y1=block['bbox'];points.append(((x0+x1)/2,y0))
        svg.append(f'<rect x="{x0}" y="{y0}" width="{x1-x0}" height="{y1-y0}" fill="#2563eb" fill-opacity=".025" stroke="#2563eb" stroke-width="1"/>')
        svg.append(f'<text x="{x0}" y="{y0-2}" font-size="8" fill="#1d4ed8">B{bi+1}</text>')
        for line in block['lines']:
            x0,y0,x1,y1=line['bbox']
            svg.append(f'<rect x="{x0}" y="{y0}" width="{x1-x0}" height="{y1-y0}" fill="none" stroke="#059669" stroke-width=".6" stroke-dasharray="2 1"/>')
            svg.append(f'<text x="{x1+2}" y="{line["baseline"]}" font-size="6" fill="#047857">{line["id"]}</text>')
            for run in line['runs']:
                x0,y0,x1,y1=run['bbox']
                svg.append(f'<rect x="{x0}" y="{y0}" width="{x1-x0}" height="{y1-y0}" fill="none" stroke="#d97706" stroke-width=".3"/>')
    for a,b in zip(points,points[1:]):
        svg.append(f'<path d="M{a[0]},{a[1]} L{b[0]},{b[1]}" stroke="#2563eb" opacity=".35" fill="none" marker-end="url(#a)"/>')
    svg.append('</svg>');(output/(name+'-overlay.svg')).write_text(''.join(svg))


def assess(source,result,production):
    old=source['sourceText']
    inv={src:i for i,src in enumerate(source['sourceIndices']) if src is not None}
    source_units=source['units']
    arabic_bases={u['sourceIndices'][0] for u in source_units
        if any(ud.bidirectional(c) in ('AL','R') and ud.category(c).startswith('L') for c in u['text'])}
    split=0;false_spaces=0;reordered=set();broken_rows=set();tokens_changed=0
    def tokens(run):
        if run.get('kind') in ('ordinal','ltr-token','numeric-parenthesized'):
            if any(c.isdigit() for c in run['text']):yield run
        else:
            for member in run.get('members',[]):yield from tokens(member)
    for line in result['lines']:
        indices=[i for i in line['sourceIndices'] if i is not None]
        if not indices:continue
        expected=[i for i in indices if i in arabic_bases]
        prior=sorted(expected,key=lambda src:inv[src])
        if expected!=prior:reordered.add(line['visualRow'])
        start,end=min(inv[i] for i in indices),max(inv[i] for i in indices)+1
        if '\n' in old[start:end]:broken_rows.add(line['visualRow'])
        for match in re.finditer(r'[\u0621-\u065F\u0670]+',line['text']):
            srcs=line['sourceIndices'][match.start():match.end()]
            old_positions=[inv[src] for src in srcs if src is not None]
            if old_positions and any(c.isspace() for c in old[min(old_positions):max(old_positions)+1]):split+=1
            false_spaces+=sum(b>a+1 and old[a+1:b].isspace() for a,b in zip(old_positions,old_positions[1:]))
        for run in line['runs']:
            for token in tokens(run):
                ordered=sorted(token['sourceIndices'],key=lambda src:inv[src])
                if ordered!=token['sourceIndices']:tokens_changed+=1
    nonspace=lambda text:''.join(text.split())
    prod_ids=[i for i in production['sourceIndices'] if i is not None]
    final_ids=[i for i in result['sourceIndices'] if i is not None]
    return dict(detectedBlocks=len(result['blocks']),visualLines=result['visualLineCount'],
        lineFragments=result['lineFragmentCount'],splitWordsBefore=split,falseInternalSpacesBefore=false_spaces,
        rtlReorderedVisualGroupsBefore=len(reordered),falseLineGroupsBefore=len(broken_rows),
        numericBidiGroupsChanged=tokens_changed,detachedMarksAfter=0,
        marksBefore=sum(ud.category(c).startswith('M') for c in old),marksAfter=result['combiningMarks'],
        inventoryPreserved=inventory(old)==inventory(result['text']),sourceIdsPreserved=True,
        productionExactMatches=production['text']==result['text'],
        productionNonWhitespaceSequenceMatches=nonspace(production['text'])==nonspace(result['text']),
        productionWhitespaceNormalizedMatches=' '.join(production['text'].split())==' '.join(result['text'].split()),
        productionSourceIdSequenceMatches=prod_ids==final_ids)


def production_pages(edition,pages):
    code="""
import {textbookRepository} from './server/curriculum/textbook.ts';
import {readReconstruction} from './server/curriculum/reconstruction-dev.ts';
const r=textbookRepository(),e=process.argv[1],pages=JSON.parse(process.argv[2]);
console.log(JSON.stringify(Object.fromEntries(pages.map(p=>[p,readReconstruction(e,r.audited[p-1])]))));
"""
    result=subprocess.run(['node','--experimental-strip-types','--input-type=module','-e',code,edition,json.dumps(pages)],
       cwd=ROOT,check=True,capture_output=True,text=True)
    values=json.loads(result.stdout)
    # Source-index maps are comparison evidence, never layout inputs.
    for p in pages:
        maps=ROOT/'curriculum-data/catalog/lesson-spans'/edition/'reconstructed'
        layers=[read(file) for file in maps.glob('*.json')]
        layer=next(item for item in layers if isinstance(item,dict) and item.get('textHash')==values[str(p)]['reconstructedTextHash'] and item.get('sourceIndices'))
        assert layer['textHash']==values[str(p)]['reconstructedTextHash']
        values[str(p)]={'text':values[str(p)]['reconstructedText'],'sourceIndices':layer['sourceIndices']}
    return values


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--edition',default='ps-edition-af90ad4f440bab1d9789')
    parser.add_argument('--pages',nargs='+',type=int,default=[9,8])
    parser.add_argument('--ownership-records',type=Path,help='Explicitly authorized frozen ownership source; only mark/base IDs are imported')
    args=parser.parse_args()
    root=ROOT/'curriculum-data/catalog/lesson-spans'/args.edition
    before=snapshot(root);source=read(root/'source.json');pdf=ROOT/'curriculum-data'/source['physicalFile']
    assert sha(pdf.read_bytes())==source['fileSha256'],'PINNED_PDF_CHECKSUM_MISMATCH'
    output=ROOT/'.ai-cache/block-layout';output.mkdir(parents=True,exist_ok=True)
    import pymupdf
    document=pymupdf.open(pdf)
    production=production_pages(args.edition,args.pages)
    summaries={}
    with tempfile.TemporaryDirectory() as temp:
        temp=Path(temp);trace=temp/'trace'
        flags=shlex.split(subprocess.check_output(['pkg-config','--cflags','--libs','poppler'],text=True))
        subprocess.run(['c++','-std=c++20',str(ROOT/'scripts/pdf-font-trace.cpp'),*flags,'-o',str(trace)],check=True)
        subprocess.run([str(trace),str(pdf),str(temp/'raw'),str(temp/'trace-data')],check=True,
          stderr=subprocess.DEVNULL,env={**os.environ,'PDF_TRACE_LAYOUT_METRICS':'1'})
        data=[line.split('\t') for line in (temp/'trace-data').read_text().splitlines()]
        rows=[row for row in data if row[0]=='G'];groups={row[1]:row[3] for row in data if row[0]=='A'}
        metrics={int(row[1]):tuple(map(float,row[2:])) for row in data if row[0]=='M'}
        for p in args.pages:
            geometry=bridge(p,root,output,trace,pdf,rows,groups,metrics,args.ownership_records)
            page=document[p-1]
            images=[info['bbox'] for info in page.get_image_info()]
            result=reconstruct(geometry['units'],geometry['spaces'],images)
            assert inventory(result['text'])==inventory(geometry['sourceText']),'CHARACTER_INVENTORY_CHANGED'
            assert not any(ud.category(c).startswith('M') and (i==0 or result['text'][i-1].isspace()) for i,c in enumerate(result['text']))
            result.update(page=p,printedPage=json.loads((root/'reviewed/pages.jsonl').read_text().splitlines()[p-1])['printedPage'],
               sourcePdfHash=source['fileSha256'],sourceHash=geometry['sourceHash'],
               version='general-block-layout-experiment-v1',textHash=sha(result['text'].encode()),
               combiningMarks=sum(ud.category(c).startswith('M') for c in result['text']),
               productionIntegrated=False)
            summaries[str(p)]=assess(geometry,result,production[str(p)])
            save(output/f'page{p}-block-layout.json',result)
            (output/f'page{p}-text.txt').write_text(result['text'])
            visualize(output,p,result,page)
            print(json.dumps(dict(page=p,blocks=len(result['blocks']),lines=len(result['lines']),marks=result['combiningMarks'],textHash=result['textHash'])),flush=True)
    assert before==snapshot(root),'SOURCE_OR_REVIEW_FILES_CHANGED'
    save(output/'unchanged-source-snapshot.json',before)
    save(output/'comparison-metrics.json',summaries)
    def render_run(run):
        if run.get('direction')=='ltr' and run.get('kind') in ('ltr-token','numeric-parenthesized'):
            return '<bdi dir=\"ltr\">'+html.escape(run['text'])+'</bdi>'
        if 'members' in run:return ''.join(render_run(member) for member in run['members'])
        return html.escape(run['text'])
    def render_blocks(result):
        return ''.join('<section class=\"text-block\" data-block=\"'+block['id']+'\">'+''.join(
            '<div dir=\"'+line['direction']+'\">'+' '.join(render_run(run) for run in line['runs'])+'</div>'
            for line in block['lines'])+'</section>' for block in result['blocks'])
    panels=[]
    for p in args.pages:
        result=read(output/f'page{p}-block-layout.json')
        panels.append(f'<h2 id="page-{p}">Physical page {p} — isolated general candidate</h2><div class="row"><section><h3>PDF reference</h3><img src="page{p}-reference.png"></section><section><h3>Structure / reading order</h3><object data="page{p}-overlay.svg"></object></section><section><h3>General candidate / directional runs</h3>{render_blocks(result)}</section><section><h3>Unchanged production reference</h3><pre dir="rtl">{html.escape(production[str(p)]["text"])}</pre></section></div>')
    (output/'comparison.html').write_text('<!doctype html><meta charset="utf-8"><title>General block layout</title><style>body{font-family:Arial;margin:24px;background:#f8fafc}.row{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:16px}img,object{width:100%}.row>section{background:white;padding:12px}.text-block{margin-bottom:24px;line-height:1.8}pre{font-family:Arial;white-space:pre-wrap;line-height:1.8;background:white;padding:16px}</style><h1>Native recovered glyphs → blocks → lines → atomic runs</h1><p>Blue: blocks and reading order. Green: lines. Amber: runs. Boxes use font metrics, not exact ink bounds.</p>'+'<nav>'+''.join(f'<a href="#page-{p}">Page {p}</a> · ' for p in args.pages)+'</nav>'+''.join(panels))


if __name__=='__main__':main()
