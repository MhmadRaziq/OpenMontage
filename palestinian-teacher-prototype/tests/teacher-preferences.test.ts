import assert from 'node:assert/strict';
import test from 'node:test';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {learnTeacherPreferences,applyTeacherPreferences,controlPreference,scopedPreferences,type PreferenceScope} from '../src/lib/teacher-preferences.ts';
import {appendVersion,duplicateHistory,canonical} from '../src/lib/document-history.ts';
import {defaultConfig} from '../src/lib/generation.ts';
import {teacherPreferenceStore} from '../server/local/teacher-preferences.ts';
import {visualArtifactStore} from '../server/local/visual-artifacts.ts';
import {preferenceExample,preferenceExamples} from './fixtures/preference-history.ts';

const owner='teacher-a';
const scope=(e=preferenceExample(0)):PreferenceScope=>({teacherId:owner,documentType:'worksheet',gradeId:e.current!.scope.gradeId,subjectId:e.current!.scope.subjectId,semesterId:e.current!.scope.semesterId});
function temp(t:import('node:test').TestContext){const dir=mkdtempSync(join(tmpdir(),'preference-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));return join(dir,'db.sqlite3');}
function persistExamples(path:string,examples=preferenceExamples()){
 const store=visualArtifactStore(path);
 for(const e of examples){const a=e.history.versions[0].snapshot;
  store.record({requestId:crypto.randomUUID(),teacherId:owner,task:a.type,bookEditionId:a.scope.bookEdition,lessonIds:a.scope.lessonIds,pageCount:0,groundingMode:'VISUAL_ONLY',provider:'offline-fixture',model:'offline-fixture',requestedAt:a.createdAt,durationMs:0,status:'completed',modelCalls:0},a);
  store.historyAction(owner,a.id,{action:'finalize',expectedVersion:1,artifact:e.current});
  const db=new DatabaseSync(path);db.prepare('UPDATE document_versions SET created_at=? WHERE artifact_id=? AND version_number=2').run(e.history.versions.at(-1)!.createdAt,a.id);db.close();
 }
}
test('3 independent finals, 2 lessons/days, 75% agreement are required',()=>{
 for(const count of [1,2])assert.equal(learnTeacherPreferences(owner,preferenceExamples(count)).find(p=>p.key==='difficulty')!.active,false);
 const memory=learnTeacherPreferences(owner,preferenceExamples(3)),p=memory.find(p=>p.key==='difficulty')!;
 assert.equal(p.active,true);assert.equal(p.evidenceCount,3);assert.equal(p.lessonsCount,3);assert.equal(p.daysCount,2);assert.equal(p.confidence,1);
 const sameDay=preferenceExamples();sameDay.forEach(e=>e.history.versions.at(-1)!.createdAt='2026-11-20T10:00:00Z');
 assert.equal(learnTeacherPreferences(owner,sameDay).find(p=>p.key==='difficulty')!.active,false);
 const sameLesson=preferenceExamples();for(const e of sameLesson){e.history.versions.forEach(v=>v.snapshot.scope.lessonIds=['one']);e.current!.scope.lessonIds=['one'];}
 assert.equal(learnTeacherPreferences(owner,sameLesson).find(p=>p.key==='difficulty')!.active,false);
 const conflicting=[...preferenceExamples(3),...preferenceExamples(2,()=>{})];
 assert.equal(learnTeacherPreferences(owner,conflicting).find(p=>p.key==='difficulty')!.active,false);
 assert.equal(learnTeacherPreferences(owner,[...preferenceExamples(3),preferenceExample(4,()=>{})]).find(p=>p.key==='difficulty')!.active,true);
});
test('same document repeated, edited drafts, reversals, restores, clones and answer corrections do not teach',()=>{
 const e=preferenceExample(0);
 assert.equal(learnTeacherPreferences(owner,[e,e,e]).find(p=>p.key==='difficulty')!.evidenceCount,1);
 const examples=preferenceExamples();for(const x of examples)x.history=appendVersion(x.history,x.history.versions[0].snapshot,'RESTORED',1);
 assert.equal(learnTeacherPreferences(owner,examples).length,0);
 const clones=preferenceExamples().map(x=>{const copy=duplicateHistory(x.history,x.current!);return{history:appendVersion(copy.history,copy.artifact,'FINAL'),current:copy.artifact};});
 assert.equal(learnTeacherPreferences(owner,clones).length,0);
 const answers=preferenceExamples(5,a=>{a.questions[0].answer='تصحيح';a.difficulty='سهل';});
 assert.equal(learnTeacherPreferences(owner,answers).length,0);
 const draft=preferenceExamples();draft.forEach(x=>x.current!.title='مسودة لم تعتمد');assert.equal(learnTeacherPreferences(owner,draft).length,0);
});
test('grade, subject, semester, subtype and owner isolation; reviewed global fallback only without specific row',()=>{
 const e=preferenceExamples(),s=scope(e[0]);let memory=learnTeacherPreferences(owner,e);
 assert.equal(scopedPreferences(memory,s).length,1);
 for(const other of [{...s,gradeId:'other'},{...s,subjectId:'other'},{...s,semesterId:'2'},{...s,documentType:'monthly_exam'},{...s,teacherId:'teacher-b'}])assert.equal(scopedPreferences(memory,other).length,0);
 const row=memory.find(p=>p.key==='difficulty')!;memory=controlPreference(memory,owner,row.id,'global');
 assert.equal(scopedPreferences(memory,{...s,gradeId:'other'})[0].global,true);
 assert.equal(scopedPreferences(memory,s)[0].global,false);
 memory=controlPreference(memory,owner,row.id,'disable');assert.equal(scopedPreferences(memory,s).length,0,'disabled scoped row blocks broader fallback');
 memory=controlPreference(memory,owner,row.id,'delete');assert.equal(scopedPreferences(memory,s).length,0);
 assert.throws(()=>controlPreference(memory,'teacher-b',row.id,'enable'),/not_found/);
});
test('explicit fields override memory; disabled/deleted rows stay suppressed after relearning',()=>{
 const e=preferenceExamples(),s=scope(e[0]),config=defaultConfig('worksheet','selected');
 let memory=learnTeacherPreferences(owner,e);const row=memory.find(p=>p.key==='difficulty')!;
 assert.equal(applyTeacherPreferences(config,memory,s).difficulty,'سهل');
 assert.equal(applyTeacherPreferences(config,memory,s,new Set(['difficulty'])).difficulty,config.difficulty);
 memory=controlPreference(memory,owner,row.id,'disable');memory=learnTeacherPreferences(owner,e,memory);assert.equal(applyTeacherPreferences(config,memory,s).difficulty,config.difficulty);
 memory=controlPreference(memory,owner,row.id,'delete');memory=learnTeacherPreferences(owner,e,memory);assert.equal(memory.find(p=>p.id===row.id)!.deleted,true);assert.equal(applyTeacherPreferences(config,memory,s).difficulty,config.difficulty);
});
test('weak timing suggestions require 5 documents, 3 lessons, 2 days and teacher confirmation',()=>{
 const examples=preferenceExamples(5,a=>{a.duration=35;});let memory=learnTeacherPreferences(owner,examples);
 const row=memory.find(p=>p.key==='duration')!;assert.equal(row.thresholdMet,true);assert.equal(row.active,false);
 const s=scope(examples[0]),config=defaultConfig('worksheet','one');assert.equal(applyTeacherPreferences(config,memory,s).duration,45);
 memory=controlPreference(memory,owner,row.id,'confirm');assert.equal(applyTeacherPreferences(config,memory,s).duration,35);
 const short=learnTeacherPreferences(owner,examples.slice(0,4));assert.throws(()=>controlPreference(short,owner,short[0].id,'confirm'),/threshold/);
});
test('marks/type/count merges stay inside existing row/total contract and never overwrite explicit mix/target',()=>{
 const examples=preferenceExamples(4,a=>{a.questions.pop();a.target=a.questions.reduce((n,q)=>n+q.marks,0);});
 const memory=learnTeacherPreferences(owner,examples),config=defaultConfig('worksheet','one'),s=scope(examples[0]);
 assert.ok(memory.find(p=>p.key==='question_count')!.active);assert.ok(memory.find(p=>p.key==='pattern_short')!.active);
 const merged=applyTeacherPreferences(config,memory,s);assert.equal(merged.rows.reduce((n,r)=>n+(r.enabled?r.count:0),0),9);
 assert.equal(merged.target,merged.rows.reduce((n,r)=>n+(r.enabled?r.count*r.marks:0),0));
 const explicit=applyTeacherPreferences(config,memory,s,new Set(['rows','target']));assert.deepEqual(explicit.rows,config.rows);assert.equal(explicit.target,config.target);
 assert.deepEqual(merged.lessonIds,config.lessonIds);
});
test('minimum add/remove pattern threshold is 4 independent documents and opaque section IDs are not roles',()=>{
 const edit=(a:ReturnType<typeof preferenceExample>['current'])=>{a!.questions.pop();a!.target=a!.questions.reduce((n,q)=>n+q.marks,0);};
 const three=learnTeacherPreferences(owner,preferenceExamples(3,edit)),four=learnTeacherPreferences(owner,preferenceExamples(4,edit));
 assert.equal(three.find(p=>p.key==='pattern_short')!.active,false);assert.equal(four.find(p=>p.key==='pattern_short')!.active,true);
 assert.equal(four.some(p=>p.key==='section_order'),false);
});
test('SQLite controls and tombstones persist through reopen and isolate owners',t=>{
 const path=temp(t);persistExamples(path);let store=teacherPreferenceStore(path),memory=store.sync(owner);
 const row=memory.find(p=>p.key==='difficulty')!;assert.equal(row.active,true);
 assert.equal(store.sync('teacher-b').length,0);
 store.control(owner,row.id,'disable');store=teacherPreferenceStore(path);assert.equal(store.sync(owner).find(p=>p.id===row.id)!.disabled,true);
 store.control(owner,row.id,'delete');store=teacherPreferenceStore(path);assert.equal(store.sync(owner).find(p=>p.id===row.id)!.deleted,true);
 assert.throws(()=>store.control('teacher-b',row.id,'enable'),/not_found/);
});
test('explicit global approval loses activation if source evidence is restored or reversed',()=>{
 const examples=preferenceExamples();let memory=learnTeacherPreferences(owner,examples);memory=controlPreference(memory,owner,memory[0].id,'global');
 const global=memory.find(p=>p.global)!;assert.equal(global.active,true);
 const reversed=examples.map(e=>({history:appendVersion(e.history,e.history.versions[0].snapshot,'RESTORED',1),current:e.history.versions[0].snapshot}));
 memory=learnTeacherPreferences(owner,reversed,memory);assert.equal(memory.find(p=>p.id===global.id)!.active,false);
});
test('learning is read-only for histories and preserves source/provider request metadata',()=>{
 const e=preferenceExamples(),before=canonical(e);learnTeacherPreferences(owner,e);assert.equal(canonical(e),before);
 const config=defaultConfig('worksheet','selected'),saved=canonical(config);applyTeacherPreferences(config,learnTeacherPreferences(owner,e),scope(e[0]));assert.equal(canonical(config),saved);
});

test('unchanged system defaults stay unchanged, and accepting an already personalized default does not create a new vote',()=>{
 const config=defaultConfig('worksheet','one'),s=scope();assert.deepEqual(applyTeacherPreferences(config,[],s),config);
 const originals=preferenceExamples();
 const already=preferenceExamples(8,()=>{});
 for(const e of already){e.history.versions.forEach(v=>v.snapshot.difficulty='سهل');e.current!.difficulty='سهل';}
 const memory=learnTeacherPreferences(owner,[...originals,...already]);
 const row=memory.find(p=>p.key==='difficulty')!;assert.equal(row.evidenceCount,3);assert.equal(row.active,true);
});
test('refinalizing a restored edit cannot teach a preference',()=>{
 const examples=preferenceExamples();for(const e of examples){e.history=appendVersion(e.history,e.current!,'RESTORED',2);e.history=appendVersion(e.history,e.current!,'FINAL');}
 assert.equal(learnTeacherPreferences(owner,examples).length,0);
});

test('stable semantic section roles are learned and merged as contract-compatible instructions, never over explicit instructions',()=>{
 const examples=preferenceExamples().map(e=>{
  for(const v of e.history.versions){v.snapshot.type='lesson_plan';v.snapshot.questions=[];v.snapshot.duration=45;v.snapshot.sections=['objectives','materials','introduction','main_activity','teacher_role','student_role','practice','assessment','homework'].map((type,index)=>({id:'section-'+index,type,title:'قسم',text:'محتوى',minutes:type==='introduction'?15:type==='main_activity'?15:type==='practice'?10:type==='assessment'?5:undefined}));}
  const original=e.history.versions[0].snapshot,changed=structuredClone(original);changed.sections.reverse();
  const date=e.history.versions.at(-1)!.createdAt;const h=appendVersion(e.history.versions.length?{...e.history,versions:e.history.versions.slice(0,1)}:e.history,changed,'FINAL');h.versions.at(-1)!.createdAt=date;
  return{history:h,current:changed};
 });
 const memory=learnTeacherPreferences(owner,examples),s={...scope(examples[0]),documentType:'lesson_plan'},config=defaultConfig('lesson_plan','one');
 assert.equal(memory.find(p=>p.key==='section_order')!.active,true);
 const merged=applyTeacherPreferences(config,memory,s);assert.match(merged.instructions,/ترتيب الأقسام/);
 assert.deepEqual(merged.rows,config.rows);
 assert.equal(applyTeacherPreferences({...config,instructions:'تعليماتي'},memory,s,new Set(['instructions'])).instructions,'تعليماتي');
});
test('preferences API uses authenticated owner, persists controls, and retains tombstones to mask broader defaults',async t=>{
 const {booksHttp}=await import('../server/curriculum/books.ts');const {visualDbPath}=await import('../server/local/visual-artifacts.ts');const {Readable}=await import('node:stream');
 const profileDb=temp(t),path=visualDbPath(profileDb);persistExamples(path);
 async function request(ownerId=owner,body?:unknown,origin='http://127.0.0.1:5257'){
  const req=Object.assign(Readable.from(body?[Buffer.from(JSON.stringify(body))]:[]),{url:'/api/curriculum/preferences',method:body?'POST':'GET',headers:{host:'127.0.0.1:5257',origin,'content-type':'application/json'},socket:{remoteAddress:'127.0.0.1'}}) as unknown as import('node:http').IncomingMessage;
  let status=0,result:any;const res={headersSent:false,writeHead(n:number){status=n;},end(s:string){result=JSON.parse(s);}} as unknown as import('node:http').ServerResponse;
  await booksHttp(req,res,()=>assert.fail('unhandled'),async()=>({id:ownerId,local:true,teachingPairs:[]}),{profileDb});return{status,result};
 }
 const listed=await request();assert.equal(listed.status,200);const row=listed.result.find((p:any)=>p.key==='difficulty');assert.equal(row.active,true);
 assert.deepEqual((await request('teacher-b')).result,[]);
 assert.equal((await request('teacher-b',{id:row.id,action:'delete'})).status,409);
 assert.equal((await request(owner,{id:row.id,action:'disable'},'https://outside.invalid')).status,403);
 await request(owner,{id:row.id,action:'global'});await request(owner,{id:row.id,action:'delete'});
 const refreshed=await request();assert.equal(refreshed.result.find((p:any)=>p.id===row.id).deleted,true);
 assert.equal(scopedPreferences(refreshed.result,scope()).length,0);
});

test('learned settings retain the existing worksheet/monthly request whitelist and explicit subtype',async()=>{
 const {buildLiveTeacherGenerationRequest}=await import('../src/lib/generation-request.ts');
 const {validateRequest}=await import('../server/service.ts');
 const examples=preferenceExamples(),s=scope(examples[0]),memory=learnTeacherPreferences(owner,examples);
 const config=applyTeacherPreferences(defaultConfig('worksheet','one'),memory,s);
 const selection={gradeId:'grade-08',subjectId:'science',semesterId:'1',unitId:'unit-01',lessonId:'one'};
 const request=buildLiveTeacherGenerationRequest({task:'worksheet',selection,config});assert.equal(validateRequest(request).config.difficulty,'سهل');
 const monthly=buildLiveTeacherGenerationRequest({task:'exam',documentType:'monthly_exam',selection,config:defaultConfig('exam','one')});
 assert.equal(validateRequest(monthly).documentType,'monthly_exam');assert.equal(monthly.config.difficulty,'متوازن');
 assert.deepEqual(Object.keys(request).sort(),['config','selection','task']);assert.equal('teacherPreferences' in request,false);
});
