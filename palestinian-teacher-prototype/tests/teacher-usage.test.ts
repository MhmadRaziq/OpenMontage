import assert from 'node:assert/strict';
import {test,type TestContext} from 'node:test';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {migrateProfileDb,openProfileDb,seedProfiles,readTeacherCatalog} from '../server/local/profile-db.ts';
import {usageStore,usageConfig,type UsageConfig} from '../server/usage/store.ts';
import {teacherCostAdapter} from '../server/usage/adapter.ts';
import {defaultOpenAIModels,type ResponsesCall,type ResponsesAdapter} from '../server/openai-responses.ts';
import {initialState} from '../src/lib/storage.ts';
import {emptySetup} from '../src/features/auth/model.ts';
const teacher='local-teacher-1';
const config:UsageConfig={trialLimit:2,monthlyLimit:3,costCeiling:5_000_000,overrideIds:[]};
const fixture=()=>initialState().artifacts[0];
const spec=(id:string,model=defaultOpenAIModels.generation):ResponsesCall=>({model,name:'synthetic',instructions:'Return JSON',input:'synthetic fixture',schema:{type:'object'},outputLimit:50,generationRequestId:id});
function setup(t:TestContext){const dir=mkdtempSync(join(tmpdir(),'teacher-usage-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));const path=join(dir,'profiles.sqlite3');migrateProfileDb(path);seedProfiles(path);return path;}
test('trial configuration accepts only 1–3 documents',()=>{for(const n of [1,2,3])assert.equal(usageConfig({TEACHER_TRIAL_GENERATIONS:String(n)}).trialLimit,n);for(const n of ['0','4','NaN','1.5'])assert.throws(()=>usageConfig({TEACHER_TRIAL_GENERATIONS:n}));});
test('free account: lifetime allowance, atomic slot reservations, replay and owner isolation',t=>{
 const path=setup(t),a=usageStore(path,config),b=usageStore(path,config);t.after(()=>{a.close();b.close();});
 assert.equal(a.summary(teacher).remaining,2);assert.equal(a.begin(teacher,'one','fp'),null);
 assert.throws(()=>b.begin(teacher,'one','fp'),/REQUEST_ALREADY_IN_PROGRESS/);
 assert.throws(()=>b.begin(teacher,'one','other'),/GENERATION_REQUEST_ID_CONFLICT/);
 a.begin(teacher,'two','fp');assert.throws(()=>b.begin(teacher,'three','fp'),/TEACHER_QUOTA_EXHAUSTED/);
 const artifact=fixture();a.finish(teacher,'one',artifact);a.finish(teacher,'one',artifact);
 assert.deepEqual(b.begin(teacher,'one','fp'),JSON.parse(JSON.stringify(artifact)));assert.equal(a.summary(teacher).used,1);
 a.finish(teacher,'two');assert.equal(a.summary(teacher).remaining,1);
 assert.equal(a.summary('local-teacher-2').remaining,2);
 const nextMonth=usageStore(path,config,()=>new Date('2099-02-01T00:00:00Z'));try{assert.equal(nextMonth.summary(teacher).remaining,1);}finally{nextMonth.close();}
});
test('legacy plan rows cannot override subscription trial or expiry, duplicate events do not reset usage',t=>{
 const path=setup(t),s=usageStore(path,config,()=>new Date('2026-12-06T00:00:00Z'));t.after(()=>s.close());
 const input={plan:'paid' as const,status:'active' as const,paidUntil:'2027-03-01T00:00:00Z'};
 s.setPlan(teacher,'fake-payment',input);assert.equal(s.summary(teacher).plan,'free');s.begin(teacher,'paid-one','fp');s.finish(teacher,'paid-one',fixture());
 s.setPlan(teacher,'fake-payment',input);assert.equal(s.summary(teacher).remaining,1);
 const next=usageStore(path,config,()=>new Date('2027-01-10T00:00:00Z'));assert.equal(next.summary(teacher).status,'expired');assert.throws(()=>next.begin(teacher,'expired','fp'),/TEACHER_PLAN_EXPIRED/);next.close();
 const expired=usageStore(path,config,()=>new Date('2027-03-02T00:00:00Z'));assert.throws(()=>expired.begin(teacher,'expired','fp'),/TEACHER_PLAN_EXPIRED/);expired.close();
});
test('Terra ceiling blocks before fake provider invocation, including concurrent cost holds',async t=>{
 const path=setup(t),s=usageStore(path,{...config,costCeiling:1});t.after(()=>s.close());s.begin(teacher,'doc','fp');
 let calls=0;const fake:ResponsesAdapter=async()=>{calls++;return {};};
 await assert.rejects(()=>teacherCostAdapter(fake,s,teacher,'doc',defaultOpenAIModels.grounding)(spec('ground',defaultOpenAIModels.grounding),()=>{}),/TEACHER_COST_LIMIT/);
 assert.equal(calls,0);s.finish(teacher,'doc');assert.equal(s.summary(teacher).used,0);
 const other=usageStore(path,config);try{other.setPlan(teacher,'raise',{plan:'free',status:'active',costCeiling:100});other.begin(teacher,'hold','fp');other.reserve(teacher,'hold','a','terra',70);assert.throws(()=>s.reserve(teacher,'hold','b','luna',31),/TEACHER_COST_LIMIT/);}finally{other.close();}
});
test('failed generation records measured costs once but never successful-document quota; unknown failure holds cost',async t=>{
 const path=setup(t),s=usageStore(path,config);t.after(()=>s.close());s.begin(teacher,'fail','fp');let calls=0;
 const failed:ResponsesAdapter=async(_call,measure)=>{calls++;measure({inputTokens:20,outputTokens:10});throw Error('synthetic failure');};
 const adapter=teacherCostAdapter(failed,s,teacher,'fail',defaultOpenAIModels.grounding);
 await assert.rejects(()=>adapter(spec('attempt'),()=>{}),/synthetic failure/);const cost=s.totals(teacher).luna;assert.ok(cost>0);
 await assert.rejects(()=>adapter(spec('attempt'),()=>{}),/REQUEST_ALREADY_COMPLETED/);assert.equal(calls,1);assert.equal(s.totals(teacher).luna,cost);
 s.finish(teacher,'fail');assert.equal(s.summary(teacher).remaining,2);assert.throws(()=>s.begin(teacher,'fail','fp'),/REPLACEMENT_ID_REQUIRED/);
 s.begin(teacher,'uncertain','fp');const uncertain:ResponsesAdapter=async()=>{throw Error('lost response');};
 await assert.rejects(()=>teacherCostAdapter(uncertain,s,teacher,'uncertain',defaultOpenAIModels.grounding)(spec('unknown'),()=>{}));s.finish(teacher,'uncertain');assert.ok(s.totals(teacher).luna>cost);assert.equal(s.summary(teacher).used,0);
});
test('first preparation is internal Terra usage; cached reuse adds zero Terra and one successful document',async t=>{
 const path=setup(t),s=usageStore(path,config);t.after(()=>s.close());let terraCalls=0,lunaCalls=0;
 const fake:ResponsesAdapter=async(call,measure)=>{call.model===defaultOpenAIModels.grounding?terraCalls++:lunaCalls++;measure({inputTokens:10,outputTokens:5});return {};};
 s.begin(teacher,'first','fp');const first=teacherCostAdapter(fake,s,teacher,'first',defaultOpenAIModels.grounding);
 await first(spec('prepare',defaultOpenAIModels.grounding),()=>{});await first(spec('generate'),()=>{});s.finish(teacher,'first',fixture());
 const terra=s.totals(teacher).terra;assert.ok(terra>0);
 s.begin(teacher,'reuse','fp');await teacherCostAdapter(fake,s,teacher,'reuse',defaultOpenAIModels.grounding)(spec('cached-generate'),()=>{});s.finish(teacher,'reuse',fixture());
 assert.equal(s.totals(teacher).terra,terra);assert.equal(terraCalls,1);assert.equal(lunaCalls,2);assert.equal(s.summary(teacher).used,2);
});
test('durable real account identity and onboarding survive logout/login; passwords and session tokens are hashed',async t=>{
 const path=setup(t),db=openProfileDb(path),input={email:'Teacher@Example.test',password:'a-unique-password-123',name:'معلمة'};
 let token=await db.credentials(input,true);const id=db.getCurrentUser(token)!.id;
 assert.equal(db.getCurrentTeacherProfile({id})!.account.setup.completed,false);
 db.replaceProfile({id},{...emptySetup,step:4,completed:true,school:'مدرستي',teachingPairs:['grade-08/science']},readTeacherCatalog());db.signOut(token);db.close();
 const again=openProfileDb(path);token=await again.credentials({...input,email:input.email.toLowerCase()},false);
 assert.equal(again.getCurrentUser(token)?.id,id);assert.equal(again.getCurrentTeacherProfile({id})?.account.setup.completed,true);assert.equal(again.getCurrentTeacherProfile({id})?.account.setup.school,'مدرستي');
 await assert.rejects(()=>again.credentials({...input,password:'incorrect-password'},false));
 const s=usageStore(path,config);s.begin(id,'persist','fp');s.finish(id,'persist',fixture());s.close();again.close();
 const reopened=usageStore(path,config);assert.equal(reopened.summary(id).remaining,1);reopened.close();
 const sql=new DatabaseSync(path);const row=sql.prepare('SELECT * FROM teacher_credentials WHERE teacher_id=?').get(id)!;assert.notEqual(row.password_hash,input.password);assert.equal(String(row.password_hash).length,128);assert.equal(sql.prepare('SELECT 1 FROM local_sessions WHERE token_hash=?').get(token),undefined);sql.close();
});
test('explicit server admin override is owner-scoped and still audits usage',t=>{
 const path=setup(t),s=usageStore(path,{...config,trialLimit:1,costCeiling:0,overrideIds:[teacher]});t.after(()=>s.close());
 for(let i=0;i<2;i++){const key=randomUUID();s.begin(teacher,key,'fp');s.reserve(teacher,key,key,'terra',10);s.settle(teacher,key,10);s.finish(teacher,key,fixture());}
 assert.equal(s.summary(teacher).used,2);assert.equal(s.totals(teacher).terra,20);assert.equal(s.summary(teacher).canGenerate,true);
 assert.throws(()=>s.begin('local-teacher-2','no-override','fp'),/TEACHER_COST_LIMIT/);
});

test('busy before provider work permits same-key retry; spent or uncertain attempts cannot be released',t=>{
 const path=setup(t),s=usageStore(path,config);t.after(()=>s.close());
 s.begin(teacher,'busy','fp');assert.equal(s.releaseNoWork(teacher,'busy'),true);assert.equal(s.begin(teacher,'busy','fp'),null);
 s.reserve(teacher,'busy','attempt','terra',10);assert.equal(s.releaseNoWork(teacher,'busy'),false);s.settle(teacher,'attempt');assert.equal(s.releaseNoWork(teacher,'busy'),false);
 s.finish(teacher,'busy');assert.equal(s.summary(teacher).used,0);assert.equal(s.totals(teacher).terra,10);
});
test('a bound breach remains audited and fails closed rather than rolling back the measured cost',t=>{
 const path=setup(t),s=usageStore(path,{...config,costCeiling:100});t.after(()=>s.close());s.begin(teacher,'bound','fp');s.reserve(teacher,'bound','attempt','terra',100);
 assert.throws(()=>s.settle(teacher,'attempt',101),/TEACHER_COST_LIMIT/);assert.equal(s.totals(teacher).terra,101);s.finish(teacher,'bound');assert.equal(s.summary(teacher).canGenerate,false);
});

test('beta diagnostics record per-document calls, settled cost, validation reason and teacher-safe message',t=>{
 const path=setup(t),s=usageStore(path,config);t.after(()=>s.close());
 const success=randomUUID();s.begin(teacher,success,'fp');s.reserve(teacher,success,success+'-terra','terra',120);s.settle(teacher,success+'-terra',100);
 s.reserve(teacher,success,success+'-luna','luna',240);s.settle(teacher,success+'-luna',200);s.finish(teacher,success,fixture());
 s.recordDiagnostic(teacher,{requestId:success,task:'worksheet',startedAt:'2026-12-06T10:00:00.000Z',outcome:'succeeded',artifactId:'artifact-beta'});
 const failed=randomUUID();s.begin(teacher,failed,'fp2');s.reserve(teacher,failed,failed+'-luna','luna',50);s.settle(teacher,failed+'-luna',40);s.finish(teacher,failed);
 s.recordDiagnostic(teacher,{requestId:failed,task:'exam',documentType:'monthly_exam',startedAt:'2026-12-06T10:01:00.000Z',outcome:'failed',failureReason:'invalid_output',validationReason:'assessment_schema',userMessage:'لم يصل مستند صالح للتحرير.'});
 const db=new DatabaseSync(path);try{
  const rows=db.prepare('SELECT * FROM teacher_generation_diagnostics WHERE teacher_id=? ORDER BY started_at').all(teacher) as Record<string,unknown>[];
  assert.equal(rows.length,2);assert.equal(rows[0]!.outcome,'succeeded');assert.equal(rows[0]!.terra_calls,1);assert.equal(rows[0]!.luna_calls,1);
  assert.equal(rows[0]!.terra_cost_micro_usd,100);assert.equal(rows[0]!.luna_cost_micro_usd,200);assert.equal(rows[0]!.artifact_id,'artifact-beta');
  assert.equal(rows[1]!.outcome,'failed');assert.equal(rows[1]!.failure_reason,'invalid_output');assert.equal(rows[1]!.validation_reason,'assessment_schema');
  assert.equal(rows[1]!.user_message,'لم يصل مستند صالح للتحرير.');assert.equal(Object.keys(rows[1]!).some(key=>/model|provider|api.?key|prompt/i.test(key)),false);
 }finally{db.close();}
});
