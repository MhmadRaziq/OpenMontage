import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {DatabaseSync} from 'node:sqlite';
import {applyQuickEdit,printReadiness,isPrintReady,recheckEditedDocument,QuickEditError,quickContext,type QuickCommand,type PrintApproval} from '../src/lib/quick-edit.ts';
import {qualityFingerprint} from '../src/lib/generation-quality.ts';
import {initialState} from '../src/lib/storage.ts';
import {sectionTypes,timedSections} from '../src/lib/generation-contract.ts';
import {appendVersion,createHistory,canonical} from '../src/lib/document-history.ts';
import {visualArtifactStore} from '../server/local/visual-artifacts.ts';
import type {Artifact,Question} from '../src/types.ts';
import type {GroundingPack} from '../src/assessment-generation/compiler/compilerTypes.ts';
import {persistedV21WorksheetArtifact} from '../src/document-engine/persisted-v21-artifact.ts';
import {adaptArtifactToAssessmentDocument} from '../src/document-engine/adapter.ts';
import {renderAssessmentDocument} from '../src/document-engine/renderer.ts';
import {demoAssessmentProfile} from '../src/document-engine/fixtures.ts';

function specimen(type:Artifact['type']='worksheet'){
 const a=structuredClone(initialState().artifacts[0]);a.id=crypto.randomUUID();a.type=type;a.sections=[];a.scope.lessonIds=['lesson-test'];a.scope.bookEdition='edition-test';a.target=4;a.duration=45;a.difficulty='متوازن';
 a.questions=a.questions.slice(0,2).map((q,i)=>({...q,id:'q'+i,type:'short',questionType:'short_answer',expression:undefined,options:[],marks:2,prompt:i?'صف أداة الفحص المستخدمة.':'اشرح وظيفة العدسة في الجهاز بالتفصيل المطلوب.',answer:'تكبر العدسة الصورة',rubric:'علامتان للإجابة الصحيحة',sourceLessonId:'lesson-test',sourceEvidence:['lesson-test:concept:lens'],answerEvidence:['lesson-test:concept:lens'],sources:[{page:8}],items:undefined}));
 a.generationMeta={mode:'real',provider:'offline-test',generatedAt:a.createdAt,sourceLessonIds:['lesson-test'],sourceEditionIds:['edition-test']};
 const pack:GroundingPack={lessonId:'lesson-test',lessonTitle:'درس تجريبي',physicalPages:[8],concepts:[{id:'lens',label:'العدسة',explanation:'تكبر العدسة الصورة.',sourcePages:[8]}],facts:[],definitions:[],relationships:[],scientificNotation:[],tables:[],figures:[],learningObjectivesSuggested:[],questionOpportunities:[]};
 return{a,base:{packs:[pack],allowedPages:[8]}};
}
const cmd=(a:Artifact,operation:QuickCommand['operation'],extra:Partial<QuickCommand>={}):QuickCommand=>({baseFingerprint:qualityFingerprint(a),operation,targetId:a.questions[0]?.id??a.sections[0]?.id,...extra});
const content=(q:Question,prompt:string)=>({prompt,answer:q.answer,rubric:q.rubric,options:q.options,type:q.type,answersReviewed:true});
const approval=(a:Artifact):PrintApproval=>({baseFingerprint:qualityFingerprint(a),answersReviewed:true,groundingReviewed:true,warningsReviewed:true,layout:{fingerprint:qualityFingerprint(a),overflowCount:0,measured:true}});

test('easier/harder/shorten/replace require a real scoped text edit and preserve siblings, source identity and provider provenance',()=>{
 for(const [operation,prompt]of [['easier','ما وظيفة العدسة؟'],['harder','فسر دور العدسة واربطه بملاحظة العينة.'],['shorten','اشرح وظيفة العدسة.'],['replace','اذكر استخدام العدسة في فحص العينة.']] as const){
  const {a,base}=specimen();const original=canonical(a),sibling=structuredClone(a.questions[1]);
  const b=applyQuickEdit(a,cmd(a,operation,content(a.questions[0],prompt)),base);
  assert.equal(canonical(a),original);assert.deepEqual(b.questions[1],sibling);assert.deepEqual(b.questions[0].sourceEvidence,a.questions[0].sourceEvidence);
  assert.equal(b.generationMeta!.provider,'offline-test');assert.equal(b.generationMeta!.quality!.contentFingerprint,qualityFingerprint(b));
  if(operation==='easier')assert.equal(b.questions[0].difficulty,'سهل');if(operation==='harder')assert.equal(b.questions[0].difficulty,'متقدم');assert.equal(b.difficulty,a.difficulty);
  assert.throws(()=>applyQuickEdit(a,cmd(a,operation,content(a.questions[0],a.questions[0].prompt)),base),QuickEditError);
 }
});
test('add/remove/marks adjust only requested items, explicit totals and references; new questions inherit trusted source context',()=>{
 const {a,base}=specimen();const before=structuredClone(a.questions);
 const added=applyQuickEdit(a,cmd(a,'add',{...content(a.questions[0],'ما الغرض من تكبير الصورة؟'),marks:3,sourceQuestionId:'q0'}),base);
 assert.equal(added.questions.length,3);assert.equal(added.target,7);assert.deepEqual(added.questions[0],before[0]);assert.deepEqual(added.questions[2],before[1]);
 assert.deepEqual(added.questions[1].sourceEvidence,a.questions[0].sourceEvidence);
 const marked=applyQuickEdit(added,cmd(added,'marks',{targetId:added.questions[1].id,marks:4}),base);assert.equal(marked.target,8);assert.equal(marked.creationConfig!.target,8);
 const removed=applyQuickEdit(marked,cmd(marked,'remove',{targetId:marked.questions[1].id}),base);assert.equal(removed.target,4);assert.deepEqual(removed.questions,a.questions);
});
test('change type requires a consistent answer key/options and keeps one target identity',()=>{
 const {a,base}=specimen();assert.throws(()=>applyQuickEdit(a,cmd(a,'change_type',{...content(a.questions[0],a.questions[0].prompt),type:'mcq',options:['أ','ب','ج','د']}),base));
 const b=applyQuickEdit(a,cmd(a,'change_type',{...content(a.questions[0],a.questions[0].prompt),type:'mcq',options:[a.questions[0].answer,'تصغر الصورة','تخفي الصورة','تحرك العينة']}),base);
 assert.equal(b.questions[0].type,'mcq');assert.equal(b.questions[0].questionType,'mcq');assert.deepEqual(b.questions[1],a.questions[1]);
});
test('nested Worksheet V2.1 items retain their structure, update marks and render; whole-wrapper rewrites are refused',()=>{
 const a=structuredClone(persistedV21WorksheetArtifact) as Artifact;const q=a.questions.find(q=>q.items?.length)!;assert.ok(q);
 const part=q.items![0];const before=structuredClone(a.questions.filter(x=>x.id!==q.id));
 const b=applyQuickEdit(a,cmd(a,'marks',{targetId:q.id,itemId:part.id,marks:part.marks+1}));
 assert.equal(b.questions.find(x=>x.id===q.id)!.marks,q.marks+1);assert.deepEqual(b.questions.filter(x=>x.id!==q.id),before);
 assert.throws(()=>applyQuickEdit(a,cmd(a,'replace',{targetId:q.id,...content(q,'سؤال بديل')})),/select_nested_item/);
 const html=renderAssessmentDocument(adaptArtifactToAssessmentDocument(b,{template:'worksheet'}),'STUDENT',demoAssessmentProfile);assert.match(html,/نشاط/u);
});
test('monthly-exam grouping and question IDs survive an explicit scoped edit and print rendering',()=>{
 const {a,base}=specimen('exam');a.generationMeta!.assessmentEngine={compilerVersion:'test',qualityValidatorVersion:'test',responseSchemaVersion:'test',adapterVersion:'test',documentType:'monthly_exam',blueprintSections:1,validationStatus:'PASS',validationStage:'quality',warnings:[]};
 a.sections=[{id:'major1',type:'worksheet',title:'السؤال الأول',text:'',questionIds:['q0','q1']}];a.questions.forEach(q=>q.activitySectionId='major1');
 const b=applyQuickEdit(a,cmd(a,'marks',{marks:3}),base);assert.deepEqual(b.sections,a.sections);assert.equal(b.generationMeta!.assessmentEngine?.documentType,'monthly_exam');
 const html=renderAssessmentDocument(adaptArtifactToAssessmentDocument(b,{template:'monthly_exam'}),'TEACHER',demoAssessmentProfile);assert.match(html,/اختبار شهري/u);
});
test('lesson-plan shortening/difficulty/time edits stay section-scoped and recheck total duration',()=>{
 const {a,base}=specimen('lesson_plan');a.questions=[];a.sections=sectionTypes.map((type,i)=>({id:'s'+i,type,title:'عنوان قسم',text:'توجيه تعليمي مفصل عن العدسة واستخدامها في فحص العينة.',minutes:timedSections.includes(type)?(type==='main_activity'?30:5):undefined,sourceEvidence:['lesson-test:concept:lens'],sources:[{page:8}]}));
 const b=applyQuickEdit(a,cmd(a,'shorten',{targetId:'s3',prompt:'ناقش وظيفة العدسة.'}),base);assert.deepEqual(b.sections.filter(s=>s.id!=='s3'),a.sections.filter(s=>s.id!=='s3'));
 const c=applyQuickEdit(b,cmd(b,'marks',{targetId:'s3',minutes:35}),base);assert.equal(c.duration,50);assert.equal(c.generationMeta!.quality!.status==='BLOCKED',false);
 const ready=printReadiness(c,approval(c),base);assert.ok(isPrintReady(ready));
});
test('ready-to-print blocks wrong marks, answer keys, unknown evidence, stale fingerprints, unread warnings and overflow',()=>{
 const {a,base}=specimen();assert.ok(isPrintReady(printReadiness(a,approval(a),base)));
 const tamper=[(b:Artifact)=>{b.target=99;},(b:Artifact)=>{b.questions[0].answer='';},(b:Artifact)=>{b.questions[0].answerEvidence=['forged'];},(b:Artifact)=>{b.questions[1].prompt=b.questions[0].prompt;}];
 for(const change of tamper){const b=structuredClone(a);change(b);assert.throws(()=>printReadiness(b,approval(b),base),QuickEditError);}
 assert.throws(()=>printReadiness(a,{...approval(a),warningsReviewed:false},base));
 assert.throws(()=>printReadiness(a,{...approval(a),layout:{...approval(a).layout,overflowCount:1}},base));
 assert.throws(()=>printReadiness(a,{...approval(a),baseFingerprint:'stale'},base));
 assert.throws(()=>printReadiness(a,approval(a)),/grounding_pack_unavailable/);
 assert.throws(()=>printReadiness(a,{...approval(a),answersReviewed:'yes' as unknown as boolean},base));
});
test('ready state is exact-version scoped; print modes are meaningful edits and explicit choices are preserved',()=>{
 const {a,base}=specimen();const ready=printReadiness(a,approval(a),base);assert.ok(isPrintReady(ready));
 const twice=printReadiness(ready,approval(ready),base);assert.equal(twice.printReadiness?.checkedAt,ready.printReadiness?.checkedAt);
 const b=applyQuickEdit(ready,cmd(ready,'print_mode',{answerMode:'separate'}),base);assert.equal(b.printSettings?.answerMode,'separate');assert.ok(!isPrintReady(b));
 assert.deepEqual([...quickContext(b).explicitFields!].sort(),['rows','target','difficulty','duration','approach','instructions','lessonIds'].sort());
 assert.throws(()=>applyQuickEdit(b,cmd(b,'print_mode',{answerMode:'separate'})),/quick_edit_unchanged/);
});
test('SQLite quick saves create meaningful versions, preserve originals, restore/undo, reject races and isolate owners',t=>{
 const dir=mkdtempSync(join(tmpdir(),'quick-history-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));const path=join(dir,'store.sqlite');const store=visualArtifactStore(path);
 const {a}=specimen();a.generationMeta!.mode='mock';const frozen=JSON.stringify(a);
 store.record({requestId:'mock-quick',teacherId:'owner-a',task:a.type,bookEditionId:a.scope.bookEdition,lessonIds:a.scope.lessonIds,pageCount:1,groundingMode:'VISUAL_ONLY',provider:'offline-test',model:'offline-test',requestedAt:a.createdAt,durationMs:0,status:'completed',modelCalls:0},a);
 const first=store.historyAction('owner-a',a.id,{action:'save',expectedVersion:1,quick:cmd(a,'marks',{marks:3})})!;assert.equal(first.history.versions.length,2);
 const second=store.historyAction('owner-a',a.id,{action:'save',expectedVersion:2,quick:cmd(first.artifact,'remove',{targetId:'q1'})})!;assert.equal(second.history.versions.length,3);
 const restored=store.historyAction('owner-a',a.id,{action:'restore',expectedVersion:3,version:2})!;assert.equal(restored.artifact.questions.length,2);assert.equal(restored.history.versions[3].kind,'RESTORED');
 assert.equal(store.history('owner-b',a.id),undefined);assert.equal(store.historyAction('owner-b',a.id,{action:'save',expectedVersion:4,quick:cmd(restored.artifact,'remove')}),undefined);
 assert.throws(()=>store.historyAction('owner-a',a.id,{action:'save',expectedVersion:4,quick:cmd(a,'remove')}),/quick_edit_conflict/);
 assert.throws(()=>store.historyAction('owner-a',a.id,{action:'save',expectedVersion:1,quick:cmd(restored.artifact,'remove')}),/document_history_conflict/);
 assert.equal(visualArtifactStore(path).history('owner-a',a.id)!.versions.length,4);
 const db=new DatabaseSync(path,{readOnly:true});assert.equal(db.prepare('SELECT original FROM visual_artifacts WHERE id=?').get(a.id)?.original,frozen);db.close();
});
test('quick edits never silently mutate preference memory and every meaningful command retains audit/quality in history',()=>{
 const {a,base}=specimen();const memory={active:true,value:'سهل'},saved=canonical(memory);
 const b=applyQuickEdit(a,cmd(a,'harder',content(a.questions[0],'فسر دور العدسة في دقة فحص العينة.')),base);
 assert.equal(canonical(memory),saved);assert.equal(b.questions[0].difficulty,'متقدم');assert.equal(b.difficulty,a.difficulty);assert.equal(b.lastQuickEdit?.explicitTeacherAction,true);
 const h=appendVersion(createHistory(a),b,'EDITED');assert.equal(h.versions[1].snapshot.generationMeta!.quality!.contentFingerprint,qualityFingerprint(b));assert.notEqual(h.versions[1].snapshot.generationMeta!.quality!.status,'NEEDS_RECHECK');
});

test('real source-backed print finalization persists once, preserves source approvals and invalidates readiness after a later draft edit',t=>{
 const dir=mkdtempSync(join(tmpdir(),'quick-ready-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));const path=join(dir,'store.sqlite'),store=visualArtifactStore(path);
 const {a,base}=specimen();store.record({requestId:'print-test',teacherId:'owner',task:a.type,bookEditionId:a.scope.bookEdition,lessonIds:a.scope.lessonIds,pageCount:1,groundingMode:'VISUAL_ONLY',provider:'offline-test',model:'offline-test',requestedAt:a.createdAt,durationMs:0,status:'completed',modelCalls:0},a);
 const db=new DatabaseSync(path);db.exec('CREATE TABLE lesson_grounding_cache(cache_key TEXT PRIMARY KEY,status TEXT,payload TEXT)');
 db.prepare('INSERT INTO lesson_grounding_cache VALUES(?,?,?)').run('source-pack','VALID',JSON.stringify({...base.packs[0],key:'source-pack',bookEditionId:'edition-test',pdfSha256:'fixture-pdf'}));db.close();
 const first=store.historyAction('owner',a.id,{action:'finalize',expectedVersion:1,printApproval:approval(a)})!;assert.ok(isPrintReady(first.artifact));assert.equal(first.history.versions.length,2);
 const again=store.historyAction('owner',a.id,{action:'finalize',expectedVersion:2,printApproval:approval(first.artifact)})!;assert.equal(again.history.versions.length,2);
 const reopened=visualArtifactStore(path).list('owner')[0];assert.ok(isPrintReady(reopened));assert.equal(reopened.generationMeta?.reviewStatus,a.generationMeta?.reviewStatus);
 assert.equal(reopened.generationMeta?.finalApproval,undefined,'print approval alone does not approve the document');
 const fingerprint=qualityFingerprint(reopened);
 const finalize={action:'finalize' as const,expectedVersion:2,printApproval:approval(reopened),approval:{version:2,fingerprint}};
 assert.throws(()=>store.historyAction('owner',a.id,{...finalize,approval:{version:2,fingerprint:'stale'}}),/invalid_request/);
 assert.throws(()=>store.historyAction('owner',a.id,{...finalize,approval:{version:1,fingerprint}}),/invalid_request/);
 assert.throws(()=>store.historyAction('owner',a.id,{...finalize,printApproval:{...finalize.printApproval,answersReviewed:false}}),/teacher_review_required/);
 const final=store.historyAction('owner',a.id,finalize)!;
 assert.equal(final.artifact.generationMeta?.artifactState,'FINAL');
 assert.equal(final.artifact.generationMeta?.reviewStatus,'APPROVED');
 assert.equal(final.history.versions.length,3);
 const repeat=store.historyAction('owner',a.id,{...finalize,expectedVersion:3,approval:{version:3,fingerprint}})!;
 assert.deepEqual(repeat.artifact.generationMeta?.finalApproval,final.artifact.generationMeta?.finalApproval);
 assert.equal(repeat.history.versions.length,3);
 assert.equal(repeat.history.reviews?.length,1);
 const next=store.update('owner',a.id,{...final.artifact,title:'نسخة معدلة بعد الفحص'})!;assert.ok(!isPrintReady(next));assert.equal(next.generationMeta!.quality!.status,'NEEDS_RECHECK');
 assert.deepEqual(next.scope,a.scope);assert.equal(store.history('owner',a.id)!.versions[0].snapshot.printReadiness,undefined);
});
test('Practical Training monthly task shape passes recheck without obsolete three-subpart requirement',()=>{
 const {a,base}=specimen('exam');a.scope.gradeId='grade-11';a.scope.subjectId='subject-practical-training';a.scope.subjectLabel='التدريب العملي';a.scope.lessonIds=['lesson-test'];a.target=40;
 a.creationConfig={...a.creationConfig!,target:40,rows:[{type:'mcq',enabled:false,count:0,marks:0},{type:'true_false',enabled:false,count:0,marks:0},{type:'short',enabled:false,count:0,marks:0},{type:'problem',enabled:true,count:4,marks:10}],lessonIds:['lesson-test']};
 const practicalPrompts=['اكتب برنامج Kotlin يجمع عددين صحيحين ويطبع الناتج ثم اختبره.','اكتب برنامج Kotlin يستخدم if لاختيار العدد الأكبر بين ثلاثة مدخلات.','أنشئ صنف Student بكائنين ودالة تطبع اسم صاحب العلامة الأعلى.','اكتب برنامج Kotlin يخزن أربع علامات في مصفوفة ويطبع المعدل.'];
 a.questions=Array.from({length:4},(_,index)=>{const q=structuredClone(a.questions[0]!);q.id=`practical-${index+1}`;q.type='problem';q.questionType='practical_scenario';q.marks=10;q.prompt=practicalPrompts[index]!;q.problemStatement=q.prompt;q.parts=[];q.practicalReference={language:'kotlin',code:'fun main() { val n = readLine()!!.toInt(); println(n + 1) }',testCases:[{input:'1',expectedOutput:'2'},{input:'4',expectedOutput:'5'}]};q.sourceExercise={id:`lesson-test:exercise:${index+1}`,lessonId:'lesson-test',conceptRef:'lesson-test:concept:lens',sourcePages:[8]};return q;});
 a.sections=a.questions.map((q,index)=>({id:`section-${index+1}`,type:'worksheet',title:`المهمة ${index+1}`,text:'',questionIds:[q.id]}));
 a.generationMeta!.schoolAssessment={id:'practical-monthly-test',path:'vocational',gradeId:'grade-11',subjectId:'subject-practical-training',type:'monthly_exam',marks:40,industrial:true,maximumMultiplier:2,label:'شهري',scope:{path:'vocational',industrial:true,gradeId:'grade-11',subjectId:'subject-practical-training'},documentType:'monthly_exam'};
 a.generationMeta!.assessmentEngine={compilerVersion:'test',qualityValidatorVersion:'test',responseSchemaVersion:'test',adapterVersion:'test',documentType:'monthly_exam',blueprintSections:4,validationStatus:'PASS',validationStage:'complete',warnings:[]};
 const checked=recheckEditedDocument(a,base);assert.ok(['PASS','WARNING'].includes(checked.generationMeta!.quality!.status),JSON.stringify(checked.generationMeta!.quality!.issuesFound.map(issue=>({code:issue.code,path:issue.path,severity:issue.severity}))));assert.ok(!checked.generationMeta!.quality!.issuesFound.some(issue=>issue.code==='practical_assessment_structure'));
 const ready=printReadiness(a,approval(a),base);assert.ok(isPrintReady(ready));
});
test('new quick-question source IDs survive ordinary saves and restore while untrusted source edits are ignored',t=>{
 const dir=mkdtempSync(join(tmpdir(),'quick-source-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));const path=join(dir,'store.sqlite'),store=visualArtifactStore(path);
 const {a}=specimen();a.generationMeta!.mode='mock';store.record({requestId:'source-test',teacherId:'owner',task:a.type,bookEditionId:a.scope.bookEdition,lessonIds:a.scope.lessonIds,pageCount:1,groundingMode:'VISUAL_ONLY',provider:'offline-test',model:'offline-test',requestedAt:a.createdAt,durationMs:0,status:'completed',modelCalls:0},a);
 const added=store.historyAction('owner',a.id,{action:'save',expectedVersion:1,quick:cmd(a,'add',{...content(a.questions[0],'ما فائدة تكبير العينة في الفحص؟'),sourceQuestionId:'q0',marks:1})})!;
 const edited=structuredClone(added.artifact);edited.questions[1].sourceEvidence=['forged'];edited.questions[1].prompt+=' وضح.';
 const saved=store.update('owner',a.id,edited)!;assert.deepEqual(saved.questions[1].sourceEvidence,a.questions[0].sourceEvidence);
 const version=store.historyAction('owner',a.id,{action:'save',expectedVersion:2,artifact:saved})!;assert.deepEqual(version.artifact.questions[1].sourceEvidence,a.questions[0].sourceEvidence);
});

test('real learned preferences cannot override a current item action or learn a document-wide difficulty from item-only edits',async()=>{
 const {learnTeacherPreferences}=await import('../src/lib/teacher-preferences.ts');const {preferenceExamples}=await import('./fixtures/preference-history.ts');
 const memory=learnTeacherPreferences('teacher',preferenceExamples());const learned=memory.find(p=>p.key==='difficulty')!;assert.ok(learned.active);
 const {a,base}=specimen();const preferences=canonical(memory);
 const edited=applyQuickEdit(a,cmd(a,'harder',content(a.questions[0],'فسر كيف تسهم العدسة في فحص العينة.')),{...base,preferences:memory,preferenceScope:{...learned.scope}});
 assert.equal(edited.questions[0].difficulty,'متقدم');assert.equal(edited.difficulty,a.difficulty);assert.equal(canonical(memory),preferences);
 assert.ok(!edited.generationMeta!.quality!.issuesFound.some(i=>i.code==='learned_preferences_not_applied'));
 const itemOnly=preferenceExamples(3,a=>{a.questions[0].prompt+=' فسر إجابتك.';a.questions[0].difficulty='سهل';});
 assert.ok(!learnTeacherPreferences('teacher',itemOnly).some(p=>p.key==='difficulty'&&p.active));
});
test('authenticated history API applies quick edits without providers, rejects stale drafts/owners and finalizes only a passing print gate',async t=>{
 const {Readable}=await import('node:stream');const {booksHttp}=await import('../server/curriculum/books.ts');const {visualDbPath}=await import('../server/local/visual-artifacts.ts');
 const dir=mkdtempSync(join(tmpdir(),'quick-api-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));const profileDb=join(dir,'profiles.sqlite');const path=visualDbPath(profileDb),store=visualArtifactStore(path);
 const {a}=specimen();a.generationMeta!.mode='mock';store.record({requestId:'quick-api',teacherId:'owner-a',task:a.type,bookEditionId:a.scope.bookEdition,lessonIds:a.scope.lessonIds,pageCount:1,groundingMode:'VISUAL_ONLY',provider:'offline-test',model:'offline-test',requestedAt:a.createdAt,durationMs:0,status:'completed',modelCalls:0},a);
 async function request(body:unknown,owner='owner-a',origin='http://127.0.0.1:5257'){
  const req=Object.assign(Readable.from([Buffer.from(JSON.stringify(body))]),{method:'POST',url:`/api/grounding/artifacts/${a.id}/history`,headers:{host:'127.0.0.1:5257',origin,'content-type':'application/json'},socket:{remoteAddress:'127.0.0.1'}}) as unknown as import('node:http').IncomingMessage;
  let status=0,result:any;const res={headersSent:false,writeHead(code:number){status=code;},end(body:string){result=JSON.parse(body);}} as unknown as import('node:http').ServerResponse;
  await booksHttp(req,res,()=>{status=404;},async()=>({id:owner,local:true,teachingPairs:[],catalog:{grades:[],subjects:[]} as any}),{profileDb});return{status,result};
 }
 assert.equal((await request({action:'save',expectedVersion:1,quick:cmd(a,'marks',{marks:3})},'owner-b')).status,404);
 assert.equal((await request({action:'save',expectedVersion:1,quick:cmd(a,'marks',{marks:3})},'owner-a','https://foreign.test')).status,403);
 const result=await request({action:'save',expectedVersion:1,quick:cmd(a,'marks',{marks:3})});assert.equal(result.status,200);assert.equal(result.result.history.versions.length,2);
 const current=result.result.artifact as Artifact;const bad=await request({action:'finalize',expectedVersion:2,printApproval:{...approval(current),layout:{...approval(current).layout,overflowCount:1}}});assert.equal(bad.status,422);assert.equal(store.history('owner-a',a.id)!.versions.length,2);
 const ready=await request({action:'finalize',expectedVersion:2,printApproval:approval(current)});assert.equal(ready.status,200);assert.equal(ready.result.artifact.printReadiness.status,'READY');
});
