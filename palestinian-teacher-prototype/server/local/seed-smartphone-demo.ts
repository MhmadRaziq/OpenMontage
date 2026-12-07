import { createHash } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { demoTeacherCatalog, demoTeacherId } from './demo-catalog.ts';
import { openProfileDb, readTeacherCatalog, scopeKey } from './profile-db.ts';
import { visualArtifactStore, visualDbPath } from './visual-artifacts.ts';
import { teacherPreferenceStore } from './teacher-preferences.ts';
import { sectionTypes } from '../../src/lib/generation-contract.ts';
import type { Artifact, Question } from '../../src/types.ts';
import { makeCurriculumRepository } from '../../src/data/teacher-curriculum.ts';

const uuid=(value:string)=>{const x=createHash('sha256').update(value).digest('hex');return `${x.slice(0,8)}-${x.slice(8,12)}-4${x.slice(13,16)}-a${x.slice(17,20)}-${x.slice(20,32)}`;};
export function seedSmartphoneDemo(path:string, options:{examples?:boolean}={}) {
 const catalog=demoTeacherCatalog(readTeacherCatalog()),repo=makeCurriculumRepository(catalog.tree);
 const db=openProfileDb(path);
 try {
  db.ensureUser(demoTeacherId);
  db.replaceProfile({id:demoTeacherId},{role:'school_teacher',school:'',step:4,completed:true,resource:'books',teachingPairs:[catalog.pair,catalog.practical.pair]},catalog.tree);
  db.selectScope({id:demoTeacherId},scopeKey(catalog.coordinates.gradeId,catalog.coordinates.branchId,catalog.coordinates.specializationId));
 } finally {db.close();}
 const profileDb=new DatabaseSync(path);
 try{profileDb.prepare("UPDATE teacher_profiles SET display_name='أحمد' WHERE user_id=? AND display_name='معلم 1'").run(demoTeacherId);}finally{profileDb.close();}
 if(options.examples===false)return {owner:demoTeacherId,pair:catalog.pair,book:catalog.row.bookEditionId,semester:'annual',documents:0,preferences:0};
 const store=visualArtifactStore(visualDbPath(path));
 const existing=new Set(store.list(demoTeacherId).map(a=>a.id));
 const inserted=new Set<string>();
 const core=catalog.outline.find(u=>u.pageStart===63)!;
 const android=catalog.outline.find(u=>u.pageStart===148)!;
 if(core.lessons.length<4||!android.lessons.length)throw Error('demo_outline_incomplete');
 const activities:[string,string,number][][]=[
  [['ما نوع اسم المقيم في Kotlin؟','String',78],['لماذا نستخدم Double لدرجة85.5؟','لتمثيل درجة ذات جزء عشري.',78],['ما متوسط82.5 و77.5 و80؟','80.0',88],['ما الفرق بين print وprintln؟','println ينهي السطر، وprint يبقى فيه.',83]],
  [['ما الشرط الصحيح لدرجة ضمن0 إلى100؟','score >= 0 && score <= 100',95],['درجة101: هل تقبل إذا كانت العتبة80؟','لا؛ خارج المجال الصحيح.',100],['متى نزيد عداد الدرجات الصحيحة؟','بعد تحقق صلاحية الدرجة فقط.',107],['لماذا لا نحسب متوسط قائمة فارغة؟','لأن ذلك يتطلب القسمة على صفر؛ نفحص العدد أولا.',111]],
  [['ما الفرق بين الصنف والكائن؟','الصنف قالب والكائن بطاقة محددة بقيمها.',120],['اذكر حقول بطاقة تقييم مترابطة.','الاسم والمهمة والدرجة والتعليق.',121],['ما دور الباني؟','تهيئة قيم الكائن عند إنشائه.',124],['هل تغيير تعليق بطاقة يغير بطاقة مستقلة أخرى؟','لا؛ لكل كائن خصائصه.',123]],
  [['ما دور open في أصل البطاقة؟','السماح بالوراثة.',132],['ما الفرق بين override وoverload؟','override لسلوك موروث؛ overload بمعاملات مختلفة للاسم نفسه.',137],['هل private يشفر السجل؟','لا؛ ينظم الوصول في الكود.',139],['هل نحتاج صنفا لكل مقيم؟','لا؛ يمكن إنشاء كائنات متعددة من صنف واحد.',130]],
 ];
 const now=Date.now();
 for(let index=0;index<5;index++){
  const id=uuid('smartphone-human-evaluation-demo-v1-'+index);if(existing.has(id))continue;
  const type=index<3?'worksheet':index===3?'exam':'lesson_plan';
  const unit=index===4?android:core,lesson=index===4?android.lessons.find(l=>l.pageStart===183)!:core.lessons[index];
  if(!lesson)throw Error('demo_lesson_not_in_catalog');
  const selection={...catalog.coordinates,unitId:unit.id,lessonId:lesson.id};
  const snapshot=repo.resolve(selection).snapshot!;
  const questions:Question[]=index===4?[]:activities[index].slice(0,index===3?4:3).map(([prompt,answer,page],q)=>({id:`q${q+1}`,type:'short',prompt,answer,options:[],marks:1,rubric:'علامة للإجابة الصحيحة أو صياغة مكافئة.',sources:[{page,printedPage:page-4}],sourceLessonId:lesson.id}));
  const sectionText=['أن يقرأ الطالب حقول التقييم ويحسب القرار ويشرح حدود حفظ الجلسة.','مشروع Views المجهز ونسخة Week15 وكتاب التطبيقات.','استرجاع مثال سناء للمهمة501 والدرجات79 و80 و101.','اربط الحقول واحسب القرار دون إضافة للسجل، ثم نفذ حفظا مقصودا.','يعرض المعلم فصل حدث الحساب عن حدث الحفظ ويفحص القيم الحالية.','يختبر الطلبة القرار والعدد ويشرح كل طالب نتيجة بنفسه.','احسب80 مرتين؛ احفظ مرة؛ غير الدرجة101 وحاول الحفظ.','القرارات: مراجعة/مقبول/غير صالح. العدد لا يزيد بالحساب أو حفظ101.','وثق قيود النص غير الرقمي والحفظ المؤقت في الذاكرة.'];
  const title=index===4?'مثال تحضير — ربط نموذج Human Evaluation':index===3?'مثال اختبار — سجل Human Evaluation':`مثال ورقة عمل — Human Evaluation — ${lesson.title}`;
  const artifact:Artifact={id,type,createdAt:new Date(now-(5-index)*86400000).toISOString(),updatedAt:new Date(now-(5-index)*86400000).toISOString(),saved:true,
   title,instructions:'مثال تجريبي محلي من خطة Human Evaluation؛ يحتاج مراجعة المعلم، وليس توليدا فعليا أو محتوى معتمدا.',schoolName:'',questions,
   sections:index===4?sectionTypes.map((role,i)=>({id:role,type:role,title:['الأهداف','المواد','التهيئة','النشاط الرئيسي','دور المعلم','دور الطلبة','التطبيق','التقويم','الواجب'][i],text:sectionText[i],...(['introduction','main_activity','practice','assessment'].includes(role)?{minutes:({introduction:10,main_activity:35,practice:30,assessment:15} as Record<string,number>)[role]}:{})})):[],
   duration:index===4?90:30,target:questions.length,difficulty:'متوازن',approach:'تعلم نشط',
   scope:{gradeId:snapshot.grade.id,gradeLabel:snapshot.grade.label,subjectId:snapshot.subject.id,subjectLabel:snapshot.subject.label,semesterId:'0',semesterLabel:snapshot.semester.label,unitIds:[unit.id],unitLabels:[unit.title],lessonIds:[lesson.id],lessonLabels:[lesson.title],bookEdition:catalog.row.bookEditionId,sourceLabel:catalog.book.title},
   curriculumSnapshot:snapshot,generationMeta:{mode:'mock',provider:'offline-demo-seed',artifactState:'DRAFT',reviewStatus:'HUMAN_REVIEW_REQUIRED',generatedAt:new Date(now).toISOString(),sourceLessonIds:[lesson.id],sourceEditionIds:[catalog.row.bookEditionId]}};
  inserted.add(id);
  store.record({requestId:'demo-seed-'+id,teacherId:demoTeacherId,task:type,bookEditionId:catalog.row.bookEditionId,lessonIds:[lesson.id],pageCount:0,groundingMode:'OFFLINE_DEMO_NOT_GROUNDED',provider:'offline-demo-seed',model:'none',requestedAt:artifact.createdAt,durationMs:0,status:'DEMO_SEEDED',modelCalls:0},artifact);
  const edited=structuredClone(artifact);edited.difficulty='سهل';
  if(index<3){const [prompt,answer,page]=activities[index][3];edited.questions.push({id:'q4',type:'short',prompt,answer,options:[],marks:1,rubric:'علامة للإجابة الصحيحة أو صياغة مكافئة.',sources:[{page,printedPage:page-4}],sourceLessonId:lesson.id});edited.target=4;}
  store.historyAction(demoTeacherId,id,{action:'save',expectedVersion:1,artifact:edited});
  store.historyAction(demoTeacherId,id,{action:'finalize',expectedVersion:2,artifact:edited});
 }
 // Simulated review dates remain clearly marked offline-demo data, not real human approvals.
 const historyDb=new DatabaseSync(visualDbPath(path));
 try{for(const a of store.list(demoTeacherId).filter(a=>inserted.has(a.id)))historyDb.prepare('UPDATE document_versions SET created_at=? WHERE owner=? AND artifact_id=?').run(a.createdAt,demoTeacherId,a.id);}finally{historyDb.close();}
 const memory=teacherPreferenceStore(visualDbPath(path),{allowDemoExamples:true}).sync(demoTeacherId);
 return {owner:demoTeacherId,pair:catalog.pair,book:catalog.row.bookEditionId,semester:'annual',documents:store.list(demoTeacherId).filter(a=>a.generationMeta?.provider==='offline-demo-seed').length,preferences:memory.filter(p=>p.active).length};
}
