"""Trace each owned PDF base to its normalized/font source index; no text search."""
import argparse,collections,hashlib,json,runpy,shlex,subprocess,tempfile,sys,unicodedata as ud
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT/'scripts'))
parser=argparse.ArgumentParser();parser.add_argument('--page',type=int,choices=(10,11,12,13),default=10)
number=parser.parse_args().page;baseline={10:72,11:36,12:31,13:36}[number]
f=ROOT/'curriculum-data/catalog/lesson-spans/ps-edition-af90ad4f440bab1d9789'
m=runpy.run_path(str(ROOT/'scripts/pilot-graphemes.py'));audit=runpy.run_path(str(ROOT/'scripts/pilot-text-audit.py'))
source=json.loads((f/'source.json').read_text());pdf=ROOT/'curriculum-data'/source['physicalFile']
assert hashlib.sha256(pdf.read_bytes()).hexdigest()==source['fileSha256']
page=json.loads((f/'reviewed/pages.jsonl').read_text().splitlines()[number-1]);base=json.loads((f/'reconstructed/pages.jsonl').read_text().splitlines()[number-1]);old=base['reconstructedText'];marker='\u06ff'
if sum(ud.category(c).startswith('M') and (i==0 or old[i-1].isspace()) for i,c in enumerate(old))!=baseline:raise ValueError('BASELINE_MISMATCH')
with tempfile.TemporaryDirectory() as temp:
 t=Path(temp);flags=shlex.split(subprocess.check_output(['pkg-config','--cflags','--libs','poppler'],text=True))
 subprocess.run(['c++','-std=c++20',str(ROOT/'scripts/pdf-font-trace.cpp'),*flags,'-o',str(t/'trace')],check=True)
 subprocess.run([str(t/'trace'),str(pdf),str(t/'raw.txt'),str(t/'trace.tsv')],check=True)
 glyphs=m['read_glyphs'](t/'trace.tsv',number)
 if number==13:
  ink=json.loads((f/'font-recovery/page13-ink-boxes.json').read_text())
  if ink['sourcePdfHash']!=source['fileSha256'] or ink['physicalPage']!=number:raise ValueError('INK_EVIDENCE_MISMATCH')
  for g in glyphs:g['ink']=ink['boxes'].get(str(g['id']))
 bases,attachments=m['attach'](glyphs)
 byid={b['id']:b for b in bases};start=min(g['id'] for g in glyphs)-1;identities={}
 for owner in sorted({a['baseId'] for a in attachments}):
  b=byid[owner];text=b['text']
  if len(text)!=1 or ud.bidirectional(text)!='AL':raise ValueError('UNSUPPORTED_BASE_IDENTITY '+str(owner))
  (t/'selected').write_text('I '+str(owner)+'\n')
  subprocess.run([str(t/'trace'),str(pdf),str(t/'marked.txt'),str(t/'log.tsv'),str(t/'selected'),str(number),str(start)],check=True,stderr=subprocess.DEVNULL)
  raw=(t/'marked.txt').read_text().removesuffix('\f')
  if raw.count(marker)!=1 or raw.replace(marker,text)!=page['rawText']:raise ValueError('RAW_IDENTITY_ROUNDTRIP_FAILED '+str(owner))
  normal,_,_=audit['normalize'](raw,page['printedPage'])
  if normal.count(marker)!=1 or normal.replace(marker,text)!=page['normalizedText']:raise ValueError('NORMALIZED_IDENTITY_ROUNDTRIP_FAILED '+str(owner))
  offset=normal.index(marker);removed=base['removedCodePointOffsets']
  index=offset-sum(i<offset for i in removed)
  if old[index]!=text:raise ValueError('CANDIDATE_IDENTITY_FAILED '+str(owner))
  identities[owner]=dict(glyphId=owner,normalizedSourceIndex=offset,fontCandidateSourceIndex=index,unicode=text)
# Apply all geometry-owned mark records to proven source identities. Base text is never reordered.
text=m['place_marks_by_identity'](old,[None if c.isspace() else i for i,c in enumerate(old)],{owner:v['fontCandidateSourceIndex'] for owner,v in identities.items()},attachments);chars=lambda s:collections.Counter(c for c in s if not c.isspace())
if chars(text)!=chars(old):raise ValueError('CHARACTER_INVENTORY_MISMATCH')
if sum(ud.category(c).startswith('M') and (i==0 or text[i-1].isspace()) for i,c in enumerate(text)):raise ValueError('DETACHED_MARK_REMAINING')
pools=collections.defaultdict(list)
for i,c in enumerate(old):
 if not c.isspace():pools[c].append(i)
for values in pools.values():values.reverse()
indices=[None if c.isspace() else pools[c].pop() for c in text]
result=dict(pdfPage=number,version=f'page{number}-graphemes-v1',baseHash=base['reconstructedTextHash'],text=text,textHash=hashlib.sha256(text.encode()).hexdigest(),sourceIndices=indices,sourcePdfHash=source['fileSha256'],identities=list(identities.values()),markAttachments=attachments,detachedBefore=baseline,detachedAfter=0,combiningBefore=sum(ud.category(c).startswith('M') for c in old),combiningAfter=sum(ud.category(c).startswith('M') for c in text),identityFailures=0,normalization='NFC')
(f/f'reconstructed/page{number}-graphemes.json').write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n')
print(f'Saved page{number} candidate; identities='+str(len(identities)))
