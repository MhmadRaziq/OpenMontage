import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { demoTeacherCatalog } from '../server/local/demo-catalog.ts';
import { readTeacherCatalog } from '../server/local/profile-db.ts';
import { developmentGenerationCapability,developmentGrounding,developmentPackKeys,developmentProviderRequestId } from '../server/local/development-generation.ts';
import { developmentContextAllowed, developmentSelectionAllowed } from '../src/data/development-generation.ts';
import { defaultConfig } from '../src/lib/generation.ts';
import { getBookForAssignment } from '../server/curriculum/books.ts';
import { developmentLessonPreparationRequest } from '../server/local/prepare-development-packs.ts';
import type { Principal } from '../server/curriculum/teacher-access.ts';
const demo=demoTeacherCatalog(readTeacherCatalog());
const principal:Principal={id:'local-teacher-1',local:true,catalog:demo.tree,teachingPairs:[demo.pair]};
const unit=demo.outline.find(u=>u.pageStart===63)!,lesson=unit.lessons.find(l=>l.pageStart===67)!;
const selection={...demo.coordinates,unitId:unit.id,lessonId:lesson.id};
const hash=()=>createHash('sha256').update(readFileSync('curriculum-data/catalog/assignments.json')).digest('hex');
for(const task of ['worksheet','exam','lesson_plan'] as const)test(`DEV ${task} prepares real image-only scope and refuses missing pack`,()=>{
 const before=hash();const config=defaultConfig(task,lesson.id);
 const scope=developmentGrounding({task,selection,config},principal,true);
 assert.equal(scope.context.task,task);assert.equal(scope.context.anchor.grade.id,'grade-11');
 assert.equal(scope.provenance.pdfSha256,demo.book.file.sha256);
 assert.deepEqual(scope.provenance.physicalPages,Array.from({length:28},(_,i)=>67+i));
 assert.equal(scope.context.anchor.currentApplicability,'CURRENT_UNCONFIRMED');
 assert.ok(scope.pages.every(p=>p.textSource==='NONE'&&!p.text));
 assert.ok(scope.context.lessons.every(l=>!l.approval.textApproved&&!l.approval.boundaryApproved));
 assert.throws(()=>developmentPackKeys(scope,'/nonexistent/readonly-test.sqlite3'),/cached_grounding_pack_missing/);
 assert.equal(hash(),before);
});
test('capability is account/DEV/book-scoped; production publication remains blocked',()=>{
 const cap=developmentGenerationCapability(principal,true);assert.ok(cap);
 assert.equal(developmentContextAllowed(cap,{...selection,lessonId:undefined},principal.id),true);
 assert.equal(developmentSelectionAllowed(cap,{...selection,lessonId:undefined},principal.id),false);
 assert.equal(developmentSelectionAllowed(cap,selection,principal.id),true);
 assert.equal(developmentSelectionAllowed(cap,selection,'local-teacher-2'),false);
 assert.equal(developmentSelectionAllowed(cap,{...selection,assignmentId:'other'},principal.id),false);
 for(const p of [{...principal,id:'local-teacher-2'},{...principal,local:undefined},{...principal,catalog:undefined}])assert.equal(developmentGenerationCapability(p,true),undefined);
 assert.equal(developmentGenerationCapability(principal,false),undefined);
 assert.throws(()=>developmentGrounding({task:'worksheet',selection,config:defaultConfig('worksheet',lesson.id)},principal,false));
 assert.equal(getBookForAssignment(demo.row.assignmentId),undefined);
 const old=process.env.NODE_ENV;process.env.NODE_ENV='production';try{assert.equal(developmentGenerationCapability(principal,true),undefined);}finally{if(old===undefined)delete process.env.NODE_ENV;else process.env.NODE_ENV=old;}
});
test('forged lesson and cross-scope IDs cannot borrow this DEV capability',()=>{
 assert.throws(()=>developmentGrounding({task:'worksheet',selection:{...selection,lessonId:'invented'},config:defaultConfig('worksheet','invented')},principal,true),e=>(e as {code?:string}).code==='source_missing');
 assert.throws(()=>developmentGrounding({task:'worksheet',selection,config:defaultConfig('worksheet','lesson-01-01')},principal,true));
});

test('on-demand preparation retains the exact Grade 11 lesson path when rebuilding its request',()=>{
 const targetUnit=demo.outline.find(u=>u.lessons.some(l=>l.title==='توظيف الخوارزميات لإيجاد حلول برمجية'))!;
 const target=targetUnit.lessons.find(l=>l.title==='توظيف الخوارزميات لإيجاد حلول برمجية')!;
 const targetSelection={...demo.coordinates,unitId:targetUnit.id,lessonId:target.id};
 const scope=developmentGrounding({task:'worksheet',selection:targetSelection,config:defaultConfig('worksheet',target.id)},principal,true);
 const rebuilt=developmentLessonPreparationRequest(scope,target.id);
 assert.deepEqual(rebuilt.selection,{...scope.context.input.selection,gradeId:'grade-11',branchId:demo.row.branchId,
  specializationId:demo.row.specializationId,semester:0,subjectId:demo.row.subjectId,assignmentId:demo.row.assignmentId,
  unitId:targetUnit.id,lessonId:target.id});
 const preparedScope=developmentGrounding(rebuilt,principal,true);
 assert.equal(preparedScope.context.anchor.lesson?.id,target.id);
 assert.equal(preparedScope.context.anchor.unit?.id,targetUnit.id);
 assert.deepEqual(preparedScope.lessons.map(l=>l.pages),scope.lessons.map(l=>l.pages));
});

test('only a machine-valid pack for the exact PDF/lesson/pages can unlock the real path',async t=>{
 const {mkdtempSync,rmSync}=await import('node:fs');const {tmpdir}=await import('node:os');const {join}=await import('node:path');
 const {openAIPilotStore}=await import('../server/local/openai-ledger.ts');const {packIdentity}=await import('../server/curriculum/grounding-pack.ts');
 const dir=mkdtempSync(join(tmpdir(),'grade11-pack-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));const path=join(dir,'test.sqlite3');
 const scope=developmentGrounding({task:'worksheet',selection,config:defaultConfig('worksheet',lesson.id)},principal,true);
 const identity=packIdentity(scope,scope.lessons[0],scope.pages,'gpt-6.1-terra');
 const pack={...identity,generatedAt:new Date().toISOString(),concepts:[{id:'fixture',label:'مفهوم اختبار',explanation:'وصف للاختبار المعزول',sourcePages:[67]}],facts:[],definitions:[],relationships:[],scientificNotation:[],tables:[],figures:[],learningObjectivesSuggested:[],questionOpportunities:[]};
 const store=openAIPilotStore(path);t.after(()=>store.close());
 const put=(key:string,value:unknown)=>{assert.ok(store.claim(key,'fixture-lease'));assert.ok(store.store(key,'fixture-lease',JSON.stringify(value)));};
 put('invalid',{...pack,key:'invalid',concepts:[]});
 put('foreign',{...pack,key:'foreign',pdfSha256:'different'});
 put('wrong-pages',{...pack,key:'wrong-pages',physicalPages:[67]});
 assert.throws(()=>developmentPackKeys(scope,path),/cached_grounding_pack_missing/);
 put(identity.key,pack);assert.deepEqual(developmentPackKeys(scope,path),{[lesson.id]:identity.key});
});

test('invalid cached source and unavailable pages block before the fake grounding adapter',async t=>{
 const {mkdtempSync,rmSync}=await import('node:fs');const {tmpdir}=await import('node:os');const {join}=await import('node:path');
 const {openAIPilotStore}=await import('../server/local/openai-ledger.ts');const {packIdentity}=await import('../server/curriculum/grounding-pack.ts');
 const {prepareDevelopmentLessonPacks}=await import('../server/local/prepare-development-packs.ts');const {defaultOpenAIModels}=await import('../server/openai-responses.ts');
 const dir=mkdtempSync(join(tmpdir(),'grade11-invalid-source-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));const path=join(dir,'profile.sqlite3');
 const targetUnit=demo.outline.find(u=>u.lessons.some(l=>l.title==='توظيف الخوارزميات لإيجاد حلول برمجية'))!,target=targetUnit.lessons.find(l=>l.title==='توظيف الخوارزميات لإيجاد حلول برمجية')!;
 const targetScope=developmentGrounding({task:'worksheet',selection:{...demo.coordinates,unitId:targetUnit.id,lessonId:target.id},config:defaultConfig('worksheet',target.id)},principal,true);
 let terraCalls=0;const settings={authorizedExternalUse:true,allowUnreviewed:true,limits:{pages:36,images:36,chars:24000},cachedOpenAI:{models:defaultOpenAIModels,adapter:async()=>{terraCalls++;throw Error('fake provider should not be reached');}}};
 const sourceIO={prepare:async()=>{throw new Error('source should not be prepared for invalid cache');},verify:async()=>{}};
 const store=openAIPilotStore((await import('../server/local/visual-artifacts.ts')).visualDbPath(path));t.after(()=>store.close());
 const identity=packIdentity(targetScope,targetScope.lessons[0],targetScope.pages,defaultOpenAIModels.grounding),lease='invalid-fixture-lease';
 assert.ok(store.claim(identity.key,lease));assert.ok(store.store(identity.key,lease,JSON.stringify({...identity,concepts:[]})));
 await assert.rejects(prepareDevelopmentLessonPacks(targetScope,principal,settings,path,sourceIO),e=>(e as {code?:string}).code==='invalid_grounding_pack');
 assert.equal(terraCalls,0);
 const missingSourceIO={prepare:async()=>{const {GenerationError}=await import('../src/lib/generation-contract.ts');throw new GenerationError('source_missing');},verify:async()=>{}};
 const cleanPath=join(dir,'clean.sqlite3');await assert.rejects(prepareDevelopmentLessonPacks(targetScope,principal,settings,cleanPath,missingSourceIO),e=>(e as {code?:string}).code==='source_missing');
 assert.equal(terraCalls,0);
});

test('new local worksheet requests with the same settings have separate provider identities',()=>{
 const base={scopeRequestId:'same-settings',evidenceVersion:'v1',task:'worksheet' as const,teacherId:'teacher-1',requestToken:'request-1'};
 const first=developmentProviderRequestId(base);
 assert.equal(developmentProviderRequestId({...base}),first);
 assert.notEqual(developmentProviderRequestId({...base,requestToken:'request-2'}),first);
 assert.notEqual(developmentProviderRequestId({...base,teacherId:'teacher-2'}),first);
 const exam={...base,task:'exam' as const};
 assert.equal(developmentProviderRequestId({...exam,requestToken:'request-2'}),developmentProviderRequestId(exam));
});
