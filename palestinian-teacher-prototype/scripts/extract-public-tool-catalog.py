import json,re,hashlib,runpy
from pathlib import Path
base=Path(__file__).resolve().parents[1];source=base/'output/teachpad.in/assets/js/0x-c8k8bv_5_o-bf7da84b.js';s=source.read_text();start=s.index('let o=[')+len('let o=');depth=0;quoted=False;escaped=False
for end in range(start,len(s)):
 c=s[end]
 if quoted:
  if escaped:escaped=False
  elif c=='\\':escaped=True
  elif c=='"':quoted=False
 else:
  if c=='"':quoted=True
  elif c=='[':depth+=1
  elif c==']':
   depth-=1
   if depth==0:break
raw=s[start:end+1];raw=re.sub(r'Icon:\w+\.(\w+)',r'Icon:"\1"',raw);raw=re.sub(r'([,{])(\w+):',r'\1"\2":',raw);tools=json.loads(raw)
copy_path=base/'src/features/public-pages/copy-ar.json';copy=json.loads(copy_path.read_text());extra={'Worksheet':'ورقة العمل','Presentation':'العرض التعليمي','Notes':'ملخص الدرس','Classroom Activity':'النشاط الصفي','Mixed question formats':'أسئلة متنوعة','Answer key support':'إجابات للمعلم','Ready for revision or homework':'للمراجعة والواجبات','Teachable slide structure':'بنية منظمة للشرح','Speaker notes and examples':'ملاحظات وأمثلة للمعلم','Chapter-aligned classroom flow':'تسلسل مرتبط بالدرس','Summary and key terms':'ملخص ومفاهيم رئيسة','Revision-ready structure':'بنية مناسبة للمراجعة','Useful definitions and examples':'تعريفات وأمثلة توضيحية','Materials and step-by-step instructions':'مواد وخطوات تنفيذ واضحة','Timing and grouping ideas':'توقيت وأفكار لتنظيم المجموعات','Reflection and assessment prompts':'أسئلة للتأمل والتقويم','Parent messages and school communication':'رسائل وتواصل مدرسي','Remarks, feedback, and rewrites':'ملاحظات وتغذية راجعة وصياغة','Bilingual and teacher-friendly drafts':'مسودات عربية مناسبة للمعلم'};copy.update(extra)
labels=['تحضير الدرس','ورقة العمل','العرض التعليمي','ملخص الدرس','النشاط الصفي','مساعد الكتابة'];bullets=[['أهداف من الدرس','خطوات واضحة للحصة','تقويم وواجبات مقترحة'],['أسئلة متنوعة','إجابات للمعلم','للمراجعة والواجبات'],['تصور لشرائح من الكتاب','الأداة قيد الإعداد','الإنشاء غير متاح حاليًا'],['ملخصات ومفاهيم مقترحة','الأداة قيد الإعداد','الإنشاء غير متاح حاليًا'],['خطوات وأنشطة مقترحة','الأداة قيد الإعداد','الإنشاء غير متاح حاليًا'],['رسائل مدرسية مقترحة','الأداة قيد الإعداد','الإنشاء غير متاح حاليًا']]
for i,t in enumerate(tools):t['ar']={'title':labels[i],'description':copy[t['description']],'bullets':bullets[i],'cta':'استكشف الأداة' if i>1 else copy[t['cta']]}
copy_path.write_text(json.dumps(copy,ensure_ascii=False,indent=2)+'\n');(base/'src/features/public-pages/tool-catalog.json').write_text(json.dumps(tools,ensure_ascii=False,indent=2)+'\n');(base/'reference/teachpad/public-port/tool-catalog-source.json').write_text(json.dumps({'source':str(source.relative_to(base)),'sha256':hashlib.sha256(source.read_bytes()).hexdigest()},indent=2)+'\n')
print('Original tool definitions:',len(tools))
