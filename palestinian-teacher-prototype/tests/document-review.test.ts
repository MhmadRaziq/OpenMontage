import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {Readable} from 'node:stream';
import {initialState} from '../src/lib/storage.ts';
import {reviewFingerprint,type ReviewInput} from '../src/lib/document-review.ts';
import {visualArtifactStore,visualDbPath} from '../server/local/visual-artifacts.ts';
import {booksHttp} from '../server/curriculum/books.ts';
import type {IncomingMessage,ServerResponse} from 'node:http';
function fixture(t:test.TestContext){
 const dir=mkdtempSync(join(tmpdir(),'document-review-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const profileDb=join(dir,'profiles.sqlite3'),path=visualDbPath(profileDb),a=structuredClone(initialState().artifacts[0]);
 const store=visualArtifactStore(path);
 store.record({requestId:crypto.randomUUID(),teacherId:'teacher-a',task:a.type,bookEditionId:a.scope.bookEdition,lessonIds:a.scope.lessonIds,pageCount:1,groundingMode:'TEST',provider:'offline',model:'none',requestedAt:a.createdAt,durationMs:0,status:'completed',modelCalls:0},a);
 const input:ReviewInput={version:1,fingerprint:reviewFingerprint(a),decision:'MINOR_EDIT',questions:{[a.questions[0].id]:'INCORRECT_ANSWER'}};
 return {profileDb,path,a,store,input};
}
test('feedback is append-only, version-bound, owner-isolated and survives reopen without changing document or versions',t=>{
 const {store,path,a,input}=fixture(t),before=JSON.stringify(store.list('teacher-a'));
 const review=store.review('teacher-a',a.id,input)!;
 assert.equal(review.reviewerId,'teacher-a');assert.equal(review.reviewType,'HUMAN');
 assert.equal(store.review('teacher-b',a.id,input),undefined);
 const reopened=visualArtifactStore(path).history('teacher-a',a.id)!;
 assert.equal(reopened.reviews!.length,1);assert.deepEqual(reopened.reviews![0],review);
 assert.equal(reopened.versions.length,1);assert.equal(JSON.stringify(store.list('teacher-a')),before);
 store.review('teacher-a',a.id,{...input,decision:'READY'});
 assert.equal(store.history('teacher-a',a.id)!.reviews!.length,2);
 const db=new DatabaseSync(path,{readOnly:true});t.after(()=>db.close());
 assert.equal(db.prepare('SELECT count(*) AS n FROM pilot_budget_reservations').get()?.n,0);
});
test('stale fingerprint/version, unknown question and invalid feedback are rejected',t=>{
 const {store,a,input}=fixture(t);
 for(const invalid of [{...input,fingerprint:'old'},{...input,version:2},{...input,questions:{foreign:'SUITABLE'}},{...input,decision:'invented'},{...input,questions:{[a.questions[0].id]:'invented'}}])
  assert.throws(()=>store.review('teacher-a',a.id,invalid as ReviewInput));
 assert.equal(store.history('teacher-a',a.id)!.reviews!.length,0);
});
test('review stays with original version; edited/restored documents need a fresh review and saved content',t=>{
 const {store,a,input}=fixture(t);store.review('teacher-a',a.id,input);
 const edited={...a,title:'عنوان جديد'};store.update('teacher-a',a.id,edited);
 assert.throws(()=>store.review('teacher-a',a.id,{...input,fingerprint:reviewFingerprint(edited)}));
 store.historyAction('teacher-a',a.id,{action:'save',expectedVersion:1,artifact:edited});
 assert.throws(()=>store.review('teacher-a',a.id,input));
 const restored=store.historyAction('teacher-a',a.id,{action:'restore',expectedVersion:2,version:1})!;
 assert.equal(restored.history.reviews!.length,1);assert.equal(restored.history.reviews![0].version,1);
 assert.throws(()=>store.review('teacher-a',a.id,input));
});
test('DEV API enforces mode, ownership, origin and explicit review submission',async t=>{
 const {profileDb,a,input,store}=fixture(t);
 async function request(enabled:boolean,owner='teacher-a',origin='http://127.0.0.1:5173',method='POST'){
  const req=Readable.from([JSON.stringify(input)]) as IncomingMessage;
  Object.assign(req,{method,url:`/api/grounding/artifacts/${a.id}/review`,headers:{host:'127.0.0.1:5173',origin,'content-type':'application/json'},socket:{remoteAddress:'127.0.0.1'}});
  let status=0,result:any;
  const res={writeHead(code:number){status=code;},end(value:string){result=JSON.parse(value);}} as unknown as ServerResponse;
  await booksHttp(req,res,()=>assert.fail('unhandled'),async()=>({id:owner,local:true,teachingPairs:[],catalog:{grades:[],subjects:[]} as any}),{profileDb,developmentGeneration:enabled});return {status,result};
 }
 assert.equal((await request(false)).status,404);
 assert.equal((await request(true,'teacher-b')).status,404);
 assert.equal((await request(true,'teacher-a','http://evil.test')).status,403);
 assert.equal((await request(true,'teacher-a',undefined,'GET')).status,200);
 assert.equal(store.history('teacher-a',a.id)!.reviews!.length,0,'opening never records a review');
 assert.equal((await request(true)).status,200);
 const previous=process.env.NODE_ENV;process.env.NODE_ENV='production';try{assert.equal((await request(true)).status,404);}finally{if(previous===undefined)delete process.env.NODE_ENV;else process.env.NODE_ENV=previous;}
});

test('marks feedback is durable calibration evidence tied to the reviewed snapshot, with owner isolation and stale detection',t=>{
 const {store,path,a,input}=fixture(t);
 const review=store.review('teacher-a',a.id,{...input,questions:{[a.questions[0].id]:'INAPPROPRIATE_MARKS'}})!;
 let evidence=visualArtifactStore(path).reviewCalibration('teacher-a');
 assert.equal(evidence.length,1);assert.equal(evidence[0].review.id,review.id);
 assert.equal(evidence[0].review.questions[a.questions[0].id],'INAPPROPRIATE_MARKS');
 assert.equal(evidence[0].current,true);assert.equal(evidence[0].rulesChanged,false);
 assert.ok(evidence[0].classifications.every(c=>c.classification==='UNCERTAIN'));
 assert.deepEqual(store.reviewCalibration('teacher-b'),[]);
 store.historyAction('teacher-a',a.id,{action:'save',expectedVersion:1,artifact:{...a,title:'نسخة معدلة'}});
 evidence=store.reviewCalibration('teacher-a');assert.equal(evidence[0].current,false);
 assert.equal(evidence[0].snapshotFingerprint,review.fingerprint);assert.equal(evidence[0].review.questions[a.questions[0].id],'INAPPROPRIATE_MARKS');
});
