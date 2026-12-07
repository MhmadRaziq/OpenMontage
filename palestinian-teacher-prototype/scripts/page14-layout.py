"""Page-specific geometry candidate. Raw/font reconstruction and approvals stay immutable."""
import subprocess, unicodedata as ud
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
FOLDER=ROOT/'curriculum-data/catalog/lesson-spans/ps-edition-af90ad4f440bab1d9789'

def rtl_visual(text):
    import runpy
    return runpy.run_path(str(ROOT/'scripts/pilot-graphemes.py'))['visual_to_logical'](text)

def group(words):
    lines=[]
    for w in sorted(words,key=lambda w:w['y']):
        line=next((l for l in lines if l['block']==w['block'] and abs(l['y']-w['y'])<8),None)
        if line is None:line={'y':w['y'],'block':w['block'],'words':[]};lines.append(line)
        line['words'].append(w)
    for line in lines:
        ws=sorted(line['words'],key=lambda w:w['x']);s=''
        for i,w in enumerate(ws):
            gap=w['x']-ws[i-1]['right'] if i else 0
            # Separate words at geometric gaps; detached vowel marks do not create words.
            mark=all(ud.category(c).startswith('M') for c in w['text'])
            s+=(' ' if s and gap>2 and not mark else '')+w['text']
        line['text']=rtl_visual(s).replace('\ufffd','')
    return sorted(lines,key=lambda l:l['y'])

def main():
    # Use glyph geometry rather than reversing bbox strings with detached marks.
    subprocess.run(['python3',str(ROOT/'scripts/repair-pilot-graphemes.py')],cwd=ROOT,check=True)
if __name__=='__main__':main()
