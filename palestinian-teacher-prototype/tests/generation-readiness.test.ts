import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';import {join} from 'node:path';
import {Readable} from 'node:stream';import type {IncomingMessage,ServerResponse} from 'node:http';
import {demoTeacherCatalog} from '../server/local/demo-catalog.ts';
import {readTeacherCatalog} from '../server/local/profile-db.ts';
import {developmentGrounding,developmentPackKeys} from '../server/local/development-generation.ts';
import {inspectGenerationReadiness,requireReadyPackKeys} from '../server/curriculum/generation-readiness.ts';
import {openAIPilotStore} from '../server/local/openai-ledger.ts';
import {packIdentity} from '../server/curriculum/grounding-pack.ts';
import {defaultConfig} from '../src/lib/generation.ts';
import {readGenerationReadiness} from '../src/data/textbook-pilot.ts';
import {canGenerateFromReadiness,canRetryGenerationFailure} from '../src/data/generation-readiness.ts';
import {booksHttp} from '../server/curriculum/books.ts';
const demo=demoTeacherCatalog(readTeacherCatalog()),unit=demo.outline.find(u=>u.pageStart===63)!,selected=unit.lessons.slice(0,2);
const principal={id:'local-teacher-1',local:true as const,catalog:demo.tree,teachingPairs:[demo.pair,demo.practical.pair]};
const config={...defaultConfig('worksheet',selected[0].id),lessonIds:selected.map(l=>l.id)};
const request={task:'worksheet' as const,selection:{...demo.coordinates,unitId:unit.id,lessonId:selected[0].id},config};
const scope=developmentGrounding(request,principal,true);
function fixture(t:any){const dir=mkdtempSync(join(tmpdir(),'readiness-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));const path=join(dir,'cache.sqlite3');const store=openAIPilotStore(path);t.after(()=>store.close());return {path,store};}
function pack(index:number){const lesson=scope.lessons[index];return {...packIdentity(scope,lesson,scope.pages.filter(p=>lesson.pages.includes(p.physicalPage)),'gpt-6.1-terra'),generatedAt:new Date().toISOString(),concepts:[{id:'fixture',label:'مفهوم',explanation:'بيانات اختبار معزولة',sourcePages:[lesson.pages[0]]}],facts:[],definitions:[],relationships:[],scientificNotation:[],tables:[],figures:[],learningObjectivesSuggested:[],questionOpportunities:[]};}
function put(store:ReturnType<typeof openAIPilotStore>,index:number,invalid=false){const p=pack(index);if(invalid)p.concepts=[];assert.ok(store.claim(p.key,'fixture'));assert.ok(store.store(p.key,'fixture',JSON.stringify(p)));return p;}
test('all selected lessons inspected with exact title/unit/pages; no DB created when absent',()=>{
 const path='/nonexistent/readiness.sqlite3',result=inspectGenerationReadiness(scope,path,{developmentOverride:true});
 assert.equal(result.ready,false);assert.equal(result.lessons.length,2);assert.ok(result.lessons.every(l=>l.status==='MISSING_GROUNDING_PACK'));
 assert.equal(result.lessons[1].lessonTitle,selected[1].title);assert.equal(result.lessons[1].unitTitle,unit.title);assert.deepEqual(result.lessons[1].pages,scope.lessons[1].pages);assert.equal(existsSync(path),false);
});
test('READY plus INVALID_PACK reports both, preserves strict validation and does not stop early',t=>{
 const {path,store}=fixture(t);put(store,0);put(store,1,true);
 const result=inspectGenerationReadiness(scope,path,{developmentOverride:true});assert.deepEqual(result.lessons.map(l=>l.status),['READY','INVALID_PACK']);assert.equal(result.ready,false);assert.throws(()=>requireReadyPackKeys(result));assert.throws(()=>developmentPackKeys(scope,path));
});
test('all matching valid packs proceed through the same production lookup',t=>{
 const {path,store}=fixture(t),a=put(store,0),b=put(store,1);const result=inspectGenerationReadiness(scope,path,{developmentOverride:true});
 assert.equal(result.ready,true);assert.deepEqual(developmentPackKeys(scope,path),{[selected[0].id]:a.key,[selected[1].id]:b.key});
});
test('unconfirmed book blocked normally; DEV override still requires a valid pack',t=>{
 const {path,store}=fixture(t);put(store,0);assert.ok(inspectGenerationReadiness(scope,path,{reviewed:()=>true}).lessons.every(l=>l.status==='BOOK_UNCONFIRMED'));
 assert.deepEqual(inspectGenerationReadiness(scope,path,{developmentOverride:true}).lessons.map(l=>l.status),['READY','MISSING_GROUNDING_PACK']);
});
test('confirmed book still requires fresh reviews independently for each selected lesson',t=>{
 const {path,store}=fixture(t);put(store,0);put(store,1);const confirmed=structuredClone(scope);confirmed.context.anchor.currentApplicability='CURRENT_CONFIRMED';
 const result=inspectGenerationReadiness(confirmed,path,{reviewed:id=>id===selected[0].id});assert.deepEqual(result.lessons.map(l=>l.status),['READY','SOURCE_UNREVIEWED']);
});
test('shared PDF cannot borrow another subject pack',t=>{
 const {path,store}=fixture(t);put(store,0);put(store,1);
 const practical=developmentGrounding({...request,selection:{...demo.practical.coordinates,unitId:unit.id,lessonId:selected[0].id}},principal,true);
 assert.ok(inspectGenerationReadiness(practical,path,{developmentOverride:true}).lessons.every(l=>l.status==='MISSING_GROUNDING_PACK'));
});
test('wrong pages remain invalid; an invalid record cannot hide a valid matching pack',t=>{
 const {path,store}=fixture(t);const p=pack(0);p.physicalPages=[67];assert.ok(store.claim('wrong-pages','fixture'));assert.ok(store.store('wrong-pages','fixture',JSON.stringify({...p,key:'wrong-pages'})));
 assert.equal(inspectGenerationReadiness(scope,path,{developmentOverride:true}).lessons[0].status,'INVALID_PACK');put(store,0);
 assert.equal(inspectGenerationReadiness(scope,path,{developmentOverride:true}).lessons[0].status,'READY');
});
test('authenticated read-only readiness API inspects every lesson; no store/reservation/provider created',async t=>{
 const {path}=fixture(t);const profile=join(path,'..','profile.sqlite3');let status=0;let body:any;
 const req=Object.assign(Readable.from([JSON.stringify(request)]),{url:'/api/grounding/readiness',method:'POST',socket:{remoteAddress:'127.0.0.1'},headers:{host:'127.0.0.1',origin:'http://127.0.0.1','content-type':'application/json'}}) as unknown as IncomingMessage;
 const res={writeHead(code:number){status=code;},end(value:string){body=JSON.parse(value);}} as unknown as ServerResponse;
 await booksHttp(req,res,()=>assert.fail('route not handled'),async()=>principal,{profileDb:profile,developmentGeneration:true});
 assert.equal(status,200);assert.equal(body.ready,false);assert.equal(body.lessons.length,2);assert.equal(existsSync(profile+'.artifacts.sqlite3'),false);assert.equal('keys' in body,false);
 const parsed=await readGenerationReadiness(request,async()=>Response.json(body));
 assert.equal(parsed.lessons[0].lessonTitle,selected[0].title);assert.deepEqual(parsed.lessons[0].pages,scope.lessons[0].pages);
});
test('client rejects omitted, duplicate and contradictory readiness results',async()=>{
 for(const result of [{ready:true,lessons:[]},{ready:true,lessons:[{lessonId:selected[0].id,status:'READY'},{lessonId:selected[0].id,status:'READY'}]},{ready:true,lessons:selected.map(l=>({lessonId:l.id,status:'INVALID_PACK'}))}]){
  await assert.rejects(readGenerationReadiness(request,async()=>Response.json(result)),/invalid_output/);
 }
});


test('unrelated failed cache records with NULL or non-object payload cannot crash or block selected lessons',t=>{
 const {path,store}=fixture(t);assert.ok(store.claim('unrelated-failed-grounding','fixture'));
 for(const [key,value] of [['json-null','null'],['json-array','[]'],['json-number','1'],['json-string','"failed"']]){
  assert.ok(store.claim(key,'fixture'));assert.ok(store.store(key,'fixture',value));
 }
 const before=JSON.stringify(store.read('unrelated-failed-grounding'));
 assert.ok(inspectGenerationReadiness(scope,path,{developmentOverride:true}).lessons.every(l=>l.status==='MISSING_GROUNDING_PACK'));
 put(store,0);put(store,1);
 assert.equal(inspectGenerationReadiness(scope,path,{developmentOverride:true}).ready,true);
 assert.equal(JSON.stringify(store.read('unrelated-failed-grounding')),before);
});
test('matching failed cache record with NULL payload is INVALID_PACK while every other lesson is still inspected',t=>{
 const {path,store}=fixture(t),identity=pack(0);assert.ok(store.claim(identity.key,'fixture'));put(store,1);
 const before=JSON.stringify(store.read(identity.key));
 const result=inspectGenerationReadiness(scope,path,{developmentOverride:true});
 assert.deepEqual(result.lessons.map(l=>l.status),['INVALID_PACK','READY']);assert.equal(result.ready,false);
 assert.equal(JSON.stringify(store.read(identity.key)),before);assert.throws(()=>requireReadyPackKeys(result));
});

test('preparation capability never treats invalid or unreviewed sources as ready',async()=>{
 const rows=scope.lessons.map(l=>({lessonId:l.id,lessonTitle:l.title,unitTitle:'الوحدة',pages:[...l.pages],status:'MISSING_GROUNDING_PACK'}));
 const result=await readGenerationReadiness(request,async()=>Response.json({ready:false,canPrepare:true,lessons:rows}));assert.equal(result.ready,false);assert.equal(result.canPrepare,true);
 for(const status of ['INVALID_PACK','SOURCE_UNREVIEWED','BOOK_UNCONFIRMED'])await assert.rejects(readGenerationReadiness(request,async()=>Response.json({ready:false,canPrepare:true,lessons:rows.map(l=>({...l,status}))})),/invalid_output/);
 await assert.rejects(readGenerationReadiness(request,async()=>Response.json({ready:false,canPrepare:'yes',lessons:rows})),/invalid_output/);
});

test('generation eligibility and retry action follow readiness and transient failure only',()=>{
 assert.equal(canGenerateFromReadiness({ready:true,lessons:[]}),true);
 assert.equal(canGenerateFromReadiness({ready:false,canPrepare:true,lessons:[]}),true);
 assert.equal(canGenerateFromReadiness({ready:false,lessons:[]}),false);
 assert.equal(canGenerateFromReadiness(null),false);
 for(const code of ['network_error','backend_unavailable','backend_busy','ai_timeout','provider_rate_limited','model_error'])assert.equal(canRetryGenerationFailure(code),true);
 for(const code of ['source_missing','invalid_grounding_pack','cached_grounding_pack_missing','provider_unconfigured','TEACHER_QUOTA_EXHAUSTED'])assert.equal(canRetryGenerationFailure(code),false);
});
