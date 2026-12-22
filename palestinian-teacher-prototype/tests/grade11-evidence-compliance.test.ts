import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {developmentGrounding} from '../server/local/development-generation.ts';
import {demoTeacherCatalog} from '../server/local/demo-catalog.ts';
import {readTeacherCatalog} from '../server/local/profile-db.ts';
import {defaultConfig} from '../src/lib/generation.ts';
import {sectionTypes,timedSections} from '../src/lib/generation-contract.ts';
import {packIdentity,type LessonGroundingPack} from '../server/curriculum/grounding-pack.ts';
import {buildCachedGenerationSpec,checkedDraft,normalizeEvidencePageAssociations,repairEvidenceDraft,generationEvidenceRegistry,generateCachedOpenAI} from '../server/curriculum/cached-openai.ts';
import {defaultOpenAIModels} from '../server/openai-responses.ts';
import {nvidiaGenerationModel} from '../server/nvidia-model.ts';
import {openAIPilotStore} from '../server/local/openai-ledger.ts';
function fixture(plan=false){
 const d=demoTeacherCatalog(readTeacherCatalog()),u=d.outline.find(u=>u.pageStart===63)!,l=u.lessons.find(l=>l.pageStart===67)!;
 const config=defaultConfig(plan?'lesson_plan':'worksheet',l.id);if(plan)config.duration=60;config.target=2;config.rows=config.rows.map(r=>({...r,enabled:r.type==='mcq',count:2,marks:1}));
 const scope=developmentGrounding({task:plan?'lesson_plan':'worksheet',selection:{...d.coordinates,unitId:u.id,lessonId:l.id},config},{id:'local-teacher-1',local:true,teachingPairs:[d.pair],catalog:d.tree},true);
 const pack:LessonGroundingPack={...packIdentity(scope,scope.lessons[0],scope.pages,defaultOpenAIModels.grounding),generatedAt:new Date().toISOString(),concepts:[{id:'a',label:'مفهوم س',explanation:'تفسير للاختبار',sourcePages:[67]},{id:'b',label:'مفهوم ص',explanation:'تفسير آخر للاختبار',sourcePages:[68]}],facts:[],definitions:[],relationships:[],scientificNotation:[],tables:[],figures:[],learningObjectivesSuggested:[],questionOpportunities:[]};
 const ids=generationEvidenceRegistry([pack]).map(e=>e.id);
 const question=(i:number)=>({type:'mcq',marks:1,lessonId:l.id,prompt:i?'اختر الوصف الصحيح للمفهوم الثاني.':'حدد الخيار الموافق للمفهوم الأول.',options:['مفهوم س','مفهوم ص','مفهوم ع','مفهوم ل'],answer:i?'مفهوم ص':'مفهوم س',rubric:'علامة للخيار المدعوم.',expression:null,sourcePages:[67+i],sourceEvidence:[ids[i]],answerEvidence:[ids[i]],requiresVisualContext:false});
 const raw={title:'ورقة اختبار الأدلة',instructions:'أجب بالاستناد إلى الأدلة.',insufficientSource:false,lowConfidence:false,groundingSuspect:false,questions:[question(0),question(1)]};
 return {scope,pack,ids,raw,question};
}
test('schema enumerates only canonical IDs and requires nonempty source and answer evidence',()=>{
 const {scope,pack,ids}=fixture();const spec=buildCachedGenerationSpec(scope,[pack],defaultOpenAIModels.generation);
 const schema=spec.schema as any;const q=schema.properties.questions.items.properties;
 assert.deepEqual(q.sourceEvidence.items.enum,ids);assert.deepEqual(q.answerEvidence.items.enum,ids);assert.equal(q.sourceEvidence.minItems,1);assert.equal(q.answerEvidence.minItems,1);
 const input=JSON.stringify(spec.input);assert.ok(input.includes('allowedEvidenceIds'));assert.ok(input.includes('nonCitableCollections'));assert.ok(!ids.some(id=>id.includes(':definition:')));
});
test('unknown, missing, duplicate and foreign-lesson refs remain rejected locally',()=>{
 const {scope,pack,raw,ids}=fixture();for(const refs of [[],['invented'],[ids[0],ids[0]],['foreign:concept:a']]){
  const bad=structuredClone(raw);bad.questions[0].sourceEvidence=refs;assert.throws(()=>checkedDraft(bad,scope,[pack]),/unsupported_evidence/);
 }
});
test('one bad question triggers one single-item repair; original and valid sibling remain unchanged',async()=>{
 const {scope,pack,raw,ids,question}=fixture();raw.questions[1].sourceEvidence=['invented'];const before=JSON.stringify(raw);let calls=0;
 const result=await repairEvidenceDraft(raw,scope,[pack],defaultOpenAIModels.generation,async(spec,index,validate)=>{
  calls++;assert.equal(index,1);const schema=spec.schema as any;assert.equal(schema.properties.questions.maxItems,1);assert.deepEqual(schema.properties.questions.items.properties.sourceEvidence.items.enum,ids);
  const repaired={...raw,questions:[question(1)]};validate(repaired);return repaired;
 });
 assert.equal(calls,1);assert.deepEqual(result.repairedItems,[2]);assert.equal(JSON.stringify(raw),before);assert.equal(result.document.questions[0].prompt,raw.questions[0].prompt);assert.equal(result.document.questions[0].answer,raw.questions[0].answer);
});
test('a still-invalid repair fails without remapping or another retry',async()=>{
 const {scope,pack,raw}=fixture();raw.questions[0].sourceEvidence=['invented'];let calls=0;
 await assert.rejects(()=>repairEvidenceDraft(raw,scope,[pack],defaultOpenAIModels.generation,async()=>{calls++;return {...raw,questions:[raw.questions[0]]};}),/unsupported_evidence/);assert.equal(calls,1);
});
test('type/marks changes and whole-document repair responses are rejected',async()=>{
 for(const kind of ['marks','whole']){const {scope,pack,raw,question}=fixture();raw.questions[1].sourceEvidence=['invented'];
  await assert.rejects(()=>repairEvidenceDraft(raw,scope,[pack],defaultOpenAIModels.generation,async()=>({...raw,questions:kind==='whole'?[question(0),question(1)]:[{...question(1),marks:2}]})),/invalid_output/);
 }
});
test('already-valid response makes no repair call; structural errors are not evidence retries',async()=>{
 const {scope,pack,raw}=fixture();const invoke=async()=>{throw Error('must not call');};assert.deepEqual((await repairEvidenceDraft(raw,scope,[pack],defaultOpenAIModels.generation,invoke)).repairedItems,[]);
 const bad={...raw,questions:[]};await assert.rejects(()=>repairEvidenceDraft(bad,scope,[pack],defaultOpenAIModels.generation,invoke),/invalid_output/);
});
test('section evidence repair returns only that section and preserves timing/siblings',async()=>{
 const {scope,pack,raw,ids}=fixture(true);const sections=sectionTypes.map(type=>({type,title:'عنوان المقطع',text:type==='materials'?'سبورة، أوراق.':'نص مدعوم للاختبار.',minutes:timedSections.includes(type)?scope.context.config.duration/4:null,sourcePages:[67],sourceEvidence:[ids[0]],requiresVisualContext:false}));
 const original={...raw,questions:[],sections};original.sections[1].sourceEvidence=['invented'];let calls=0;
 const result=await repairEvidenceDraft(original,scope,[pack],defaultOpenAIModels.generation,async(spec,index)=>{calls++;assert.equal(index,1);assert.equal((spec.schema as any).properties.sections.maxItems,1);return {...raw,sections:[{...sections[1],sourceEvidence:[ids[0]]}]};});
 assert.equal(calls,1);assert.deepEqual(result.repairedItems,[2]);assert.equal(result.document.sections[0].text,sections[0].text);
});
test('cached generation uses one full call then only the failed question; no Terra/fallback/persistence on bad evidence',async t=>{
 const {scope,pack,raw,question}=fixture();raw.questions[1].answerEvidence=['invented'];
 const dir=mkdtempSync(join(tmpdir(),'evidence-repair-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));const store=openAIPilotStore(join(dir,'test.sqlite3'));t.after(()=>store.close());assert.ok(store.claim(pack.key,'lease'));assert.ok(store.store(pack.key,'lease',JSON.stringify(pack)));
 const ops:string[]=[];
 const artifact=await generateCachedOpenAI(scope,'',{pages:36,images:36,chars:24000},defaultOpenAIModels,async spec=>{
  assert.equal(spec.model,defaultOpenAIModels.generation);ops.push(spec.generationRequestId!.includes(':repair:')?'repair':'generate');
  return ops.length===1?raw:{...raw,questions:[question(1)]};
 },store,'local-teacher-1',{cachedPackKeys:{[pack.lessonId]:pack.key},singleGenerationAttempt:true,legacyWorksheetPilotQuality:false,targetedEvidenceRepair:true});
 assert.deepEqual(ops,['generate','repair']);assert.equal(artifact.questions.length,2);assert.ok(artifact.generationMeta?.quality);assert.equal(artifact.generationMeta?.reviewStatus,'HUMAN_REVIEW_REQUIRED');
});
test('answer page mismatch is caught before quality/persistence and repairs only the affected question',async()=>{
 const {scope,pack,raw,ids,question}=fixture();
 raw.questions[1].sourcePages=[67,68];raw.questions[1].sourceEvidence=[ids[0],ids[1]];
 // All IDs exist, but the answer supports only page 68; page 67 is unsupported for that field.
 assert.throws(()=>checkedDraft(raw,scope,[pack]),/unsupported_evidence/);
 let calls=0;
 const fixed=await repairEvidenceDraft(raw,scope,[pack],defaultOpenAIModels.generation,async(spec,index)=>{
  calls++;assert.equal(index,1);assert.equal((spec.schema as any).properties.questions.maxItems,1);
  return {...raw,questions:[question(1)]};
 });
 assert.equal(calls,1);assert.deepEqual(fixed.repairedItems,[2]);assert.deepEqual(fixed.document.questions[1].sources,[{page:68,printedPage:undefined}]);assert.equal(raw.questions[1].sourcePages.length,2);
});

test('page-only normalization trims unsupported pages and irrelevant valid refs without changing teaching content',()=>{
 const {scope,pack,raw,ids}=fixture();raw.questions[1].sourcePages=[67,68];raw.questions[1].sourceEvidence=[ids[0],ids[1]];
 const before=JSON.stringify(raw);const normalized=normalizeEvidencePageAssociations(raw,scope,[pack]);
 assert.equal(JSON.stringify(raw),before);assert.equal(normalized.fixes.length,1);
 const q=normalized.raw!.questions![1];assert.deepEqual(q.sourcePages,[68]);assert.deepEqual(q.sourceEvidence,[ids[1]]);assert.deepEqual(q.answerEvidence,[ids[1]]);
 for(const field of ['prompt','answer','options','marks','type','rubric'])assert.deepEqual(q[field],(raw.questions[1] as any)[field]);
 assert.deepEqual(normalized.raw!.questions![0],raw.questions[0]);assert.deepEqual(normalized.fixes[0].removedPages,[67]);assert.deepEqual(normalized.fixes[0].sourceEvidenceRemoved,[ids[0]]);
 assert.doesNotThrow(()=>checkedDraft(normalized.raw,scope,[pack]));
});
test('unknown IDs, foreign IDs, empty page intersection and duplicate IDs are never normalized into acceptance',()=>{
 for(const reason of ['unknown','foreign','empty','duplicate']){
  const {scope,pack,raw,ids}=fixture();const q=raw.questions[1];q.sourcePages=[67,68];q.sourceEvidence=[ids[0],ids[1]];
  if(reason==='unknown')q.answerEvidence=['invented'];
  if(reason==='foreign')q.answerEvidence=['another-lesson:concept:b'];
  if(reason==='empty'){q.sourceEvidence=[ids[0]];q.answerEvidence=[ids[1]];}
  if(reason==='duplicate')q.answerEvidence=[ids[1],ids[1]];
  const result=normalizeEvidencePageAssociations(raw,scope,[pack]);assert.deepEqual(result.raw,raw);assert.deepEqual(result.fixes,[]);assert.throws(()=>checkedDraft(result.raw,scope,[pack]),/unsupported_evidence/);
 }
});
test('cached pipeline trims only citation metadata, reaches quality PASS and makes no repair/full retry',async t=>{
 const {scope,pack,raw,ids}=fixture();raw.questions[1].sourcePages=[67,68];raw.questions[1].sourceEvidence=[ids[0],ids[1]];
 const dir=mkdtempSync(join(tmpdir(),'evidence-pages-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));const store=openAIPilotStore(join(dir,'test.sqlite3'));t.after(()=>store.close());assert.ok(store.claim(pack.key,'lease'));assert.ok(store.store(pack.key,'lease',JSON.stringify(pack)));let calls=0;
 const artifact=await generateCachedOpenAI(scope,'',{pages:36,images:36,chars:24000},defaultOpenAIModels,async()=>{calls++;return raw;},store,'local-teacher-1',{cachedPackKeys:{[pack.lessonId]:pack.key},singleGenerationAttempt:true,legacyWorksheetPilotQuality:false,normalizeEvidencePages:true,targetedEvidenceRepair:true});
 assert.equal(calls,1);assert.equal(artifact.generationMeta?.quality?.status,'PASS');assert.equal(artifact.generationMeta?.evidencePageFixes?.length,1);assert.deepEqual(artifact.questions[1].sources?.map(p=>p.page),[68]);assert.equal(artifact.questions[1].prompt,raw.questions[1].prompt);
});

test('a page from another selected lesson triggers item repair alongside invented evidence',async()=>{
 const {scope,pack,raw,question}=fixture();
 const second='other-selected-lesson';
 const secondPage={...scope.pages[0],physicalPage:110};
 scope.pages.push(secondPage);
 scope.provenance.physicalPages.push(110);
 scope.lessons.push({id:second,title:'درس آخر',pages:[110]});
 scope.context.input.config.lessonIds.push(second);
 const secondPack={...pack,lessonId:second,physicalPages:[110],
  concepts:[{...pack.concepts[0],sourcePages:[110]}]};
 const secondEvidence=second+':concept:'+pack.concepts[0].id;
 const validSecond={...question(1),lessonId:second,sourcePages:[110],sourceEvidence:[secondEvidence],answerEvidence:[secondEvidence]};
 raw.questions=[{...question(0),sourceEvidence:['invented']},{...validSecond,sourcePages:[67]}];
 assert.throws(()=>checkedDraft(raw,scope,[pack,secondPack]),/unsupported_evidence/);
 const repaired=await repairEvidenceDraft(raw,scope,[pack,secondPack],defaultOpenAIModels.generation,async(spec,index,validate)=>{
  const schema=spec.schema as {properties:{questions:{items:{properties:{sourcePages:{items:{enum:number[]}}}}}}};
  assert.deepEqual(schema.properties.questions.items.properties.sourcePages.items.enum,index===0?scope.lessons[0].pages:[110]);
  const response={...raw,questions:[index===0?question(0):validSecond]};
  validate(response);
  return response;
 });
 assert.deepEqual(repaired.repairedItems,[1,2]);
 assert.deepEqual(repaired.document.questions.map(q=>q.sources.map(s=>s.page)),[[67],[110]]);
});

test('NVIDIA worksheet retries a wrong mix, then repairs only the unsupported reference and non-Arabic rubric',async t=>{
 const {scope,pack,raw,question}=fixture();
 const dir=mkdtempSync(join(tmpdir(),'worksheet-text-repair-'));
 t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const store=openAIPilotStore(join(dir,'test.sqlite3'));
 t.after(()=>store.close());
 assert.ok(store.claim(pack.key,'lease'));
 assert.ok(store.store(pack.key,'lease',JSON.stringify(pack)));
 raw.questions[0].rubric='Award one mark for the correct answer.';
 raw.questions[1].answerEvidence=['invented'];
 const repaired:number[]=[];
 const attempts:string[]=[];
 const models={...defaultOpenAIModels,generation:nvidiaGenerationModel};
 const artifact=await generateCachedOpenAI(scope,'',{pages:36,images:36,chars:24000},models,async spec=>{
  attempts.push(spec.generationRequestId!);
  if(!spec.generationRequestId!.includes(':repair:')){
   const schema=spec.schema as any;
   assert.equal(schema.properties.questions.minItems,2);
   assert.equal(schema.properties.questions.maxItems,2);
   assert.deepEqual(schema.properties.questions.items.properties.type.enum,['mcq']);
   if(attempts.length===1)return {...raw,questions:[question(0)]};
   assert.match(spec.instructions,/previous draft failed/);
   return raw;
  }
  const index=repaired.length;
  repaired.push(index+1);
  assert.match(spec.instructions,/rubric in Arabic/);
  return {...raw,questions:[question(index)]};
 },store,'local-teacher-1',{
  cachedPackKeys:{[pack.lessonId]:pack.key},singleGenerationAttempt:true,
  legacyWorksheetPilotQuality:false,targetedEvidenceRepair:true,
 });
 assert.deepEqual(repaired,[1,2]);
 assert.equal(attempts.length,4);
 assert.equal(new Set(attempts).size,4);
 assert.deepEqual(artifact.questions.map(q=>[q.type,q.marks,q.rubric]),[
  ['mcq',1,question(0).rubric],['mcq',1,question(1).rubric],
 ]);
 assert.equal(artifact.generationMeta?.provider,'nvidia');
});
