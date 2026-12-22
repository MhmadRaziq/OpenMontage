import assert from 'node:assert/strict';
import test, {type TestContext} from 'node:test';
import {mkdtempSync,rmSync,readFileSync,readdirSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {DatabaseSync} from 'node:sqlite';
import {visualArtifactStore} from '../server/local/visual-artifacts.ts';
import {migrateProfileDb} from '../server/local/profile-db.ts';
import {initialState,commitGeneration,readState,saveState} from '../src/lib/storage.ts';
import {appendVersion,canonical,documentDiff,duplicateHistory} from '../src/lib/document-history.ts';
import type {Artifact} from '../src/types.ts';
import {qualityFingerprint} from '../src/lib/generation-quality.ts';

function fixture(t:TestContext) {
 const dir=mkdtempSync(join(tmpdir(),'smart-history-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
 return join(dir,'artifacts.sqlite3');
}
function record(path:string,a:Artifact) {
 const store=visualArtifactStore(path);
 store.record({requestId:crypto.randomUUID(),teacherId:'teacher-a',task:a.type,bookEditionId:a.scope.bookEdition,
 lessonIds:a.scope.lessonIds,pageCount:7,groundingMode:'VISUAL_ONLY',provider:'mock',model:'mock',requestedAt:a.createdAt,durationMs:0,status:'completed',modelCalls:0},a);
 return store;
}
for(const type of ['worksheet','exam','lesson_plan'] as const) test(`${type}: generation, edits, finalize, restore, duplicate and reopen preserve history`,t=>{
 const path=fixture(t),original=initialState().artifacts.find(a=>a.type===type)!;
 const frozen=canonical(original),store=record(path,original);
 assert.equal(store.history('teacher-a',original.id)?.versions.length,1);
 const edited={...structuredClone(original),title:'عنوان معدل',difficulty:'سهل'};
 store.update('teacher-a',original.id,edited);
 store.update('teacher-a',original.id,{...edited,title:'عنوان معدل آخر'});
 assert.equal(store.history('teacher-a',original.id)?.versions.length,1,'keystrokes do not version');
 const v2=store.historyAction('teacher-a',original.id,{action:'save',expectedVersion:1,artifact:edited})!;
 assert.equal(v2.history.versions.length,2);
 const second={...edited,instructions:'تعليمات جديدة',target:17};
 const v3=store.historyAction('teacher-a',original.id,{action:'save',expectedVersion:2,artifact:second})!;
 assert.equal(v3.history.versions.length,3);
 assert.ok(v3.history.versions[2].fromOriginal.some(s=>s.kind==='difficulty_changed'));
 assert.ok(v3.history.versions[2].fromOriginal.some(s=>s.kind==='marks_changed'));
 const repeated=store.historyAction('teacher-a',original.id,{action:'save',expectedVersion:3,artifact:second})!;
 assert.equal(repeated.history.versions.length,3);
 const finalized=store.historyAction('teacher-a',original.id,{action:'finalize',expectedVersion:3,artifact:second,approval:{version:3,fingerprint:qualityFingerprint(second)}})!;
 assert.equal(finalized.history.versions[3].kind,'FINAL');
 assert.equal(finalized.history.versions[0].kind,'GENERATED');
 assert.equal(finalized.artifact.generationMeta?.artifactState,'FINAL');
 assert.equal(finalized.artifact.generationMeta?.reviewStatus,'APPROVED');
 assert.equal(finalized.history.reviews?.at(-1)?.version,3);
 assert.equal(finalized.history.reviews?.at(-1)?.fingerprint,qualityFingerprint(second));
 const restored=store.historyAction('teacher-a',original.id,{action:'restore',expectedVersion:4,version:1})!;
 assert.equal(restored.artifact.title,original.title);
 assert.equal(restored.history.versions.length,5);
 assert.equal(restored.history.versions[4].restoredFrom,1);
 const duplicate=store.historyAction('teacher-a',original.id,{action:'duplicate',expectedVersion:5})!;
 assert.notEqual(duplicate.artifact.id,original.id);
 assert.equal(duplicate.history.duplicateOf,original.id);
 assert.equal(duplicate.artifact.generationMeta?.model,original.generationMeta?.model);
 assert.equal(visualArtifactStore(path).history('teacher-a',original.id)?.versions.length,5);
 assert.equal(visualArtifactStore(path).list('teacher-a').length,2);
 assert.equal(canonical(store.history('teacher-a',original.id)!.versions[0].snapshot),frozen);
 assert.equal(store.history('teacher-b',original.id),undefined);
 assert.equal(store.historyAction('teacher-b',original.id,{action:'restore',expectedVersion:5,version:1}),undefined);
 assert.throws(()=>store.historyAction('teacher-a',original.id,{action:'save',expectedVersion:1,artifact:edited}),/document_history_conflict/);
});

test('editing finalized content appends a new draft version and keeps approval history',t=>{
 const path=fixture(t),original=initialState().artifacts.find(a=>a.type==='worksheet')!,store=record(path,original);
 const approved=store.historyAction('teacher-a',original.id,{action:'finalize',expectedVersion:1,artifact:original,approval:{version:1,fingerprint:qualityFingerprint(original)}})!;
 assert.equal(approved.history.versions.length,2);
 const edited={...approved.artifact,title:'تعديل بعد الاعتماد'};
 const updated=store.update('teacher-a',original.id,edited)!;
 assert.equal(updated.generationMeta?.artifactState,'DRAFT');
 assert.equal(updated.generationMeta?.reviewStatus,'HUMAN_REVIEW_REQUIRED');
 assert.equal(updated.generationMeta?.finalApproval,undefined);
 const history=store.history('teacher-a',original.id)!;
 assert.equal(history.versions.length,3);
 assert.equal(history.versions[1].kind,'FINAL');
 assert.equal(history.versions[2].kind,'EDITED');
 assert.equal(history.reviews?.length,1);
});

test('structured edit signals retain question, answer, marks, section order and formatting changes',()=>{
 const a=initialState().artifacts[0],b=structuredClone(a);
 b.questions[0]={...b.questions[0],prompt:'صياغة جديدة',type:'short',answer:'إجابة أخرى',marks:4};
 b.questions.splice(1,1);b.questions.push({...b.questions[0],id:'added'});
 b.sections=[{id:'s1',title:'أ',text:'أ'},{id:'s2',title:'ب',text:'ب'}];
 a.sections=[...b.sections].reverse();b.printSettings={fontSize:16,showAnswers:true};
 const signals=documentDiff(a,b),kinds=new Set(signals.map(s=>s.kind));
 for(const kind of ['question_added','question_deleted','question_type_changed','wording_changed','answer_key_changed','marks_changed','section_order_changed','formatting_changed']) assert.ok(kinds.has(kind),kind);
 assert.ok(signals.find(s=>s.path.endsWith('.prompt'))?.before);
});

test('additive migration/backfill preserves legacy profiles, original and draft bytes and is reentrant',t=>{
 const path=fixture(t),db=new DatabaseSync(path);
 db.exec('CREATE TABLE schema_migrations(name TEXT PRIMARY KEY NOT NULL)');
 for(const file of readdirSync('db/migrations').filter(x=>/^00[1-4]_/.test(x)).sort()){
  db.exec(readFileSync(join('db/migrations',file),'utf8'));db.prepare('INSERT INTO schema_migrations VALUES (?)').run(file);
 }
 db.exec("CREATE TABLE visual_artifacts(id TEXT PRIMARY KEY,owner TEXT NOT NULL,generated_at TEXT NOT NULL,original TEXT NOT NULL,draft TEXT)");
 const a=initialState().artifacts[0],original=JSON.stringify(a),draft=JSON.stringify({...a,title:'تعديل قديم'});
 db.prepare('INSERT INTO visual_artifacts VALUES (?,?,?,?,?)').run(a.id,'teacher-a',a.createdAt,original,draft);
 db.prepare('INSERT INTO teacher_profiles(id,user_id,display_name,created_at,updated_at) VALUES (?,?,?,?,?)').run('teacher-id','existing','معلم',a.createdAt,a.createdAt);
 db.close();migrateProfileDb(path);migrateProfileDb(path);
 const store=visualArtifactStore(path),history=store.history('teacher-a',a.id)!;
 assert.equal(history.versions.length,2);assert.equal(history.versions[1].kind,'LEGACY');
 const check=new DatabaseSync(path,{readOnly:true});
 assert.equal(check.prepare('SELECT original FROM visual_artifacts').get()?.original,original);
 assert.equal(check.prepare('SELECT draft FROM visual_artifacts').get()?.draft,draft);
 assert.equal(check.prepare('SELECT display_name FROM teacher_profiles').get()?.display_name,'معلم');check.close();
});

test('Worksheet V2.1 nested metadata and source evidence survive save/restore',t=>{
 const path=fixture(t),a=initialState().artifacts[0];
 a.questions[0]={...a.questions[0],questionType:'comparison',activitySectionId:'activity-1',visualRef:'figure-1',visualCaption:'شكل',
 items:[{id:'item-1',prompt:'مقارنة',marks:1,answer:'إجابة',rubric:'معيار'}],sourceEvidence:['evidence-1'],answerEvidence:['evidence-1'],
 comparison:{sides:['أ','ب'],rows:[{aspect:'الصفة',values:['أ','ب']}]}};
 const store=record(path,a),changed={...a,title:'جديد'};
 const result=store.historyAction('teacher-a',a.id,{action:'save',expectedVersion:1,artifact:changed})!;
 assert.equal(canonical(result.artifact.questions),canonical(a.questions));
 assert.equal(store.history('teacher-a',a.id)?.versions[1].snapshot.questions[0].visualRef,'figure-1');
 const nested=structuredClone(result.artifact);nested.questions[0].items![0].marks=2;nested.questions[0].items![0].answer='إجابة معدلة';
 const changedNested=store.historyAction('teacher-a',a.id,{action:'save',expectedVersion:2,artifact:nested})!;
 assert.equal(changedNested.artifact.questions[0].items![0].marks,2);
 assert.ok(changedNested.history.versions[2].fromOriginal.some(s=>s.kind==='marks_changed'&&s.path.includes('.items.')));
 assert.ok(changedNested.history.versions[2].fromOriginal.some(s=>s.kind==='answer_key_changed'&&s.path.includes('.items.')));

});

test('browser state migration, versioning and duplicate persist across reload without quota use',()=>{
 const data=new Map<string,string>();
 const previous=globalThis.localStorage;
 Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:(k:string)=>data.get(k)??null,setItem:(k:string,v:string)=>data.set(k,v)}});
 try{
  let state=initialState();delete state.documentHistories;
  saveState(state,'teacher');state=readState('teacher',true);
  const a=state.artifacts[0],record=state.documentHistories![a.id];
  assert.equal(record.originalAvailable,false);
  const edited={...a,title:'معدل'};
  state.documentHistories![a.id]=appendVersion(record,edited,'EDITED');state.artifacts[0]=edited;
  const duplicate=duplicateHistory(state.documentHistories![a.id],edited);
  state.artifacts.push(duplicate.artifact);state.documentHistories![duplicate.artifact.id]=duplicate.history;
  const remaining=state.remaining;saveState(state,'teacher');const reopened=readState('teacher',true);
  assert.equal(reopened.documentHistories![a.id].versions.length,2);assert.equal(reopened.artifacts[0].title,'معدل');
  assert.equal(reopened.documentHistories![duplicate.artifact.id].duplicateOf,a.id);assert.equal(reopened.remaining,remaining);
  const fresh={...a,id:crypto.randomUUID()};const committed=commitGeneration(reopened,fresh);
  assert.equal(committed.documentHistories![fresh.id].versions[0].kind,'GENERATED');
 }finally{Object.defineProperty(globalThis,'localStorage',{configurable:true,value:previous});}
});

test('authenticated history API saves/restores/duplicates offline and rejects another owner and stale version',async t=>{
 const {Readable}=await import('node:stream');
 const {booksHttp}=await import('../server/curriculum/books.ts');
 const {visualDbPath}=await import('../server/local/visual-artifacts.ts');
 const profileDb=fixture(t),path=visualDbPath(profileDb),a=initialState().artifacts[0];
 record(path,a);
 async function request(method:string,body?:unknown,owner='teacher-a',origin='http://127.0.0.1:5257') {
  const req=Object.assign(Readable.from(body?[Buffer.from(JSON.stringify(body))]:[]),{
    method,url:`/api/grounding/artifacts/${a.id}/history`,headers:{host:'127.0.0.1:5257',origin,'content-type':'application/json'},socket:{remoteAddress:'127.0.0.1'},
  }) as unknown as import('node:http').IncomingMessage;
  let status=0,result:any;
  const res={headersSent:false,writeHead(code:number){status=code;},end(body:string){result=JSON.parse(body);}} as unknown as import('node:http').ServerResponse;
  await booksHttp(req,res,()=>assert.fail('unhandled'),async()=>({id:owner,local:true,teachingPairs:[]}),{profileDb});
  return {status,result};
 }
 assert.equal((await request('GET')).result.versions.length,1);
 const saved=await request('POST',{action:'save',expectedVersion:1,artifact:{...a,title:'تعديل محفوظ'}});
 assert.equal(saved.status,200);assert.equal(saved.result.history.versions.length,2);
 assert.equal((await request('POST',{action:'save',expectedVersion:1,artifact:a})).status,409);
 assert.equal((await request('GET',undefined,'teacher-b')).status,404);
 assert.equal((await request('POST',{action:'duplicate',expectedVersion:2},'teacher-a','https://other.invalid')).status,403);
 const restored=await request('POST',{action:'restore',expectedVersion:2,version:1});
 assert.equal(restored.status,200);assert.equal(restored.result.artifact.title,a.title);
 assert.equal((await request('POST',{action:'duplicate',expectedVersion:3})).status,200);
 assert.equal((await request('GET')).result.versions.length,3);
});
