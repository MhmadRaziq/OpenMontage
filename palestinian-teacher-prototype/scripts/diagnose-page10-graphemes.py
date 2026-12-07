"""Read-only source diagnostic: never writes a page candidate or human decision."""
import hashlib,json,runpy,shlex,subprocess,tempfile
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
f=ROOT/'curriculum-data/catalog/lesson-spans/ps-edition-af90ad4f440bab1d9789'
w=runpy.run_path(str(ROOT/'scripts/repair-page8-graphemes.py'));m=runpy.run_path(str(ROOT/'scripts/pilot-graphemes.py'))
base=json.loads((f/'reconstructed/pages.jsonl').read_text().splitlines()[9]);text=base['reconstructedText']
if w['detached'](text)!=72:raise ValueError('BASELINE_MISMATCH')
source=json.loads((f/'source.json').read_text());pdf=ROOT/'curriculum-data'/source['physicalFile']
if hashlib.sha256(pdf.read_bytes()).hexdigest()!=source['fileSha256']:raise ValueError('PDF_CHECKSUM_MISMATCH')
with tempfile.TemporaryDirectory() as temp:
 t=Path(temp);flags=shlex.split(subprocess.check_output(['pkg-config','--cflags','--libs','poppler'],text=True))
 subprocess.run(['c++','-std=c++20',str(ROOT/'scripts/pdf-font-trace.cpp'),*flags,'-o',str(t/'trace')],check=True)
 subprocess.run([str(t/'trace'),str(pdf),str(t/'base.txt'),str(t/'trace.tsv')],check=True)
 glyphs=m['read_glyphs'](t/'trace.tsv',10)
 geometry,attachments=m['render'](glyphs)
diag={}
try:
 w['transfer'](geometry,text,diag)
 raise RuntimeError('Previously unresolved source mapping now passes; review before candidate creation')
except ValueError as error:
 diag.update(error=str(error),physicalPage=10,printedPage=6,detachedBefore=72,detachedAfter=72,
   baseHash=base['reconstructedTextHash'],candidateCreated=False,markRecords=len(attachments),
   combiningMarks=sum(len(a['mark']['text']) for a in attachments),multiMarkRecords=sum(len(a['mark']['text'])>1 for a in attachments),
   glyphs=glyphs,geometryAttachments=attachments)
 (f/'reconstructed/page10-grapheme-blocker.json').write_text(json.dumps(diag,ensure_ascii=False,indent=2)+'\n')
 print(json.dumps({k:v for k,v in diag.items() if k not in ('glyphs','geometryAttachments')}))
