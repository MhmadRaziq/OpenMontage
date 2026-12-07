"""Scoped page-8 layout candidates; native glyph identity and owned clusters only."""
import argparse,collections,hashlib,json,os,runpy,shlex,subprocess,tempfile,sys,unicodedata as ud
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT/'scripts'))
from pdf_layout_order import logical_units, printed_space_between
f=ROOT/'curriculum-data/catalog/lesson-spans/ps-edition-af90ad4f440bab1d9789';r=f/'reconstructed'
parser=argparse.ArgumentParser();parser.add_argument('--block',choices=('intro','quotation','question1','question2','activity','number'),default='intro');block=parser.parse_args().block
regions={'intro':(185,270),'quotation':(450,625),'question1':(645,665),'question2':(670,690),'activity':(160,175),'number':(90,100)}
ymin,ymax=regions[block]
parents={'intro':'page8-graphemes.json','quotation':'page8-intro-layout.json','question1':'page8-quotation-layout.json','question2':'page8-question1-layout.json','activity':'page8-question2-layout.json','number':'page8-activity-layout.json'}
current=json.loads((r/parents[block]).read_text());font=json.loads((r/'pages.jsonl').read_text().splitlines()[7]);page=json.loads((f/'reviewed/pages.jsonl').read_text().splitlines()[7]);source=json.loads((f/'source.json').read_text());pdf=ROOT/'curriculum-data'/source['physicalFile']
assert hashlib.sha256(pdf.read_bytes()).hexdigest()==source['fileSha256']
audit=runpy.run_path(str(ROOT/'scripts/pilot-text-audit.py'));g=json.loads((r/'page8-graphemes.json').read_text())['glyphs'];inv={v:i for i,v in enumerate(current['sourceIndices']) if v is not None}
# Selected block baselines only; exclude headings, images and following questions.
intro=[x for x in g if ymin<x['y']<ymax and x['text'].strip() and not all(ud.category(c).startswith('M') for c in x['text']) and x['text']!='\ufffd']
letters=intro
positions={};failures=[]
with tempfile.TemporaryDirectory() as temp:
 t=Path(temp);flags=shlex.split(subprocess.check_output(['pkg-config','--cflags','--libs','poppler'],text=True))
 subprocess.run(['c++','-std=c++20',str(ROOT/'scripts/pdf-font-trace.cpp'),*flags,'-o',str(t/'trace')],check=True)
 subprocess.run([str(t/'trace'),str(pdf),str(t/'original'),str(t/'fulltrace')],check=True,stderr=subprocess.DEVNULL)
 rawGlyphs=[line.split('\t') for line in (t/'fulltrace').read_text().splitlines() if line.startswith('G\t')]
 rawGroups=[line.split('\t') for line in (t/'fulltrace').read_text().splitlines() if line.startswith('A\t')]
 groupOffset=min(int(v[1]) for v in rawGroups if v[2]=='8')-1
 groups={v[1]:v[3] for v in rawGroups}
 byId={int(v[1]):v for v in rawGlyphs}
 for glyph in intro:
  raw=byId[glyph['id']];actual=groups.get(raw[3],'')
  if len(actual)==8 and actual.startswith('FEFF') and actual!='FEFFFFFD':
   glyph['text']=chr(int(actual[4:],16));glyph['actualGroup']=int(raw[3])
 if block!='intro':
  for v in rawGlyphs:
   actual=groups.get(v[3],'')
   if v[2]=='8' and v[-1]=='FFFD' and actual=='FEFF0627' and ymin<float(v[9])<ymax:
    intro.append(dict(id=int(v[1]),font=int(v[4]),x=float(v[8]),y=float(v[9]),dx=float(v[10]),text='ا',actualGroup=int(v[3])))

 # Counter must retain full-page global IDs.
 start=min(x['id'] for x in g)-1
 for x in letters:
  kind=ud.bidirectional(x['text']);marker=next(chr(i) for i in range(0x600,0x20000) if ud.bidirectional(chr(i))==kind and ud.category(chr(i))[0] in 'LNPS' and chr(i) not in page['rawText'] and len(chr(i))==1)
  if kind=='AL':marker='\u06ff'
  if kind=='ON':marker='\ufffc'
  ids=[x['id']]
  if x['text']=='ـ':
   ids=[int(v[1]) for v in rawGlyphs if v[2]=='8' and v[4]==str(x['font']) and v[-1]=='640' and abs(float(v[8])-x['x'])<1.5 and abs(float(v[9])-x['y'])<.01]
  (t/'selected').write_text('T '+str(x['actualGroup'])+'\n' if 'actualGroup' in x else ''.join('I '+str(i)+'\n' for i in ids))
  subprocess.run([str(t/'trace'),str(pdf),str(t/'marked'),str(t/'log'),str(t/'selected'),'8',str(start)],check=True,stderr=subprocess.DEVNULL,env={**os.environ,'PDF_TRACE_IDENTITY_CODE':format(ord(marker),'X'),'PDF_TRACE_GROUP_OFFSET':str(groupOffset)})
  raw=(t/'marked').read_text().removesuffix('\f')
  if raw.count(marker)!=1 or raw.replace(marker,x['text'])!=page['rawText']:failures.append(x['id']);continue
  normal,_,_=audit['normalize'](raw,page['printedPage']);n=normal.index(marker)
  if normal.replace(marker,x['text'])!=page['normalizedText']:raise ValueError('NORMALIZED_ROUNDTRIP '+str(x['id']))
  idx=n-sum(v<n for v in font['removedCodePointOffsets']);positions[x['id']]=inv[idx]
if failures:raise ValueError('BLOCK_GLYPH_IDENTITY_FAILED '+str(failures))
# Save diagnostic first: no candidate until scoped interval order is verified.
(r/f'page8-{block}-identities.json').write_text(json.dumps(dict(sourcePdfHash=source['fileSha256'],baseHash=current['textHash'],positions=positions,glyphs=intro),ensure_ascii=False,indent=2)+'\n')
print('Mapped block letter identities:',len(positions))
# Reorder existing base+mark clusters; source indices remain attached to every point.
text=current['text'];starts=sorted(set(positions.values()));lo=text.rfind('\n',0,min(starts))+1;hi=max(starts)+1
while hi<len(text) and ud.category(text[hi]).startswith('M'):hi+=1
units=[]
for glyph in intro:
 p=positions[glyph['id']];end=p+1
 while end<len(text) and ud.category(text[end]).startswith('M'):end+=1
 units.append(dict(glyph=glyph,text=text[p:end],indices=current['sourceIndices'][p:end]))
if len(set(p for u in units for p in u['indices']))!=sum(len(u['indices']) for u in units):raise ValueError('DUPLICATE_CLUSTER_SOURCE')
lines=[]
for unit in sorted(units,key=lambda u:u['glyph']['y']):
 y=unit['glyph']['y'];line=next((line for line in lines if abs(line['y']-y)<4),None)
 if line is None:line=dict(y=y,units=[]);lines.append(line)
 line['units'].append(unit)
spaces=[x for x in g if x['text'].isspace() and ymin<x['y']<ymax]
new=[];mapping=[]
for line in lines:
 ordered=logical_units(line['units'])
 for i,u in enumerate(ordered):
  if i:
   a=ordered[i-1]['glyph'];b=u['glyph']
   if printed_space_between(a,b,spaces,line['y']):new.append(' ');mapping.append(None)
  new.extend(u['text']);mapping.extend(u['indices'])
 new.append('\n');mapping.append(None)
introText=''.join(new).rstrip('\n');introMap=mapping[:len(introText)]
before=text[lo:hi]
if collections.Counter(c for c in before if not c.isspace())!=collections.Counter(c for c in introText if not c.isspace()):raise ValueError('BLOCK_CHARACTER_INVENTORY_MISMATCH')
final=text[:lo]+introText+text[hi:];finalMap=current['sourceIndices'][:lo]+introMap+current['sourceIndices'][hi:]
if any(ud.category(c).startswith('M') and (i==0 or final[i-1].isspace()) for i,c in enumerate(final)):raise ValueError('DETACHED_MARK')
result=dict(pdfPage=8,version=f'page8-{block}-layout-v1',baseHash=current['textHash'],text=final,textHash=hashlib.sha256(final.encode()).hexdigest(),sourceIndices=finalMap,scope=[lo,hi],introBounds=[min(x['x'] for x in intro),min(x['y'] for x in intro),max(x['x']+x['dx'] for x in intro),max(x['y'] for x in intro)],visualLines=len(lines),glyphIdentities=positions,sourcePdfHash=source['fileSha256'])
(r/f'page8-{block}-layout.json').write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n')
print(introText)
