"""Offline diagnostics for previously computed layout artifacts; never updates review state."""
import json, pathlib, sys, unicodedata
sys.path.insert(0,'scripts')
from figure_layout import separate_figures
import pymupdf
root=pathlib.Path('.'); source=json.loads((root/'curriculum-data/catalog/lesson-spans/ps-edition-af90ad4f440bab1d9789/source.json').read_text()); doc=pymupdf.open(root/'curriculum-data'/source['physicalFile']); out=root/'.ai-cache/figure-layout';out.mkdir(parents=True,exist_ok=True)
selected=[int(value) for value in sys.argv[1:]] or list(range(8,15))
for number in selected:
 p=doc[number-1]; figures=[]
 for drawing in p.get_drawings():
  b=drawing['rect']
  if drawing['type']=='s' and .17*p.rect.width<b.width<.6*p.rect.width and .045*p.rect.height<b.height<.35*p.rect.height: figures.append(list(b))
 result=json.loads((root/f'.ai-cache/block-layout/page{number}-block-layout.json').read_text()); separated=separate_figures(result,figures)
 data=dict(page=number,regions=figures,**separated,marks=sum(unicodedata.category(c).startswith('M') for c in separated['proseText'])+sum(unicodedata.category(c).startswith('M') for f in separated['figures'] for l in f['labels'] for c in l['text']))
 (out/f'page{number}-figure-layout.json').write_text(json.dumps(data,ensure_ascii=False,indent=2)+'\n')
 print(json.dumps(dict(page=number,regions=len(figures),labels=sum(len(f['labels']) for f in data['figures']),ambiguous=data['ambiguous'],marks=data['marks']),ensure_ascii=False))
