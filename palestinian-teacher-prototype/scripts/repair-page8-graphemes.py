"""Scoped page-8/9 wrapper for shared geometry-backed attachment; default remains page 8."""
import collections, hashlib, json, runpy, shlex, subprocess, tempfile, unicodedata as ud
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
FOLDER=ROOT/'curriculum-data/catalog/lesson-spans/ps-edition-af90ad4f440bab1d9789'
mark=lambda c:ud.category(c).startswith('M')
def detached(text):return sum(mark(c) and (i==0 or text[i-1].isspace()) for i,c in enumerate(text))
def transfer(geometry, original, diagnostic=None):
    plain=lambda text:''.join(c for c in text if not c.isspace() and not mark(c))
    a,b=plain(geometry),plain(original);pos=-1;owners={};proof=[]
    for c in geometry:
        if c.isspace():continue
        if not mark(c):pos+=1;continue
        matches=set()
        for size in range(5,35):
            for start in range(max(0,pos-size+1),pos+1):
                fragment=a[start:start+size]
                if len(fragment)!=size or start+size<=pos:continue
                if a.count(fragment)==1 and b.count(fragment)==1:matches.add(b.index(fragment)+pos-start)
            if matches:break
        if len(matches)!=1:
            if diagnostic is not None:diagnostic.update(geometryBaseIndex=pos,baseUnicode='U+%04X'%ord(a[pos]),markUnicode='U+%04X'%ord(c),candidateMatches=sorted(matches))
            raise ValueError('AMBIGUOUS_MARK_ATTACHMENT: candidate base identity '+str(pos))
        target=next(iter(matches));owners.setdefault(target,[]).append(c)
        proof.append(dict(geometryBaseIndex=pos,candidateBaseIndex=target,mark='U+%04X'%ord(c),contextLength=size))
    output=[];pos=-1
    for c in original:
        if mark(c):continue
        output.append(c)
        if not c.isspace():
            pos+=1;output.extend(owners.get(pos,[]))
    text=ud.normalize('NFC',''.join(output))
    if collections.Counter(c for c in text if not c.isspace())!=collections.Counter(c for c in original if not c.isspace()):
        raise ValueError('Source character inventory mismatch')
    if plain(text)!=b or detached(text):raise ValueError('Base sequence changed or marks detached')
    return text,proof

def main(page=8):
    if page not in (8,9):raise ValueError("Only independently scoped pages 8 and 9 are supported")
    baseline={8:51,9:58}[page]
    records=[json.loads(l) for l in (FOLDER/'reconstructed/pages.jsonl').read_text().splitlines()]
    base=records[page-1];original=base['reconstructedText']
    if detached(original)!=baseline:raise ValueError('Baseline mismatch: '+str(detached(original)))
    source=json.loads((FOLDER/'source.json').read_text());pdf=ROOT/'curriculum-data'/source['physicalFile']
    if hashlib.sha256(pdf.read_bytes()).hexdigest()!=source['fileSha256']:raise ValueError('PDF checksum mismatch')
    m=runpy.run_path(str(ROOT/'scripts/pilot-graphemes.py'))
    with tempfile.TemporaryDirectory() as temp:
        t=Path(temp);flags=shlex.split(subprocess.check_output(['pkg-config','--cflags','--libs','poppler'],text=True))
        subprocess.run(['c++','-std=c++20',str(ROOT/'scripts/pdf-font-trace.cpp'),*flags,'-o',str(t/'trace')],check=True)
        subprocess.run([str(t/'trace'),str(pdf),str(t/'base.txt'),str(t/'trace.tsv')],check=True)
        glyphs=m['read_glyphs'](t/'trace.tsv',page)
    geometry,attachments=m['render'](glyphs)
    text,proof=transfer(geometry,original)
    if sum(map(mark,text))!=sum(map(mark,original)) or len(proof)!=sum(map(mark,original)):raise ValueError('Mark count mismatch')
    pools=collections.defaultdict(list)
    for i,c in enumerate(original):
        if not c.isspace():pools[c].append(i)
    for v in pools.values():v.reverse()
    indices=[None if c.isspace() else pools[c].pop() for c in text]
    out=FOLDER/f'reconstructed/page{page}-graphemes.json'
    result=dict(pdfPage=page,version=f'page{page}-graphemes-v1',baseHash=base['reconstructedTextHash'],text=text,
      textHash=hashlib.sha256(text.encode()).hexdigest(),sourceIndices=indices,sourcePdfHash=source['fileSha256'],
      detachedBefore=baseline,detachedAfter=detached(text),combiningBefore=sum(map(mark,original)),combiningAfter=sum(map(mark,text)),
      markAttachments=attachments,identityTransfer=proof,glyphs=glyphs,normalization='NFC',ambiguous=0,unresolved=0)
    out.write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n')
    print(json.dumps({k:result[k] for k in ['detachedBefore','detachedAfter','combiningBefore','combiningAfter','ambiguous','unresolved']}))
if __name__=='__main__':
    import argparse
    parser=argparse.ArgumentParser();parser.add_argument('--page',type=int,choices=(8,9),default=8)
    main(parser.parse_args().page)
