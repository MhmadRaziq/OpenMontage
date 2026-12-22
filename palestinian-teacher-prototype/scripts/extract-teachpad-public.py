"""Literal public-page extraction: original DOM/CSS/assets, explicit localized copy."""
from html.parser import HTMLParser
from html import escape
from pathlib import Path
from urllib.parse import urlparse,parse_qs,unquote
import hashlib,json,re,shutil,copy as cloning
BASE=Path(__file__).resolve().parents[1];SOURCE=BASE/'output/teachpad.in';DEST=BASE/'public/teachpad-public'
PAGES=['school-excellence','ai-tools','lesson-plan-generator','worksheet-generator','presentation-generator','notes-generator','classroom-activity-generator','pricing','academy','contact','privacy','terms','refund']
VOID={'img','input','br','hr','meta','link','source','area','wbr','embed','col','param','base','track'}
class Parser(HTMLParser):
 def __init__(self):super().__init__(convert_charrefs=True);self.root={'tag':'root','attrs':{},'children':[]};self.stack=[self.root]
 def handle_starttag(self,t,a):
  n={'tag':t,'attrs':dict(a),'children':[]};self.stack[-1]['children'].append(n)
  if t not in VOID:self.stack.append(n)
 def handle_startendtag(self,t,a):self.handle_starttag(t,a);self.handle_endtag(t)
 def handle_endtag(self,t):
  if t in VOID:return
  for i in range(len(self.stack)-1,0,-1):
   if self.stack[i]['tag']==t:self.stack=self.stack[:i];break
 def handle_data(self,s):self.stack[-1]['children'].append(s)
def walk(n):
 if isinstance(n,str):return
 yield n
 for c in n['children']:yield from walk(c)
def text(n):return n if isinstance(n,str) else ''.join(text(c) for c in n['children'])
def find(n,test):return next((x for x in walk(n) if test(x)),None)
def render(n):
 if isinstance(n,str):return escape(n,quote=False)
 if n['tag']=='root':return ''.join(render(c) for c in n['children'])
 attrs=''.join(' '+k+('' if v is None else '="'+escape(str(v),quote=True)+'"') for k,v in n['attrs'].items())
 return '<'+n['tag']+attrs+'>'+('' if n['tag'] in VOID else ''.join(render(c) for c in n['children'])+'</'+n['tag']+'>')
asset_map=json.loads((SOURCE/'asset-map.json').read_text())
def asset(value):
 if value.startswith('data:') or value.startswith('/brand/'):return value
 if value.startswith('./assets/'):return '/teachpad-public/'+value[2:]
 absolute='https://teachpad.in'+value if value.startswith('/') else value
 if absolute in asset_map:return '/teachpad-public'+asset_map[absolute]
 url=urlparse(absolute);original=parse_qs(url.query).get('url',[url.path])[0] if url.path=='/_next/image' else url.path
 candidates=[]
 for k,v in asset_map.items():
  u=urlparse(k);p=parse_qs(u.query).get('url',[u.path])[0] if u.path=='/_next/image' else u.path
  if p==original:candidates.append((int(parse_qs(u.query).get('w',['0'])[0]),v))
 if candidates:return '/teachpad-public'+max(candidates)[1]
 if original.startswith('/landing/school-excellence-2026/'):
  relative=original.removeprefix('/landing/school-excellence-2026/')
  if (DEST/'original'/relative).is_file():return '/teachpad-public/original/'+relative
 # Reuse exact original assets already recovered during the app/Home ports.
 # These paths are read-only here; no image conversion or source file changes.
 for cached in [BASE/'public/teachpad-app'/original.lstrip('/'),BASE/'public/teachpad-original'/Path(original).name]:
  if cached.is_file():return '/'+str(cached.relative_to(BASE/'public'))
 return value
if __name__=='__main__':
 DEST.mkdir(parents=True,exist_ok=True);shutil.copytree(SOURCE/'assets',DEST/'assets',dirs_exist_ok=True)
 copy=json.loads((BASE/'src/features/public-pages/copy-ar.json').read_text());manifest={};missing=set()
 for page in PAGES:
  raw=SOURCE/(page+'.html');p=Parser();p.feed(raw.read_text());body=find(p.root,lambda n:n['tag']=='body');head=find(p.root,lambda n:n['tag']=='head');sheets=[n['attrs']['href'] for n in walk(head) if n['tag']=='link' and n['attrs'].get('rel')=='stylesheet']
  def adapt(n,ar=False):
   if isinstance(n,str):
    key=n.strip()
    if not ar or not key:return n
    if not re.search('[A-Za-z]',key) and '₹' not in key:return '—' if page=='pricing' and key.isdigit() and key!='2026' else n
    if key in copy:return n.replace(key,copy[key])
    if re.fullmatch(r'[\d\s.,/×+%₹–—:()\-]+',key):return n
    missing.add(key);return n
   if n['tag'] in ['script','noscript','iframe','next-route-announcer']:return ''
   n=cloning.deepcopy(n);a=n['attrs']
   for k in list(a):
    if k.startswith('on') or k in ['nonce','srcset','data-nimg']:a.pop(k,None)
   if n['tag']=='img':
    branded=any(s in a.get('src','') for s in ['teachpad-logo','teachpad-footer-logo','teachpad-logo','teachpad%2Dlogo'])
    a['src']=asset(a.get('src',''));a['loading']='eager'
    if ar and branded:a['src']='/brand/musanid-logo.png';a['alt']='مساند'
    elif ar:a['alt']='رسم توضيحي للموارد التعليمية'
   if a.get('style'):a['style']=re.sub(r'url\(([\'\"]?)([^)\'\"]+)\1\)',lambda m:'url('+m[1]+asset(m[2])+m[1]+')',a['style'])
   if a.get('href'):
    href=a['href'];u=urlparse(href)
    if '.html' in href and not href.startswith('http'):href='/'+href.removeprefix('./').replace('.html','');href='/' if href=='/index' else href
    if u.hostname in ['teachpad.in','www.teachpad.in']:href=u.path+('?' +u.query if u.query else '')+('#'+u.fragment if u.fragment else '')
    if href.startswith('/dashboard') or href=='/elif':href='/app?view=tools'
    if ar and (u.hostname=='calendly.com'):href='/contact'
    if ar and href=='/signup':href='/login'
    if ar and href.startswith(('mailto:','tel:','https://wa.me','https://api.whatsapp')):href='/contact'
    a['href']=href
   if ar:
    for k in ['placeholder','aria-label','title']:
     if a.get(k):a[k]=copy.get(a[k],{'Dark mode':'الوضع الداكن','App sounds':'أصوات الواجهة','Open menu':'فتح القائمة','Main navigation':'التنقل الرئيسي','Legal':'معلومات الخدمة','Switch to dark mode':'التبديل إلى الوضع الداكن','Mute app sounds':'إيقاف أصوات الواجهة','Enter your name':'أدخل اسمك','Enter phone number':'أدخل رقم الهاتف','Enter school name':'اسم المدرسة'}.get(a[k],'استكشف المحتوى' if 'Show ' in a[k] else 'مساند'))
    if n['tag']=='select' and a.get('id') in ['country','state']:
     values=['فلسطين','الأردن','مصر','السعودية','الإمارات','قطر','دولة أخرى'] if a['id']=='country' else ['اختر المحافظة','القدس','رام الله والبيرة','نابلس','الخليل','بيت لحم','جنين','طولكرم','قلقيلية','سلفيت','طوباس','أريحا والأغوار','غزة','شمال غزة','دير البلح','خان يونس','رفح']
     n['children']=[{'tag':'option','attrs':{'value':v},'children':[v]} for v in values];a.pop('value',None)
    if n['tag']=='form':a['data-form-preview']='true'
   n['children']=[adapt(c,ar) for c in n['children']]
   return n
  # Legal documents have no published Musanid policy: retain the source article template,
  # bind verified project notices instead of importing another company's legal promises.
  legal_original=None
  if page in ['privacy','terms','refund']:
   article=find(body,lambda n:n['tag']=='article');legal_original=cloning.deepcopy(article)
  # Save both repaired English source and Arabic variant; no original JS bootstraps.
  for ar in [False,True]:
   if legal_original:
    article.clear();article.update(cloning.deepcopy(legal_original))
    if ar:
     header=article['children'][0];heading=find(header,lambda n:n['tag']=='h1');heading['children']=[{'privacy':'الخصوصية','terms':'شروط الاستخدام','refund':'الاسترداد والإلغاء'}[page]]
     for node in walk(header):
      if node['tag']=='p':node['children']=['مساند · نسخة تجريبية · السياسة النهائية لم تُنشر بعد']
     content=article['children'][1];parts={
      'privacy':[('حالة الصفحة','هذه صفحة معلومات للنموذج التجريبي، وليست سياسة خصوصية نهائية منشورة للخدمة.'),('الملف الشخصي والموارد','تستخدم المنصة بيانات حساب المعلم وصفوفه ومواده لإتاحة الكتب والموارد المرتبطة به. تُراجع تفاصيل معالجة البيانات قبل الإطلاق العام.'),('المصادر والمراجعة','تعتمد أدوات الإنشاء على مصادر الدروس الجاهزة. يراجع المعلم المستند ويعدّله قبل اعتماده.'),('طلبات البيانات والتواصل','لم تُعلن قناة رسمية لطلبات البيانات بعد. تُحدّث هذه الصفحة عند نشر سياسة الخدمة وبيانات الجهة المشغلة.')],
      'terms':[('حالة الخدمة','مساند نموذج تجريبي للمعلم الفلسطيني. شروط الاستخدام النهائية لم تُنشر بعد.'),('المحتوى التعليمي','تتوفر تحضير الدروس وأوراق العمل والاختبارات حسب صلاحيات الحساب وجاهزية المصادر. الأدوات الموسومة بقيد الإعداد ليست خدمات متاحة.'),('مراجعة المعلم','يجب مراجعة المحتوى والتأكد من ملاءمته للدرس والطلبة قبل استخدامه. اعتماد النسخة النهائية يتم من خلال دورة المراجعة في الحساب.'),('الاشتراكات','لا تُنشئ هذه الصفحات عملية شراء. تُراجع حالة الخطة والاستحقاق من داخل الحساب.')],
      'refund':[('حالة السياسة','لم تُنشر سياسة استرداد أو إلغاء تجارية نهائية للخدمة بعد.'),('النسخة الحالية','هذه صفحات تعريفية لنموذج تجريبي. لا يُحصّل دفع من صفحة الخطط أو الورش.'),('خطتك داخل الحساب','راجع صفحة الخطة والاستخدام للاطلاع على الحالة والإجراءات المتاحة لحسابك الفعلي.'),('قبل الإطلاق التجاري','تُعلن الأسعار وشروط الدفع والاسترداد وبيانات التواصل قبل إتاحة أي شراء عام.')],
     }[page]
     content['children']=[node for h,t in parts for node in [{'tag':'h2','attrs':{},'children':[h]},{'tag':'p','attrs':{},'children':[t]}]]
   tree=adapt(body,ar);tree['tag']='div';tree['attrs']={'data-public-content':page}
   (DEST/(page+('.ar' if ar else '.en')+'.html')).write_text(render(tree))
  manifest[page]={'source':str(raw.relative_to(BASE)),'sha256':hashlib.sha256(raw.read_bytes()).hexdigest(),'stylesheets':[asset(s) for s in sheets]}
 (BASE/'src/features/public-pages/manifest.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2)+'\n')
 (BASE/'reference/teachpad/public-port/missing-copy.json').write_text(json.dumps(sorted(missing),ensure_ascii=False,indent=2)+'\n')
 print('Pages:',len(manifest),'untranslated:',len(missing))
