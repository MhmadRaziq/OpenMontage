"""Measure native glyph outlines locally; requires PyMuPDF for diagnostics only."""
import json,math,statistics
from pathlib import Path
import pymupdf as fitz
ROOT=Path(__file__).resolve().parents[1];folder=ROOT/'curriculum-data/catalog/lesson-spans/ps-edition-af90ad4f440bab1d9789';r=folder/'reconstructed'
s=json.loads((folder/'source.json').read_text());doc=fitz.open(ROOT/'curriculum-data'/s['physicalFile']);fonts={}
def outline(page,g):
 if g['font'] not in fonts:fonts[g['font']]=fitz.Font(fontbuffer=doc.extract_font(g['font'])[3])
 hits=[(sp,c) for sp in doc[page-1].get_texttrace() for c in sp['chars'] if abs(c[2][0]-g['x'])<.002 and abs(c[2][1]-g['y'])<.002 and chr(c[0])==g['text'][0]]
 if len(hits)!=1:raise ValueError('Nonunique glyph shape '+str(g['id']))
 sp,c=hits[0];x,y=c[2];path=fitz.mupdf.fz_outline_glyph(fonts[g['font']].this,c[1],fitz.mupdf.FzMatrix(sp['size'],0,0,-sp['size'],x,y))
 b=fitz.mupdf.fz_bound_path(path,fitz.mupdf.FzStrokeState(None),fitz.mupdf.FzMatrix(1,0,0,1,0,0))
 return dict(region=sp['seqno'],box=[b.x0,b.y0,b.x1,b.y1],width=b.x1-b.x0,height=b.y1-b.y0,origin=list(c[2]),size=sp['size'],glyphIndex=c[1],advance=g['dx'],font=g['font'],unicode=g['text'],id=g['id'])
def metrics(mark,base):
 a,b=mark['box'],base['box'];cx=(a[0]+a[2])/2;cy=(a[1]+a[3])/2
 overlap=max(0,min(a[2],b[2])-max(a[0],b[0]));gap=max(0,b[1]-a[3],a[1]-b[3]);dx=max(b[0]-cx,0,cx-b[2]);dy=max(b[1]-cy,0,cy-b[3])
 return dict(originVertical=abs(mark['origin'][1]-base['origin'][1]),originHorizontal=abs(mark['origin'][0]-base['origin'][0]),bboxVerticalGap=gap,markHorizontalOverlap=overlap/(a[2]-a[0]),center=[cx,cy],centerToBaseBox=math.hypot(dx,dy),markAboveBase=a[3]<=b[1])
# Actual native trace for bases is retained in the seven-page diagnostic.
glyphs={row['page']:{g['id']:g for g in row['glyphs']} for row in json.loads((r/'grapheme-diagnostic.json').read_text())}
records=[]
for page in (8,9,10,11,12,14):
 j=json.loads((r/('page14-layout.json' if page==14 else f'page{page}-graphemes.json')).read_text())
 for a in j['markAttachments']:
  if a['mark']['text']!='َ':continue
  mark=a['mark'];base=glyphs[page][a['baseId']]
  if mark['font']!=6481:continue
  mi,bi=outline(page,mark),outline(page,base);records.append(dict(page=page,mark=mi,base=bi,metrics=metrics(mi,bi)))
j=json.loads((r/'page13-grapheme-blocker.json').read_text());mark=outline(13,j['mark']);alternatives=[]
for b in j['nearestGeometry']:
 bi=outline(13,b);alternatives.append(dict(base=bi,metrics=metrics(mark,bi)))
def dist(values):
 v=sorted(values);return dict(count=len(v),min=min(v),median=statistics.median(v),p95=v[math.ceil(.95*len(v))-1],max=max(v))
result=dict(mark=mark,alternatives=alternatives,verifiedSameFontFatha=records,originVerticalDistribution=dist([v['metrics']['originVertical'] for v in records]),originHorizontalDistribution=dist([v['metrics']['originHorizontal'] for v in records]),gapDistribution=dist([v['metrics']['bboxVerticalGap'] for v in records]),overlapDistribution=dist([v['metrics']['markHorizontalOverlap'] for v in records]))
(folder/'font-recovery/page13-fatha-geometry.json').write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n')
doc[12].get_pixmap(matrix=fitz.Matrix(6,6),clip=fitz.Rect(420,80,480,118)).save(folder/'font-recovery/evidence/page13-14455-crop.png')
print(json.dumps({k:v for k,v in result.items() if k!='verifiedSameFontFatha'},ensure_ascii=False,indent=2))

# Cache exact outline boxes for the local evidence-only fallback; missing shapes stay unavailable.
boxes={}
for g in j['glyphs']:
 if not g['text'].strip():continue
 try:boxes[str(g['id'])]=outline(13,g)
 except (ValueError,IndexError):pass
(folder/'font-recovery/page13-ink-boxes.json').write_text(json.dumps(dict(sourcePdfHash=s['fileSha256'],physicalPage=13,boxes=boxes),ensure_ascii=False,indent=2)+'\n')
