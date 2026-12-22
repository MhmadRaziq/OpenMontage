"""Mechanical DOM extraction. Never execute captured scripts or foreign endpoints."""
from html.parser import HTMLParser
from pathlib import Path
import json,hashlib,copy
ROOT=Path(__file__).resolve().parents[1]
VOID={'img','input','br','hr','meta','link','source','wbr','path'}
class Parser(HTMLParser):
 def __init__(self):super().__init__();self.root={'tag':'root','props':{},'children':[]};self.stack=[self.root]
 def handle_starttag(self,tag,attrs):
  n={'tag':tag,'props':dict(attrs),'children':[]};self.stack[-1]['children'].append(n)
  if tag not in VOID:self.stack.append(n)
 def handle_endtag(self,tag):
  for i in range(len(self.stack)-1,0,-1):
   if self.stack[i]['tag']==tag:self.stack=self.stack[:i];break
 def handle_startendtag(self,t,a):self.handle_starttag(t,a);self.handle_endtag(t)
 def handle_data(self,s):self.stack[-1]['children'].append(s)
def walk(n):
 if isinstance(n,str):return
 yield n
 for c in n['children']:yield from walk(c)
def text(n):return n if isinstance(n,str) else ''.join(text(c) for c in n['children'])
def parents(root):return {id(c):n for n in walk(root) for c in n['children'] if isinstance(c,dict)}
def clean(n):
 if isinstance(n,str):return n
 if n['tag'] in ['script','noscript','iframe']:return None
 return {**n,'props':{k:v for k,v in n['props'].items() if not k.startswith('on')},'children':[v for c in n['children'] if (v:=clean(c)) is not None]}
out={};manifest={};strings=set()
for tool in ['lesson_plan','worksheet','presentation','notes','activity']:
 for step,state in [('1','06-filled'),('2','07-customize')]:
  run='tool-flows-worksheet-2026-12-11' if tool=='worksheet' else 'tool-flows-2026-12-11'
  folder=ROOT/'reference/teachpad/capture-runs'/run/'source'/tool/state/'light'
  p=Parser();p.feed((folder/'page.html').read_text());ps=parents(p.root)
  back=next(n for n in walk(p.root) if n['props'].get('data-tool-action')=='back')
  root=ps[id(back)]
  while not ('max-w-' in root['props'].get('class','')):root=ps[id(root)]
  parent=ps.get(id(root));root=parent if parent and 'px-4' in parent['props'].get('class','') else root
  root=clean(root);ps=parents(root)
  for action,bind in [('class_select','grade'),('subject_select','subject'),('book_select','book'),('chapter_select','lesson'),('chapters_toggle','lesson')]:
   choices=[n for n in walk(root) if n['props'].get('data-tool-action')==action]
   if not choices:continue
   parent=ps[id(choices[0])];parent['binding']='choices:'+bind
   selected=next((n for n in choices if n['props'].get('aria-pressed')=='true' or 'text-white' in n['props'].get('class','')),choices[0])
   idle=next((n for n in choices if n is not selected),choices[0]);parent['choiceTemplates']={'selected':copy.deepcopy(selected),'idle':copy.deepcopy(idle)}
   parent['children']=[]
  # Source paragraph holding the sample book/chapter summary must be bound, never leak Indian fixtures.
  for n in walk(root):
   if n['tag'] in ['span','p'] and any(v in text(n) for v in ['Ganita','Large Numbers']) and not any(c['props'].get('data-tool-action') for c in walk(n) if c is not n):n['binding']='selectionSummary';n['children']=[]
  components=[n for n in walk(root) if n['props'].get('data-tool-action')=='component_toggle']
  for n,key in zip(components,['warmup','direct','activity','discussion','assessment','materials','differentiation','teacher_notes','homework','extension']):n['props']['data-tool-choice']=key
  for toggle in [n for n in walk(root) if n['props'].get('data-tool-action')=='question_type_toggle']:
   row=toggle if 'rounded-card' in toggle['props'].get('class','') else ps[id(toggle)]
   choice=toggle['props']['data-tool-choice'];row['props']['data-question-row']=choice
   counters=[n for n in walk(row) if n['props'].get('data-tool-action') in ['count_input','count_increase','count_decrease']]
   for i,n in enumerate(counters):n['props']['data-question-choice']=choice;n['props']['data-count-field']='count' if i<3 else 'marks'
  for n in walk(root):
   if n['tag']=='span' and 'selected:' in text(n):n['binding']='selectionCount';n['children']=[]
   if n['tag']=='span' and text(n).startswith('Total questions:'):n['binding']='questionTotal';n['children']=[]
   for attr in ['alt','placeholder','aria-label','title']:
    if n['props'].get(attr):strings.add(n['props'][attr])
   for c in n['children']:
    if isinstance(c,str) and c.strip():strings.add(c.strip())
  for n in walk(root):
   if n['tag']=='img' and 'header' in n['props'].get('src',''):
    parent=ps.get(id(n))
    if parent and 'absolute' in parent['props'].get('class',''):parent['props']['data-flow-art']='true'
  key=tool+':'+step;out[key]=root
  manifest[key]={'file':str((folder/'page.html').relative_to(ROOT)),'sha256':hashlib.sha256((folder/'page.html').read_bytes()).hexdigest(),'url':json.loads((folder/'metadata.json').read_text())['url']}
# The third presentation step is present in the compiled client bundle even though its live screenshot was not captured.
fragment=ROOT/'reference/teachpad/app-port/compiled-fragments/presentation-theme.html'
if fragment.exists():
 p=Parser();p.feed(fragment.read_text());third=next(n for n in p.root['children'] if isinstance(n,dict))
 base=copy.deepcopy(out['presentation:2']);ps=parents(base)
 body=next(n for n in walk(base) if 'animate-slide-in-right' in n['props'].get('class',''))
 parent=ps[id(body)];parent['children']=[third if n is body else n for n in parent['children']]
 out['presentation:3']=base;manifest['presentation:3']=json.loads((fragment.parent/'presentation-theme-source.json').read_text())
 for n in walk(third):
  for child in n['children']:
   if isinstance(child,str) and child.strip():strings.add(child.strip())
writingFolder=ROOT/'reference/teachpad/capture-runs/source-full-2026-12-11/source/writing/1440/light'
p=Parser();p.feed((writingFolder/'page.html').read_text());menu=next(n for n in walk(p.root) if n['tag']=='div' and 'mobile-page' in n['props'].get('class','') and 'max-w-[1240px]' in n['props'].get('class',''))
out['writing:home']=clean(menu);manifest['writing:home']={'file':str((writingFolder/'page.html').relative_to(ROOT)),'sha256':hashlib.sha256((writingFolder/'page.html').read_bytes()).hexdigest(),'url':'https://teachpad.in/dashboard/writing-assistant'}
for form in (ROOT/'reference/teachpad/app-port/compiled-fragments').glob('writing-*.html'):
 workflow=form.stem.removeprefix('writing-');p=Parser();p.feed(form.read_text());out['writing:'+workflow]=clean(next(c for c in p.root['children'] if isinstance(c,dict)));manifest['writing:'+workflow]=json.loads((form.parent/'writing-source.json').read_text())
for key,root in out.items():
 if not key.startswith('writing:'):continue
 for n in walk(root):
  for attr in ['title','placeholder','aria-label']:
   if n['props'].get(attr):strings.add(n['props'][attr])
  for child in n['children']:
   if isinstance(child,str) and child.strip():strings.add(child.strip())
for root in out.values():
 progress=[n for n in walk(root) if n['tag']=='div' and 'h-7 w-7' in n['props'].get('class','')][:3 if any('Choose Visual Theme' in text(n) for n in walk(root)) or root is out.get('presentation:1') or root is out.get('presentation:2') else 2]
 for number,node in enumerate(progress,1):node['props']['data-tool-step']=str(number)
(ROOT/'src/features/extracted-app/tool-flows.json').write_text(json.dumps(out,ensure_ascii=False,separators=(',',':'))+'\n')
(ROOT/'reference/teachpad/app-port/tool-flow-sources.json').write_text(json.dumps(manifest,indent=2)+'\n')
(ROOT/'reference/teachpad/app-port/tool-flow-copy-inventory.json').write_text(json.dumps(sorted(strings),ensure_ascii=False,indent=2)+'\n')
print('Extracted',len(out),'source steps;',len(strings),'copy entries')
