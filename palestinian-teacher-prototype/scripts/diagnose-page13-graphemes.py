"""Record the first failed page-13 geometry check without producing a candidate."""
import hashlib,json,runpy,shlex,subprocess,tempfile,unicodedata as ud
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1];folder=ROOT/'curriculum-data/catalog/lesson-spans/ps-edition-af90ad4f440bab1d9789'
m=runpy.run_path(str(ROOT/'scripts/pilot-graphemes.py'))
source=json.loads((folder/'source.json').read_text());pdf=ROOT/'curriculum-data'/source['physicalFile']
assert hashlib.sha256(pdf.read_bytes()).hexdigest()==source['fileSha256']
base=json.loads((folder/'reconstructed/pages.jsonl').read_text().splitlines()[12]);text=base['reconstructedText']
assert sum(ud.category(c).startswith('M') and (i==0 or text[i-1].isspace()) for i,c in enumerate(text))==36
with tempfile.TemporaryDirectory() as temp:
 t=Path(temp);flags=shlex.split(subprocess.check_output(['pkg-config','--cflags','--libs','poppler'],text=True))
 subprocess.run(['c++','-std=c++20',str(ROOT/'scripts/pdf-font-trace.cpp'),*flags,'-o',str(t/'trace')],check=True)
 subprocess.run([str(t/'trace'),str(pdf),str(t/'raw.txt'),str(t/'trace.tsv')],check=True)
 glyphs=m['read_glyphs'](t/'trace.tsv',13)
try:m['attach'](glyphs)
except ValueError as error:
 mark=next(g for g in glyphs if g['id']==int(str(error).split()[-1]))
 bases=[g for g in glyphs if g['font']==mark['font'] and g['text']!='ـ' and any(ud.category(c).startswith('L') for c in g['text'])]
 bases.sort(key=lambda g:abs(g['x']-mark['x'])+abs(g['y']-mark['y']))
 records=[g for g in glyphs if g['text'] and all(ud.category(c).startswith('M') for c in g['text'])]
 result=dict(physicalPage=13,printedPage=9,baseHash=base['reconstructedTextHash'],baseline=36,status='UNRESOLVED_MARK_ATTACHMENT',candidateCreated=False,error=str(error),mark=mark,nearestGeometry=bases[:6],markOnlyRecords=len(records),combiningCodePoints=sum(len(g['text']) for g in records),multiMarkRecords=sum(len(g['text'])>1 for g in records),glyphs=glyphs)
 (folder/'reconstructed/page13-grapheme-blocker.json').write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n')
 print(json.dumps({k:result[k] for k in ('status','markOnlyRecords','combiningCodePoints','multiMarkRecords','mark','candidateCreated')}))
else:raise ValueError('Previous blocker no longer reproduced; review before creating a candidate')
