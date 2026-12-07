import runpy,json,collections,hashlib,subprocess,tempfile,shlex,re,unicodedata as ud
from pathlib import Path
m=runpy.run_path('scripts/pilot-graphemes.py')
f=Path('curriculum-data/catalog/lesson-spans/ps-edition-af90ad4f440bab1d9789')
source=json.loads((f/'source.json').read_text());pdf=Path('curriculum-data')/source['physicalFile']
assert hashlib.sha256(pdf.read_bytes()).hexdigest()==source['fileSha256']
with tempfile.TemporaryDirectory() as temp:
 t=Path(temp);flags=shlex.split(subprocess.check_output(['pkg-config','--cflags','--libs','poppler'],text=True))
 subprocess.run(['c++','-std=c++20','scripts/pdf-font-trace.cpp',*flags,'-o',str(t/'trace')],check=True)
 subprocess.run([str(t/'trace'),str(pdf),str(t/'base.txt'),str(t/'trace.tsv')],check=True)
 glyphs={n:m['read_glyphs'](t/'trace.tsv',n) for n in range(8,15)}
 s,d=m['render'](glyphs[14])

f=Path('curriculum-data/catalog/lesson-spans/ps-edition-af90ad4f440bab1d9789/reconstructed');p=f/'page14-layout.json';j=json.loads(p.read_text());old=json.loads((f/'pages.jsonl').read_text().splitlines()[13])['reconstructedText']
a=collections.Counter(c for c in s if not c.isspace());b=collections.Counter(c for c in old if not c.isspace());assert a==b, 'Candidate changed source character inventory'
pools=collections.defaultdict(list)
for i,c in enumerate(old):
 if not c.isspace():pools[c].append(i)
for v in pools.values():v.reverse()
indices=[None if c.isspace() else pools[c].pop() for c in s]
j.update(text=s,textHash=hashlib.sha256(s.encode()).hexdigest(),sourceIndices=indices,graphemeVersion='pdf-graphemes-v1',markAttachments=d)
prior=f/'page14-layout-before-graphemes.json'
if not prior.exists():prior.write_text(p.read_text())
p.write_text(json.dumps(j,ensure_ascii=False,indent=2)+'\n')
def detached(t):return sum(1 for i,c in enumerate(t) if ud.category(c).startswith('M') and (i==0 or t[i-1].isspace()))
base=[json.loads(l) for l in (f/'pages.jsonl').read_text().splitlines()]
audit=[]
for n in range(8,15):
 before=json.loads(prior.read_text())['text'] if n==14 else base[n-1]['reconstructedText']
 after=s if n==14 else before
 audit.append(dict(page=n,detachedBefore=detached(before),detachedAfter=detached(after),misattachedBefore='NOT_FULLY_VERIFIED',misattachedAfter='NOT_FULLY_VERIFIED' if n!=14 else 'GEOMETRY_ATTACHED',glyphs=glyphs[n]))
(f/'grapheme-diagnostic.json').write_text(json.dumps(audit,ensure_ascii=False,indent=2)+'\n')
print('Saved page 14 grapheme candidate and seven-page diagnostic; no approval writes.')
