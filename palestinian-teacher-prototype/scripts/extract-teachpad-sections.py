"""Extract additional internal UI fragments from an authenticated TeachPad source run."""
from html.parser import HTMLParser
from pathlib import Path
import copy, hashlib, json, shutil
from urllib.parse import urlparse, parse_qs
BASE=Path(__file__).resolve().parents[1]
RUN=BASE/'reference/teachpad/capture-runs/source-full-2026-12-10'
report=json.loads((RUN/'run.json').read_text())
assert report['target']=='source' and urlparse(report['base']).hostname=='teachpad.in', 'A local-app capture is not TeachPad source.'
VOID={'img','input','br','hr','meta','link','source','area','wbr','embed','col','param','base','track'}
class Parser(HTMLParser):
 def __init__(self):super().__init__(convert_charrefs=True);self.root={'tag':'root','props':{},'children':[]};self.stack=[self.root]
 def handle_starttag(self,t,a):
  node={'tag':t,'props':dict(a),'children':[]};self.stack[-1]['children'].append(node)
  if t not in VOID:self.stack.append(node)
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
  found=find(c,test)
  if found is not None:return found
def cls(n):return n['props'].get('class','') or ''
def children(n):return [c for c in n['children'] if isinstance(c,dict)]
def clean(n):
 if isinstance(n,str):return n
 if n['tag'] in ['script','iframe','noscript']:return None
 n=copy.deepcopy(n);n['props']={k:v for k,v in n['props'].items() if not k.startswith('on')};n['children']=[v for c in n['children'] if (v:=clean(c)) is not None];return n
def bind(n,key):n['binding']=key;n['children']=[];return n
out={};manifest={};images=[]
for name in ['recent','saved','settings','billing','books','workshops']:
 state=next(x for x in report['results'] if x['id']==name and x['theme']=='light' and x['width']==1440 and x['status']=='CAPTURED')
 folder=RUN/state['directory'];html=folder/'page.html';p=Parser();p.feed(html.read_text());main=find(p.root,lambda n:n['tag']=='main');page=find(main,lambda n:'mobile-page' in cls(n) or 'workshops-module__' in cls(n) and n['tag']=='div');page=clean(page)
 header=find(page,lambda n:n['tag']=='header' and 'reveal-card' in cls(n))
 if name=='workshops' and header is None:header=find(page,lambda n:n['tag']=='header')
 if header is not None:
  out[name+'Header']=copy.deepcopy(header)
  h=find(out[name+'Header'],lambda n:n['tag']=='h1')
  phrases={'recent':{'Your':'آخر','Recent Generations':'الأعمال'},'saved':{'Saved':'مواردك','Resources':'المحفوظة'},'settings':{'Manage your':'إدارة','settings':'الإعدادات'},'billing':{'Billing &':'الخطة','subscription':'والاستخدام'},'books':{'Textbook':'الكتب','Library':'والمناهج'},'workshops':{'Teacher':'ورش','Workshops':'المعلمين'}}[name]
  def translate(n):
   if isinstance(n,str):return n.replace(n.strip(),phrases.get(n.strip(),n.strip())) if n.strip() else n
   n['children']=[translate(c) for c in n['children']];return n
  if h:
   translate(h);h['props']['aria-label']={'recent':'آخر الأعمال','saved':'المحفوظات','settings':'الإعدادات','billing':'الخطة والاستخدام','books':'كتبي','workshops':'ورش المعلمين'}[name]
 out[name+'Page']=page
 if name=='recent':
  items=children(page);out['resourceRow']=copy.deepcopy(children(items[2])[0]);row=out['resourceRow'];row['props']['href']='#';a,b=children(row);icon,body=children(a);title,meta=children(body);ts=children(title);bind(ts[0],'artifactTitle');bind(ts[1],'artifactType')
  for n,k in zip(children(meta),['grade','separator','subject','separator','lessons']):
   if k!='separator':bind(n,k)
  bind(children(b)[0],'artifactDate');children(b)[1]['action']='save';icon['binding']='artifactIcon'
  out['recentFilters']=copy.deepcopy(items[1]);out['resourceGrid']=copy.deepcopy(items[2]);out['resourceGrid']['children']=[]
 if name=='saved':
  items=children(page);out['savedFilters']=copy.deepcopy(items[1]);out['resourceEmpty']=copy.deepcopy(items[2]);e=out['resourceEmpty'];bind(find(e,lambda n:n['tag']=='h3'),'emptyTitle');bind(find(e,lambda n:n['tag']=='p'),'emptyDescription');find(e,lambda n:n['tag']=='div' and 'mt-5' in cls(n))['binding']='emptyActions'
 if name=='settings':
  items=children(page);out['settingsGrid']=items[1]
 if name=='books':
  body=children(page)[0];items=children(body);out['bookFilters']=copy.deepcopy(items[1]);out['bookGrid']=copy.deepcopy(items[2]);out['bookGrid']['children']=[];out['bookCard']=copy.deepcopy(children(items[2])[0])
 if name=='billing':
  out['planCard']=copy.deepcopy(children(children(page)[1])[0]['children'][0]);out['billingInfo']=copy.deepcopy(children(children(children(page)[2])[0])[0]);out['billingInfo']['children']=[]
 app=find(main,lambda n:'app-content' in cls(n));out['sectionBanner']=copy.deepcopy(children(app)[0]);banner=out['sectionBanner'];bind(find(banner,lambda n:n['tag']=='p'),'plan');find(banner,lambda n:n['tag'] in ['a','button'])['action']='billing'
 out[name+'Frame']={'tag':'div','props':{'class':cls(main),'data-source-section':name},'children':[{'tag':'div','props':{'class':cls(app)},'children':[{'tag':'div','props':{},'binding':'sectionBanner','children':[]},{'tag':'div','props':{'class':'flex min-h-full flex-col'},'children':[{'tag':'div','props':{'class':cls(page)},'binding':'pageContent','children':[]}]}]}]}
 manifest[name]={'source':str(html.relative_to(BASE)),'sha256':hashlib.sha256(html.read_bytes()).hexdigest(),'origin':urlparse(state['url']).hostname}
 # Keep exact header/empty artwork bytes. Never copy teacher avatars or textbook contents.
 metadata=json.loads((folder/'metadata.json').read_text());assets=metadata.get('assets',[])
 for asset in assets:
  if not asset.get('file'):continue
  url=urlparse(asset['url']);original=parse_qs(url.query).get('url',[url.path])[0] if url.path=='/_next/image' else url.path
  if not (original.startswith('/assets/') and '/avatars/' not in original):continue
  target=BASE/'public/teachpad-app'/original.lstrip('/');target.parent.mkdir(parents=True,exist_ok=True)
  if not target.exists():shutil.copy2(folder/asset['file'],target)
  images.append({'source':asset['url'],'target':str(target.relative_to(BASE))})
# Source forms for tools not yet enabled by the production engine. No foreign handlers/data.
copy_ar={
 'Back':'العودة','Elif':'مساند','Try it in Elif':'افتح المساعد',
 'can make this presentation with you — from the chapter, in chat.':'يساعدك في إعداد العرض من درسك عبر المحادثة.',
 'can make this revision notes with you — from the chapter, in chat.':'يساعدك في إعداد ملخص من درسك عبر المحادثة.',
 'can make this classroom activity with you — from the chapter, in chat.':'يساعدك في اقتراح نشاط من درسك عبر المحادثة.',
 'Presentation Generator':'منشئ العروض التقديمية','Notes Generator':'منشئ ملخص الدرس','Activity Generator':'منشئ الأنشطة الصفية',
 'Generate textbook-grounded classroom presentations with visuals, speaker notes, and activities.':'جهّز عروضًا من الكتاب بصور وملاحظات للمعلم وأنشطة.',
 'Generate chapter-wise classroom notes, blackboard points, key terms, and revision questions from your textbook.':'جهّز ملخصات الدروس والمفاهيم الرئيسة وأسئلة المراجعة من كتابك.',
 'Generate textbook-grounded classroom activities with timing, materials, teacher actions, and assessment prompts.':'جهّز أنشطة مرتبطة بالكتاب، مع الوقت والمواد وخطوات التنفيذ والتقويم.',
 'What are you teaching?':'ماذا تدرّس؟','Class / Grade':'الصف','Subject':'المادة','Select a class first':'اختر الصف أولًا',
 'What are we learning?':'ماذا سنتعلم؟','Book / Textbook':'الكتاب','Chapter / Unit':'الدرس / الوحدة','Select a book first':'اختر الكتاب أولًا',
 'Topic / Focus':'الموضوع','Cancel':'إلغاء','Next':'التالي','Teacher':'مساعد','writing assistant':'الكتابة للمعلم',
 'Parent Communication':'التواصل مع أولياء الأمور','WhatsApp, SMS, diary notes and parent emails.':'رسائل قصيرة وملاحظات وبريد لأولياء الأمور.',
 'Report-Card Remarks':'ملاحظات التقارير','Grounded remarks from teacher-provided details only.':'ملاحظات تستند إلى التفاصيل التي يقدّمها المعلم.',
 'Student Feedback':'تغذية راجعة للطلبة','Feedback for notebooks, assignments and classroom work.':'تعليقات على الدفاتر والواجبات والعمل الصفي.',
 'Notice & Circular':'الإعلانات والتعاميم','PTM notices, circulars and school announcements.':'إعلانات المدرسة واجتماعات أولياء الأمور والتعاميم.',
 'Official Letter & Email':'الرسائل الرسمية','Applications, school letters and professional emails.':'طلبات ورسائل مدرسية وبريد رسمي.',
 'Rewrite, Simplify & Translate':'إعادة الصياغة والترجمة','Improve existing text in English, Hindi and more.':'حسّن نصك أو بسّطه أو ترجمه.',
 'Dismiss':'إغلاق','Select book':'اختر الكتاب','Select chapter':'اختر الدرس','Select subject':'اختر المادة',
}
def localize_preview(n):
 if isinstance(n,str):
  raw=n.strip()
  if not raw or raw.isdigit() or raw in ['*']:return n
  if raw not in copy_ar:raise ValueError('Untranslated preview text: '+raw)
  return n.replace(raw,copy_ar[raw])
 n=clean(n);p=n['props'];tag=n['tag']
 for k in ['placeholder','aria-label','title']:
  if p.get(k):p[k]=copy_ar.get(p[k],'غير متاح حاليًا')
 if tag in ['input','textarea','select']:p.pop('value',None);p.pop('defaultValue',None);p['disabled']='';p['data-unavailable-reason']='TOOL_NOT_IMPLEMENTED'
 if tag=='option':n['children']=['اختر من بيانات المنهاج'];p['value']='';return n
 if tag=='a':
  href=p.pop('href','');n['action']='assistant' if href.startswith('/elif') else 'back';p['href']='#'
 if tag=='button':
  raw=''.join(c for c in n['children'] if isinstance(c,str)).strip()
  if raw in ['Back','Cancel']:n['action']='back'
  elif p.get('aria-label')=='إغلاق':n['action']='dismiss'
  else:p['disabled']='';p['data-unavailable-reason']='TOOL_NOT_IMPLEMENTED'
 n['children']=[localize_preview(c) for c in n['children']];return n
for name in ['presentation','notes','activity','writing']:
 state=next(x for x in report['results'] if x['id']==name and x['theme']=='light' and x['width']==1440 and x['status']=='CAPTURED')
 folder=RUN/state['directory'];html=folder/'page.html';p=Parser();p.feed(html.read_text());main=find(p.root,lambda n:n['tag']=='main');app=find(main,lambda n:'app-content' in cls(n));outer=children(app)[-1];page=children(outer)[0]
 for asset in json.loads((folder/'metadata.json').read_text()).get('assets',[]):
  if not asset.get('file'):continue
  url=urlparse(asset['url']);original=parse_qs(url.query).get('url',[url.path])[0] if url.path=='/_next/image' else url.path
  if not (original.startswith('/assets/illustrations/') or original=='/assets/avatars/elif-chatbot-avatar.webp'):continue
  target=BASE/'public/teachpad-app'/original.lstrip('/');target.parent.mkdir(parents=True,exist_ok=True)
  if not target.exists():shutil.copy2(folder/asset['file'],target)
  images.append({'source':asset['url'],'target':str(target.relative_to(BASE))})
 out[name+'Preview']=localize_preview(page)
 out[name+'Frame']={'tag':'div','props':{'class':cls(main),'data-source-section':name},'children':[{'tag':'div','props':{'class':cls(app)},'children':[{'tag':'div','props':{},'binding':'sectionBanner','children':[]},{'tag':'div','props':{'class':cls(outer)},'children':[{'tag':'div','props':{},'binding':'pageContent','children':[]}]}]}]}
 manifest[name]={'source':str(html.relative_to(BASE)),'sha256':hashlib.sha256(html.read_bytes()).hexdigest(),'origin':'teachpad.in','capability':'PREVIEW_ONLY'}

# Authenticated settings display panel, captured separately without any save action.
settings_run=BASE/'reference/teachpad/capture-runs/source-settings-2026-12-11'
if (settings_run/'run.json').exists():
 settings_report=json.loads((settings_run/'run.json').read_text());assert settings_report['target']=='source'
 state=next(x for x in settings_report['results'] if x['id']=='display' and x['theme']=='light')
 html=settings_run/state['directory']/'page.html';p=Parser();p.feed(html.read_text());main=find(p.root,lambda n:n['tag']=='main');page=find(main,lambda n:'mobile-page' in cls(n));items=children(page)
 translations={'Back to Settings':'العودة للإعدادات','Display & sound':'المظهر والأصوات','Personalise your theme, sidebar and app sounds.':'اختر المظهر والقائمة وأصوات الواجهة.','Colour theme':'ألوان المظهر','Choose your look. Your preference is saved on this device.':'يُحفظ اختيارك على هذا الجهاز.','Light':'فاتح','Bright and clear':'مشرق وواضح','Dark':'داكن','Soft on the eyes':'مريح للعين','System':'النظام','Match your device':'يتبع مظهر جهازك','Sidebar Style':'شكل القائمة','Floating Sidebar':'قائمة عائمة','Expanded Sidebar':'قائمة موسّعة','App sounds':'أصوات الواجهة','Soft sounds for taps, navigation, and completed resources. Elif’s voice has its own controls.':'أصوات خفيفة للنقر والتنقل واكتمال المستندات.','On':'مفعّلة','Test completion sound':'تجربة صوت الاكتمال'}
 def translate_display(n):
  if isinstance(n,str):
   raw=n.strip()
   if raw and raw not in translations:raise ValueError('Untranslated display text: '+raw)
   return n.replace(raw,translations[raw]) if raw else n
  n=clean(n)
  if n['props'].get('aria-label')=='App sounds':n['props']['aria-label']='أصوات الواجهة'
  n['children']=[translate_display(c) for c in n['children']];return n
 out['appearanceBack']=translate_display(items[1]);out['appearancePanel']=translate_display(items[2])
 manifest['appearance']={'source':str(html.relative_to(BASE)),'sha256':hashlib.sha256(html.read_bytes()).hexdigest(),'origin':'teachpad.in'}

# Only publish fragments with runtime bindings, not the foreign teacher's full page data.
for key in list(out):
 if key.endswith('Page'):del out[key]
# Raw plan and book templates have their content bound before export below.
card=out['bookCard']
# All text leaves in these templates are values owned by our curriculum/usage contracts.
def wipe_text(n):
 if isinstance(n,str):return ''
 n['children']=[wipe_text(c) for c in n['children']];return n
wipe_text(out['planCard']);wipe_text(card)
for img in [find(card,lambda n:n['tag']=='img')]:
 if img is not None:img['props'].pop('src',None);img['props'].pop('srcset',None)
(BASE/'src/features/extracted-app/sections.json').write_text(json.dumps(out,ensure_ascii=False,separators=(',',':'))+'\n')
(BASE/'reference/teachpad/app-port/section-source-manifest.json').write_text(json.dumps({'sections':manifest,'images':images},ensure_ascii=False,indent=2)+'\n')
print('Extracted verified source fragments:',', '.join(manifest))
