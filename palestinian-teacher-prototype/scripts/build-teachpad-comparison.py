"""Build a review gallery from verified source screenshots and the current local evidence."""
import json
from pathlib import Path
from html import escape
base=Path('reference/teachpad');out=base/'app-port'
routes={'home':'dashboard','tools':'tools','assistant':'assistant-corrected','recent':'recent','saved':'saved','settings':'settings','billing':'billing','books':'books-library','workshops':'workshops','presentation':'presentation-preview','notes':'notes-preview','activity':'activity-preview','writing':'writing-preview','display':'appearance'}
rows=[]
for name,local in routes.items():
 run_name='source-settings-2026-12-11' if name=='display' else 'source-full-2026-12-10'
 run=json.loads((base/'capture-runs'/run_name/'run.json').read_text());assert run['target']=='source'
 for theme in ['light','dark']:
  source=next((r for r in run['results'] if r['id']==name and r['width']==1440 and r['theme']==theme and r['status']=='CAPTURED'),None);image=out/f'{local}-1440-{theme}.png'
  if source and image.exists():rows.append(f'<section><h2>{escape(name)} — {theme}</h2><div><figure><figcaption>TeachPad source</figcaption><img src="../capture-runs/{run_name}/{source["directory"]}/viewport.png"></figure><figure><figcaption>Arabic app</figcaption><img src="{image.name}"></figure></div></section>')
(out/'continuation-comparison.html').write_text('<!doctype html><html lang="en"><meta charset="utf-8"><title>Internal app source comparison</title><style>body{font:16px system-ui;padding:24px;background:#eee}section{margin-block:32px}section>div{display:flex;gap:12px}figure{margin:0;flex:1;min-width:0}img{width:100%;display:block}figcaption{padding:8px}</style><h1>TeachPad / Arabic app — captured page layouts</h1><p>Same-theme comparison. Arabic and own account/content differ. This gallery is evidence for review, not a complete pixel or interaction parity certification. Tool previews are unavailable for generation.</p>'+''.join(rows))
print('Comparison pairs:',len(rows))
