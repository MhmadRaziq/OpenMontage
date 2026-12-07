import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import test from 'node:test';
import {defaultConfig} from '../src/lib/generation.ts';
import {GenerationQualityError} from '../src/lib/generation-quality.ts';
import {demoTeacherCatalog} from '../server/local/demo-catalog.ts';
import {defaultProfileDb,readTeacherCatalog,openProfileDb} from '../server/local/profile-db.ts';
import {prepareDevelopmentSource} from '../server/local/development-source.ts';
import {generateCachedOpenAI} from '../server/curriculum/cached-openai.ts';
import {packIdentity,type LessonGroundingPack} from '../server/curriculum/grounding-pack.ts';
import {openAIPilotStore} from '../server/local/openai-ledger.ts';
import {defaultOpenAIModels,type ResponsesAdapter} from '../server/openai-responses.ts';

const savedResponse=JSON.parse(readFileSync(new URL('./fixtures/grade11-algorithm-failed-luna-response.json',import.meta.url),'utf8')) as any;
const savedPack=JSON.parse(readFileSync(new URL('./fixtures/grade11-algorithm-grounding-pack.json',import.meta.url),'utf8')) as LessonGroundingPack;

async function setup(){
 const catalog=demoTeacherCatalog(readTeacherCatalog());
 const unit=catalog.outline.find(value=>value.lessons.some(lesson=>lesson.title==='توظيف الخوارزميات لإيجاد حلول برمجية'))!;
 const lesson=unit.lessons.find(value=>value.title==='توظيف الخوارزميات لإيجاد حلول برمجية')!;
 const config=defaultConfig('worksheet',lesson.id);config.target=13;
 config.rows=config.rows.map(row=>({...row,enabled:row.type!=='problem',count:row.type==='mcq'?4:3,marks:row.type==='short'?2:1}));
 config.instructions='أنشئ ورقة عمل عربية واضحة للصف الحادي عشر في درس توظيف الخوارزميات لإيجاد حلول برمجية. أربعة اختيار من متعدد بعلامة، وثلاثة صح أو خطأ بعلامة، وثلاث إجابات قصيرة بعلامتين: 10 أسئلة و13 علامة. اختبر تحليل المسألة وبناء خطوات الحل والخوارزمية بلغة الدرس. اجعل كل عبارة صح أو خطأ تختبر فكرة مختلفة؛ لا تكرر العبارة نفسها مع استبدال مصطلح واحد أو قلب الإجابة. كل سؤال وإجابته ومشتتاته يجب أن تستند حصراً إلى حزمة هذا الدرس وصفحاته.';
 const profiles=openProfileDb(defaultProfileDb);const profile=profiles.getCurrentTeacherProfile({id:'local-teacher-1'});profiles.close();
 const principal={id:'local-teacher-1',local:true as const,teachingPairs:profile!.account.setup.teachingPairs,catalog:catalog.tree};
 const prepared=await prepareDevelopmentSource({task:'worksheet',selection:{...catalog.coordinates,unitId:unit.id,lessonId:lesson.id},config},principal);
 const scope=prepared.scope;
 const identity=packIdentity(scope,scope.lessons[0]!,scope.pages,defaultOpenAIModels.grounding);
 const pack={...savedPack,...identity,key:'grade11-algorithm-regression-pack'} as LessonGroundingPack;
 return {scope,lesson,pack};
}

async function replay(t:test.TestContext,response:unknown){
 const {scope,lesson,pack}=await setup();
 const dir=mkdtempSync(join(tmpdir(),'grade11-algorithm-quality-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const store=openAIPilotStore(join(dir,'offline.sqlite3'));t.after(()=>store.close());
 assert.equal(store.claim(pack.key,'fixture-pack'),true);assert.equal(store.store(pack.key,'fixture-pack',JSON.stringify(pack)),true);
 let lunaCalls=0;
 const adapter:ResponsesAdapter=async(_call,measured)=>{lunaCalls++;measured({inputTokens:6943,outputTokens:2722},defaultOpenAIModels.generation);return structuredClone(response);};
 const run=()=>generateCachedOpenAI(scope,'unused.pdf',{pages:36,images:36,chars:24000},defaultOpenAIModels,adapter,store,'local-teacher-1',{
  cachedPackKeys:{[lesson.id]:pack.key},singleGenerationAttempt:true,legacyWorksheetPilotQuality:false,
 });
 return {run,store,scope,get lunaCalls(){return lunaCalls;}};
}

test('saved Grade 11 algorithm response reproduces near-duplicate quality block; distinct prompt passes offline',async t=>{
 const failed=await replay(t,savedResponse);
 await assert.rejects(failed.run(),error=>{
  assert.ok(error instanceof GenerationQualityError);
  assert.equal(error.quality.status,'BLOCKED');assert.equal(error.quality.score,80);
  assert.ok(error.quality.issuesFound.some(issue=>issue.code==='near_duplicate_question'&&issue.path==='questions.5'));
  return true;
 });
 assert.equal(failed.lunaCalls,1);
 const fixed=structuredClone(savedResponse);
 fixed.questions[5].prompt='يستند التفكير الاستقرائي إلى دراسة أمثلة جزئية للوصول إلى قاعدة عامة.';
 fixed.questions[5].answer='صحيح';
 const passed=await replay(t,fixed);
 const artifact=await passed.run();
 assert.equal(passed.lunaCalls,1);
 assert.equal(artifact.generationMeta?.quality?.status,'PASS');
 assert.equal(artifact.generationMeta?.artifactState,'DRAFT');
 assert.equal(artifact.questions[5]?.prompt,fixed.questions[5].prompt);
 assert.equal(passed.store.events('local-teacher-1',passed.scope.provenance.requestId).filter(event=>event.operation==='ground').length,0);
});
