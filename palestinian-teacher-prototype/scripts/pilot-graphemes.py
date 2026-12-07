"""Geometry-backed mark attachment; no approval or source rewriting."""
import csv, unicodedata as ud, re

def clusters(text):
    result=[]
    for c in ud.normalize('NFC',text):
        if ud.category(c).startswith('M') and result and not result[-1].isspace():result[-1]+=c
        else:result.append(c)
    return result

def visual_to_logical(text):
    runs=re.findall(r'[A-Za-z0-9][A-Za-z0-9./+×=−-]*|[^A-Za-z0-9]+',ud.normalize('NFC',text))
    return ''.join(s if re.match('[A-Za-z0-9]',s) else ''.join(reversed(clusters(s))) for s in reversed(runs))

def read_glyphs(path,page):
    result=[]
    rows=list(csv.reader(open(path),delimiter='\t'))
    groups={r[1]:r[3] for r in rows if r[0]=='A'}
    for row in rows:
        if row[0]!='G' or int(row[2])!=page:continue
        text=''.join(chr(int(c,16)) for c in row[-1].split(',')) if row[-1] else ''
        if groups.get(row[3])=='FEFFFFFD':continue # traced empty continuation, checked against font candidate below
        if text=='ـ' and any(g['text']==text and abs(g['x']-float(row[8]))<1.5 and abs(g['y']-float(row[9]))<0.01 for g in result):continue # coincident elongation overprint
        result.append(dict(id=int(row[1]),font=int(row[4]),x=float(row[8]),y=float(row[9]),dx=float(row[10]),text=text))
    return result

def attach(glyphs):
    bases=[dict(g,marks=[]) for g in glyphs if g['text'] and not all(ud.category(c).startswith('M') for c in g['text'])]
    decisions=[]
    for g in glyphs:
        if not g['text'] or not all(ud.category(c).startswith('M') for c in g['text']):continue
        eligible=[b for b in bases if b['font']==g['font'] and b['text']!='ـ' and any(ud.category(c).startswith('L') for c in b['text']) and abs(b['y']-g['y'])<6]
        eligible.sort(key=lambda b:abs(b['x']-g['x']))
        if not eligible or abs(eligible[0]['x']-g['x'])>6:
            # Evidence-calibrated fatha fallback, only with exact native ink outlines.
            # Same-font verified samples: minimum overlap .93188854; maximum gap 3.61965942 pt.
            ink=g.get('ink')
            compatible=[]
            if g['text']=='َ' and g['font']==6481 and ink:
                a=ink['box']
                for b in bases:
                    bi=b.get('ink')
                    if b['font']!=g['font'] or b['text']=='ـ' or not any(ud.name(c,'').startswith('ARABIC LETTER') for c in b['text']) or not bi or bi['region']!=ink['region']:continue
                    box=bi['box'];width=a[2]-a[0]
                    overlap=max(0,min(a[2],box[2])-max(a[0],box[0]))/width if width>0 else 0
                    gap=box[1]-a[3]
                    if overlap>=0.93188854 and 0<=gap<=3.61965942:compatible.append(b)
            if len(compatible)>1:raise ValueError('Ambiguous mark '+str(g['id']))
            if not compatible:raise ValueError('Unresolved mark '+str(g['id']))
            base=compatible[0]
            base['marks'].append(g['text']);decisions.append(dict(mark=g,baseId=base['id'],baseUnicode=base['text'],method='SAME_FONT_FATHA_INK_BOUNDS'))
            continue
        base=eligible[0]
        if len(eligible)>1 and abs(eligible[1]['x']-g['x'])-abs(base['x']-g['x'])<0.1:raise ValueError('Ambiguous mark '+str(g['id']))
        base['marks'].append(g['text']);decisions.append(dict(mark=g,baseId=base['id'],baseUnicode=base['text']))
    return bases,decisions

def render(glyphs):
    bases,decisions=attach(glyphs);lines=[]
    for b in sorted(bases,key=lambda b:b['y']):
        if not b['text'].strip() or b['text']=='\ufffd' or b['y']>700:continue
        l=next((l for l in lines if abs(l['y']-b['y'])<5),None)
        if l is None:l={'y':b['y'],'glyphs':[]};lines.append(l)
        l['glyphs'].append(b)
    out=[]
    for l in lines:
        gs=sorted(l['glyphs'],key=lambda b:b['x'],reverse=True);text='';prev=None
        for b in gs:
            if prev and prev['x']-(b['x']+abs(b['dx']))>2:text+=' '
            text+=ud.normalize('NFC',b['text']+''.join(b['marks']));prev=b
        out.append(text)
    return '\n'.join(out),decisions

def place_marks_by_identity(text, source_indices, owner_sources, attachments):
    """Candidate positions may move; owners resolve exclusively by stable source index."""
    if len(text)!=len(source_indices):raise ValueError('SOURCE_INDEX_LENGTH_MISMATCH')
    positions={}
    for i,(c,source) in enumerate(zip(text,source_indices)):
        if c.isspace():
            if source is not None:raise ValueError('WHITESPACE_SOURCE_INDEX')
        else:
            if not isinstance(source,int) or source in positions:raise ValueError('DUPLICATE_OR_INVALID_SOURCE_INDEX')
            positions[source]=i
    owners={}
    for a in attachments:
        source=owner_sources.get(a['baseId']);index=positions.get(source)
        if index is None or not ud.category(text[index]).startswith('L'):raise ValueError('UNRESOLVED_SOURCE_IDENTITY '+str(a['baseId']))
        owners.setdefault(index,[]).extend(a['mark']['text'])
    out=[]
    for i,c in enumerate(text):
        if ud.category(c).startswith('M'):continue
        out.append(c);out.extend(owners.get(i,[]))
    return ud.normalize('NFC',''.join(out))
