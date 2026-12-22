from html.parser import HTMLParser
from pathlib import Path
import json,re,copy,hashlib
BASE=Path(__file__).resolve().parent.parent
SRC=BASE/'reference/teachpad/live'
VOID={'img','input','br','hr','meta','link','source','area','wbr','embed','col','param','base','track'}
class Parse(HTMLParser):
 def __init__(self):super().__init__(convert_charrefs=True);self.root={'tag':'root','props':{},'children':[]};self.stack=[self.root]
 def handle_starttag(self,t,a):
  n={'tag':t,'props':dict(a),'children':[]};self.stack[-1]['children'].append(n)
  if t not in VOID:self.stack.append(n)
 def handle_startendtag(self,t,a):self.handle_starttag(t,a);self.handle_endtag(t)
 def handle_endtag(self,t):
  if t in VOID:return
  for i in range(len(self.stack)-1,0,-1):
   if self.stack[i]['tag']==t:self.stack=self.stack[:i];break
 def handle_data(self,t):self.stack[-1]['children'].append(t)
def find(n,test):
 if isinstance(n,str):return None
 if test(n):return n
 for c in n['children']:
  x=find(c,test)
  if x:return x
def cls(n):return n['props'].get('class','') or ''
def text(n):return n if isinstance(n,str) else ''.join(text(c) for c in n['children'] if isinstance(c,str) or c['tag'] not in ['script','style'])
def load(name):
 p=Parse();p.feed((SRC/name/'page.html').read_text());return find(p.root,lambda n:n['tag']=='body')
def clean(n):
 if isinstance(n,str):return n
 if n['tag'] in ['script','noscript','next-route-announcer','iframe']:return None
 n=copy.deepcopy(n);n['children']=[x for c in n['children'] if (x:=clean(c)) is not None]
 return n
b=load('dashboard');shell=find(b,lambda n:'teacher-shell' in cls(n));shell=clean(shell)
main=find(shell,lambda n:n['tag']=='main');content=main['children'][0]
dashboard=copy.deepcopy(content)
main['slotChildren']='outlet';main['children']=[]
# Hide the captured foreign WhatsApp contact; workshops uses an explicit local information state.
shell['children']=[n for n in shell['children'] if isinstance(n,str) or 'whatsapp-fab' not in cls(n)]
# Extract only the original app shell, not a screenshot or a second product implementation.
for n in shell['children']:
 if not isinstance(n,str) and n['tag']=='aside':n['action']='rail'

def bind(n):
 if isinstance(n,str):return
 p=n['props'];c=cls(n);t=text(n).strip()
 if n['tag']=='a' and p.get('href'):n['action']='href:'+p['href']
 if 'data-theme-toggle' in p:n['action']='theme'
 if p.get('data-tool-action')=='navigation_open':n['action']='menu'
 if p.get('data-tool-action')=='more_open':n['action']='more'
 if p.get('data-tool-action')=='streak_open':n['action']='quota'
 if n['tag']=='button' and (p.get('aria-label')=='Open account menu' or 'animal-giraffe' in json.dumps(n)):n['action']='account'
 if n['tag']=='button' and p.get('aria-haspopup')=='menu' and n.get('action')!='account':n['action']='tools'
 if n['tag']=='button' and t=='Books' and not n.get('action'):n['action']='books'
 if n['tag']=='img' and 'teachpad-logo' in p.get('src',''):p['src']='/brand/musanid-logo.png';p['alt']='مساند'
 if n['tag']=='img' and 'animal-giraffe' in p.get('src',''):n['slotProps']='avatar'
 for c in n['children']:bind(c)
bind(shell)
for child in dashboard['children']:
 if isinstance(child,str):continue
 print('DASHBOARD',child['tag'],cls(child)[:100],repr(text(child)[:85]))
# Record source sections as independent fragments so real app data can bind without changing wrappers.
parts={}
for i,n in enumerate(dashboard['children']):
 if isinstance(n,str):continue
 parts[str(i)]=n
b=load('ai-tools');tools=find(b,lambda n:n['tag']=='main')['children'][0];tools=clean(tools)
for i,child in enumerate(tools['children']):
 if not isinstance(child,str):print('TOOLS',i,child['tag'],cls(child)[:100],repr(text(child)[:90]))
login=clean(find(load('login-page'),lambda n:n['tag']=='main'))
for n in [shell,dashboard,tools,login]:bind(n)
output={'shell':shell,'dashboard':dashboard,'tools':tools,'login':login}

# Bind application data/actions to original nodes; wrappers and declarations stay intact.
for tree in [dashboard,tools]:
 node=find(tree,lambda n:n['tag']=='p' and 'Free plan' in text(n));node['slotChildren']='plan'
 node=find(tree,lambda n:n['tag']=='button' and text(n)=='Upgrade');node['action']='billing'
find(dashboard,lambda n:n['tag']=='h1')['slotChildren']='greeting'
for binding,selector in [
 ('ask',lambda n:'home-ask-bar' in cls(n)),
 ('stats',lambda n:'dashboard-stats' in cls(n)),
 ('recent',lambda n:n['tag']=='section' and 'Recent Generations' in text(n)),
 ('quick',lambda n:n['tag']=='section' and 'Quick Access' in text(n)),
]:find(dashboard,selector)['binding']=binding
find(dashboard,lambda n:'home-workshops-module' in cls(n))['omit']=True
find(tools,lambda n:n['tag']=='section' and 'Lesson Plan Generator' in text(n))['binding']='toolGrid'
find(login,lambda n:'relative z-10 mt-16' in cls(n))['slotChildren']='login'
assistant=clean(find(load('elif'),lambda n:n['tag']=='main'))
(BASE/'src/features/extracted-app/assistant.json').write_text(json.dumps(assistant,ensure_ascii=False,separators=(',',':'))+'\n')
(BASE/'src/features/extracted-app/templates.json').write_text(json.dumps(output,ensure_ascii=False,separators=(',',':'))+'\n')
manifest={}
for name in ['dashboard','ai-tools','login-page','elif']:
 p=SRC/name/'page.html';manifest[name]={'source':str(p.relative_to(BASE)),'sha256':hashlib.sha256(p.read_bytes()).hexdigest()}
(BASE/'reference/teachpad/app-port/source-manifest.json').write_text(json.dumps(manifest,indent=2)+'\n')
