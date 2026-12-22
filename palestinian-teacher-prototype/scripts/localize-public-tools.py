"""Author Palestinian public-tool copy; never advertise unimplemented source capabilities."""
import json,re
from pathlib import Path
root=Path(__file__).resolve().parents[1];p=root/'src/features/public-pages/copy-ar.json';copy=json.loads(p.read_text());inventory=json.loads((root/'reference/teachpad/public-port/copy-inventory.json').read_text())
names={'lesson-plan-generator':'تحضير الدروس','worksheet-generator':'أوراق العمل','presentation-generator':'العروض التعليمية','notes-generator':'ملخصات الدروس','classroom-activity-generator':'الأنشطة الصفية'}
phrases={
'lesson plan':'تحضير الدرس','worksheet':'ورقة العمل','presentation':'العرض التعليمي','notes':'ملخص الدرس','activity':'النشاط الصفي','classroom activities':'الأنشطة الصفية','question paper':'الاختبار','MCQ':'الاختيار من متعدد','PPT':'العرض التعليمي',
'5E lesson plan':'تحضير وفق دورة التعلم الخماسية','Micro teaching lesson plan':'تحضير للتدريس المصغر','Daily lesson plan for teachers':'تحضير الحصص اليومية','Lesson plan template':'قالب تحضير الدرس','Lesson plan PDF':'تحضير الدرس بصيغة PDF',
'Chapter summary':'ملخص الدرس','Chapter summary presentation':'عرض موجز للدرس','Chapter-wise notes':'ملخصات حسب الدرس','Revision notes':'ملخص المراجعة','Short notes':'ملخص قصير','Key points':'النقاط الرئيسة','Important questions':'أسئلة مهمة','Definition notes':'المصطلحات والتعريفات',
'Worksheet with answers':'ورقة عمل مع الإجابات','Printable worksheet':'ورقة عمل قابلة للطباعة','Homework worksheet':'ورقة واجب','Revision worksheet':'ورقة مراجعة','MCQ worksheet':'ورقة اختيار من متعدد','Fill in the blanks worksheet':'ورقة إكمال الفراغات','Classroom worksheet':'ورقة للتدريب الصفي',
'Warm-up activity':'نشاط تمهيدي','Exit ticket':'بطاقة خروج','Group activity':'نشاط جماعي','Hands-on activity':'نشاط عملي','Discussion activity':'نشاط نقاش','Think-pair-share activity':'فكّر وزاوج وشارك','Role-play activity':'نشاط لعب أدوار','Classroom game':'لعبة صفية','Student engagement activity':'نشاط لمشاركة الطلبة',
'Revision presentation':'عرض للمراجعة','Quiz presentation':'عرض للتقويم','Classroom PPT':'عرض صفي','Editable PPT':'عرض قابل للتعديل','Teaching presentation':'عرض لشرح الدرس','AI PPT':'عرض بالذكاء الاصطناعي','PPT generator for teachers':'العروض التعليمية للمعلم','Classroom presentation maker':'تصور لأداة العروض الصفية','Presentation with speaker notes':'عرض مع ملاحظات للمعلم',
'Textbook summary':'ملخص من الكتاب','Notes with important questions':'ملخص وأسئلة مهمة','Student notes':'ملخص للطالب','Teaching notes':'ملاحظات للمعلم','Classroom activities for teachers':'أفكار أنشطة للمعلم','Activity ideas for teachers':'أفكار الأنشطة الصفية','Lesson activity':'نشاط مرتبط بالدرس',
}
short={
'Choose the Right':'اختر ما يناسب درسك من','Choose':'اختيار','Example':'مثال على','Output':'المخرجات','Type':'نوع','Format':'بنية',
}
def doc(s):
 l=s.lower()
 for word,name in [('worksheet','ورقة العمل'),('lesson plan','تحضير الدرس'),('presentation','العرض التعليمي'),('slide','العرض التعليمي'),('notes','ملخص الدرس'),('activity','النشاط الصفي'),('activities','النشاط الصفي')]:
  if word in l:return name
 return None
ledger=[];unresolved=[]
for page,name in names.items():
 available=page in ['lesson-plan-generator','worksheet-generator']
 for s in inventory[page]:
  if s in copy or re.fullmatch(r'[\d\s.,/×+%₹–—:()\-]+',s):continue
  l=s.lower();target=doc(s) or name;value=None;reason='Palestinian tool copy'
  plain=re.sub(r' generator$','',s,flags=re.I)
  exact=next((v for k,v in phrases.items() if k.lower()==plain.lower()),None)
  if exact:value=exact
  elif re.fullmatch(r'(Science|Maths|English|Hindi|NCERT|JKBOSE) (?:activity|notes|presentation|worksheet) generator',s):
   subject=s.split()[0];subject={'Science':'العلوم','Maths':'الرياضيات','English':'اللغة الإنجليزية','Hindi':'اللغة العربية','NCERT':'المنهاج الفلسطيني','JKBOSE':'المنهاج الفلسطيني'}[subject];value=target+' · '+subject
  elif s.startswith('AI ') and ('Generator' in s or 'generator' in s):value=name+(' للمعلم' if 'Teachers' in s else '')+(' · قيد الإعداد' if not available else '')
  elif re.match(r'^(Create|Generate|Download|View|Explore) (Your )?(Lesson Plan|Worksheet|Presentation|Notes|Activity)( Free| PDF| Example)?$',s):
   verb='شاهد مثالًا' if s.startswith('View') else 'استكشف الأداة' if not available else 'أنشئ '+target if not s.startswith('Download') else 'الطباعة بصيغة PDF';value=verb
  elif s.startswith('Example '):value='مثال توضيحي على '+target
  elif s.startswith('Create ') and 'from Textbook Chapters' in s:value=name+' من دروس الكتاب'
  elif s.startswith('What TeachPad Can Include'):value='ما الذي يمكن أن يتضمنه '+target+'؟'
  elif s.startswith('Choose the Right '):value='اختر البنية المناسبة لدرسك'
  elif s.startswith('How TeachPad Creates'):value='من الكتاب إلى '+target
  elif s.startswith('Download, Edit, and Save'):value='مراجعة '+target+' وحفظه وطباعته'
  elif s.startswith('Popular '):value='أفكار '+name+' للمعلم'
  elif s.startswith('Explore More '):value='المزيد من موارد '+name
  elif s.startswith('Support your '):value='موارد تعليمية تدعم درسك'
  elif s.endswith('?'):
   if s.startswith('Can I download'):value='هل يمكن تنزيل '+target+'؟'
   elif s.startswith(('Can I customize','Can I edit')):value='هل يمكن تعديل '+target+'؟'
   elif 'Hindi' in s:value='هل تتوفر الأداة باللغة العربية؟'
   elif s.startswith('Is TeachPad a free'):value='هل تتوفر هذه الأداة مجانًا؟'
   elif 'NCERT' in s or 'curriculum boards' in s or 'grounded' in s:value='هل تعتمد الأداة على المنهاج الفلسطيني؟'
   elif s.startswith('What details'):value='ما التفاصيل المطلوبة للبدء؟'
   elif s.startswith('What types') or s.startswith('What notes formats'):value='ما أنواع '+target+' المقترحة؟'
   elif s.startswith('What topics'):value='ما موضوعات العروض المقترحة؟'
   elif s.startswith('How does TeachPad'):value='كيف يرتبط '+target+' بدرس الكتاب؟'
   elif s.startswith('Can TeachPad'):value='كيف يمكن أن يدعم '+target+' الحصة؟'
   elif s.startswith('Does it support'):value='هل يمكن تضمين أسئلة التقويم؟'
  elif s.startswith(('Yes','If PDF','If export','No.')):
   if not available:value='الأداة قيد الإعداد حاليًا. الصفحة تعرض تصورًا للمحتوى؛ لا يتوفر إنشاء أو تنزيل لهذا النوع بعد.'
   elif '5E' in s:value='يمكنك مراجعة بنية التحضير وتعديلها بما يناسب أهداف الحصة. لا يُفترض دعم قالب خاص قبل ظهوره ضمن إعدادات الأداة.'
   elif 'Hindi' in s:value='صُممت النسخة الفلسطينية لتقديم المحتوى العربي وفق الدرس المحدد وإعدادات الأداة.'
   elif 'NCERT' in s or 'JKBOSE' in s:value='يعتمد مساند على الكتب والمواد الموجودة في الفهرس الفلسطيني، مع التحقق من جاهزية المصدر قبل الإنشاء.'
   elif 'PDF' in s or 'print' in l:value='يمكن مراجعة المستند وتعديله ثم استخدام عرض الطباعة وحفظ نسخة PDF من الأدوات المتاحة في حسابك.'
   elif 'answer' in l:value='تظهر الإجابات للمعلم في نسخته. راجعها قبل اعتماد المورد واستخدامه مع الطلبة.'
   else:value='تتوفر أدوات تحضير الدرس وورقة العمل والاختبار وفق مصادر الكتاب الجاهزة. راجع الإعدادات والمخرجات قبل اعتمادها.'
  elif s.startswith('Select ') or s.startswith('Teachers usually need'):value='اختر الصف والمادة والكتاب والدرس، ثم حدّد الإعدادات التي تعرضها الأداة.'
  elif s.startswith('Choose ') or s.startswith('Enter '):value='حدّد ما يناسب الحصة من الإعدادات والتفضيلات المتاحة.'
  elif s.startswith('Generate structured'):value='إعداد '+target+' بصورة منظمة'
  elif s.startswith('Generate a structured'):value='إنشاء '+target+' من الدرس'
  elif s.startswith('Review '):value='راجع '+target+'، وعدّل الصياغة والأمثلة والتعليمات لتناسب طلبتك.'
  elif s.startswith('These tools support'):value='استخدم الموارد المرتبطة بما يخدم أهداف الدرس. تبقى الأدوات غير المكتملة معروضة كتصورات فقط.'
  elif s.startswith('Useful for ') or s.startswith('It helps '):value='للمعلم الذي يريد تنظيم التحضير وربط موارده بما يدرّسه فعليًا.'
  elif s.startswith('Teachers can generate'):value='يعرض التصور صيغًا متنوعة للمراجعة والشرح والتقويم. الأداة نفسها غير متاحة للإنشاء بعد.'
  elif s.startswith('Explore '):value='استكشف البنى والأمثلة المقترحة، واختر ما يناسب أهداف الحصة والمحتوى الذي تدرّسه.'
  elif s.startswith('A ') or s.startswith('An '):
   if 'exit ticket' in l:value='بطاقة الخروج مهمة قصيرة في نهاية الحصة تساعد على معرفة ما فهمه الطلبة وما يحتاج متابعة.'
   elif 'generator is a tool' in l:value='أداة لتنظيم '+target+' حول أهداف الدرس ومحتواه، مع بقاء المراجعة والحكم التربوي للمعلم.'
   else:value='تنظيم واضح للمفاهيم والأسئلة والأمثلة يساعد المعلم على الشرح ومراجعة فهم الطلبة.'
  elif s.startswith('TeachPad ') or s.startswith('Use your ') or len(s)>150:
   if not available:value='هذا تصور لأداة '+name+' من دروس المنهاج الفلسطيني. الإنشاء غير متاح بعد؛ يمكنك الآن استخدام تحضير الدروس وأوراق العمل والاختبارات.'
   elif 'answer' in l:value='أعدّ أسئلة من الدرس مع إجابات للمعلم. راجع صحة المحتوى وتوزيع العلامات قبل مشاركة نسخة الطالب.'
   elif any(k in l for k in ['save','download','export']):value='راجع المستند وعدّل ما تحتاجه، واحفظه في أعمالك. بعد اعتماده يمكنك طباعته أو حفظ نسخة PDF من عرض الطباعة.'
   else:value='ابدأ من الصف والمادة والكتاب والدرس في الفهرس الفلسطيني. يتحقق مساند من جاهزية المصدر، ثم يُعدّ موردًا قابلًا للمراجعة والتعديل.'
  elif any(s.startswith(v) for v in ['Create ','Generate ','Prepare ','Add ','Turn ','Help ','Check ','Combine ','Match ','Summarize ','Explain ']):
   if 'answer' in l:value='أسئلة وإجابات يراجعها المعلم قبل الاستخدام.'
   elif 'question' in l or 'MCQ' in s:value='أسئلة وتقويم يرتبطان بمفاهيم الدرس.'
   elif 'definition' in l or 'formula' in l:value='مفاهيم وتعريفات ونقاط رئيسة من الدرس.'
   elif 'slide' in l or 'presentation' in l:value='تصور لشرائح منظمة وأمثلة للشرح. الأداة قيد الإعداد.'
   elif 'activity' in l or 'activities' in l or 'engagement' in l:value='أفكار للأنشطة والمناقشة مرتبطة بأهداف الحصة.'
   elif 'notes' in l:value='تصور لملخصات وملاحظات تدعم مراجعة الدرس.'
   elif 'worksheet' in l:value='أوراق عمل للتدريب والمراجعة والواجبات من الدرس.'
   elif 'lesson' in l:value='تحضير منظم من الدرس، يراجعه المعلم ويعدّله.'
  elif s.startswith('Start with your textbook.'):value='ابدأ من كتابك وجهّز درسك اليوم.'
  elif any(k in l for k in ['instructions','tasks','prompts','concepts','formulas','terms','outcomes','materials','steps','points','questions','summaries']):
   value='أهداف ومفاهيم وخطوات واضحة ترتبط بالدرس وتدعم الشرح والتقويم.'
  if value:copy[s]=value;ledger.append({'source':s,'arabic':value,'reason':reason})
  else:unresolved.append(s)
p.write_text(json.dumps(copy,ensure_ascii=False,indent=2)+'\n');(root/'reference/teachpad/public-port/editorial-copy.json').write_text(json.dumps(ledger,ensure_ascii=False,indent=2)+'\n');Path('/tmp/unresolved-public-tools.json').write_text(json.dumps(sorted(set(unresolved)),ensure_ascii=False,indent=1));print('Unresolved',len(set(unresolved)))
