import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {Readable} from 'node:stream';
import type {IncomingMessage,ServerResponse} from 'node:http';
import {DatabaseSync} from 'node:sqlite';
import test from 'node:test';
import {booksHttp} from '../server/curriculum/books.ts';
import {grade11CatalogFixture} from './fixtures/grade11-catalog.ts';
import {migrateProfileDb,seedProfiles} from '../server/local/profile-db.ts';
import {developmentGrounding} from '../server/local/development-generation.ts';
import {packIdentity,type LessonGroundingPack} from '../server/curriculum/grounding-pack.ts';
import {openAIPilotStore} from '../server/local/openai-ledger.ts';
import {visualDbPath,visualArtifactStore} from '../server/local/visual-artifacts.ts';
import {defaultOpenAIModels,type ResponsesAdapter} from '../server/openai-responses.ts';
import {defaultLimits} from '../server/curriculum/visual-pilot.ts';
import {usageStore} from '../server/usage/store.ts';
import {buildLiveTeacherGenerationRequest} from '../src/lib/generation-request.ts';
import {defaultConfig} from '../src/lib/generation.ts';

const selectedLessonIds=[
 'final-lesson-8bb347487e4920085671',
 'final-lesson-61ecc7a377dfb0d2a4c3',
 'final-lesson-9d878852bcd2091f366a',
 'final-lesson-1cf47398117183e203b2',
];
const typeMarks={daily_exam:20,monthly_exam:40,daily_exam_2:20,final_exam:80} as const;
const counts={daily_exam:2,monthly_exam:4,daily_exam_2:2,final_exam:5} as const;
const tasks=[
 {prompt:'اكتب برنامج Kotlin يقرأ عددين ويطبع مجموعهما في IntelliJ IDEA.',code:'fun main() { val a = readLine()!!.trim().split(" ").map { it.toInt() }; println(a[0] + a[1]) }',input:'2 3\n',output:'5\n'},
 {prompt:'اكتب برنامجاً بلغة Kotlin يقرأ ثلاثة أعداد ويطبع العدد الأكبر باستخدام if في IntelliJ IDEA.',code:'fun main() { val a = readLine()!!.trim().split(" ").map { it.toInt() }; println(if (a[0] > a[1]) if (a[0] > a[2]) a[0] else a[2] else if (a[1] > a[2]) a[1] else a[2]) }',input:'2 8 3\n',output:'8\n'},
 {prompt:'اكتب برنامج Kotlin يقرأ أربع علامات ويحسب المتوسط ثم يطبعه على IntelliJ IDEA.',code:'fun main() { val a = readLine()!!.trim().split(" ").map { it.toDouble() }; println(a.sum() / 4) }',input:'70 80 90 100\n',output:'85.0\n'},
 {prompt:'اكتب برنامج Kotlin يقرأ العدد n ويحسب مجموع الأعداد من 1 إلى n باستخدام حلقة for ثم يطبع الناتج.',code:'fun main() { val n = readLine()!!.toInt(); var total = 0; for (i in 1..n) total += i; println(total) }',input:'4\n',output:'10\n'},
 {prompt:'أنشئ صنف Student في Kotlin، واقرأ علامتي طالبين، ثم أنشئ كائنين واطبع اسم صاحب العلامة الأكبر في IntelliJ IDEA.',code:'data class Student(val name: String, val mark: Int)\nfun main() { val a = readLine()!!.trim().split(" "); val one = Student(a[0], a[1].toInt()); val two = Student(a[2], a[3].toInt()); println(if (one.mark > two.mark) one.name else two.name) }',input:'ليان 85 رامي 73\n',output:'ليان\n'},
];
function responseFor(type:keyof typeof typeMarks,packs:LessonGroundingPack[],duration:number){
 const total=typeMarks[type],count=counts[type],marks=total===80?[12,12,16,20,20]:Array(count).fill(total/count);
 const sections=Array.from({length:count},(_,index)=>{
  const pack=packs[index%packs.length]!,concept=pack.concepts[Math.floor(index/packs.length)]!,task=tasks[index]!;
  const evidence=`${pack.lessonId}:concept:${concept.id}`,additionalEvidence=pack.concepts.filter(item=>item.id!==concept.id).map(item=>`${pack.lessonId}:concept:${item.id}`),objectives=pack.learningObjectivesSuggested.map((_,objectiveIndex)=>`${pack.lessonId}:objective:${objectiveIndex+1}`),partMarks=[Math.floor(marks[index]/3),Math.floor(marks[index]/3),marks[index]-2*Math.floor(marks[index]/3)];
  return {id:`practical-program-${index+1}`,title:`المهمة البرمجية ${index+1}`,purpose:'تنفيذ برنامج Kotlin واختبار سلوكه ومخرجاته.',marks:marks[index],evidenceRefs:[evidence,...additionalEvidence,...objectives],questions:[{
   id:`task-${index+1}`,kind:'practical_scenario',questionType:'practical_scenario',prompt:task.prompt,problemStatement:task.prompt,marks:marks[index],options:null,
   expectedAnswer:'ينفذ الطالب البرنامج ويختبره في IntelliJ IDEA وفق المدخلات والمخرجات المحددة.',
   rubric:[{point:'قراءة المدخلات والتحقق منها',marks:partMarks[0]},{point:'تنفيذ المعالجة البرمجية المطلوبة',marks:partMarks[1]},{point:'إظهار المخرج الصحيح واختبار الحالة',marks:partMarks[2]}],
   evidenceRefs:[evidence,...additionalEvidence,...objectives],cognitiveLevel:index%2?'analysis':'application',difficulty:'balanced',visualRef:null,comparisonSubjects:null,comparisonDimensions:null,parts:[],items:[],
   practicalReference:{language:'kotlin',code:task.code,explanation:'حل نموذجي مقترح يقرأ المدخلات وينفذ المعالجة ويعرض الناتج.',testCases:[{input:task.input,expectedOutput:task.output},{input:task.input,expectedOutput:task.output}]},
  }]};
 });
 // Daily assessments reuse the monthly-exam document profile; final uses its own.
 const blueprintDocumentType=type==='daily_exam'||type==='daily_exam_2'?'monthly_exam':type;
 return {metadata:{title:'تقييم التدريب العملي',documentType:blueprintDocumentType,totalMarks:total,durationMinutes:duration,sourceLessonIds:packs.map(pack=>pack.lessonId)},sections};
}

test('all four Practical Training types complete API, entitlement, fake Luna, validators, adaptation and persistence',async(t)=>{
 const directory=mkdtempSync(join(tmpdir(),'practical-assessment-api-'));t.after(()=>rmSync(directory,{recursive:true,force:true}));
 const profileDb=join(directory,'profiles.sqlite3');migrateProfileDb(profileDb);seedProfiles(profileDb);
 const catalog=grade11CatalogFixture(),unit=catalog.outline.find(candidate=>selectedLessonIds.every(id=>candidate.lessons.some(lesson=>lesson.id===id)));
 assert.ok(unit,'selected four lessons must resolve inside the beta catalog');
 const usageConfig={trialLimit:2,monthlyLimit:12,costCeiling:5_000_000,overrideIds:[],betaOverrideEnabled:true,betaQuotaOverrideIds:['local-teacher-1']};
 const providerNames:string[]=[],providerResponses:unknown[]=[];
 let activeType:keyof typeof typeMarks='daily_exam';
 const principal={id:'local-teacher-1',local:true as const,teachingPairs:[catalog.practical.pair],catalog:catalog.tree};
 const profile=buildLiveTeacherGenerationRequest({task:'exam',documentType:activeType,selection:{...catalog.practical.coordinates,unitId:unit.id,lessonId:selectedLessonIds[0]!},config:{...defaultConfig('exam',selectedLessonIds[0]!),lessonIds:[...selectedLessonIds]}});
 let activePacks:LessonGroundingPack[]=[];
 const adapter:ResponsesAdapter=async(spec,measured)=>{
  providerNames.push(spec.name);
  if(spec.name==='lesson_grounding_pack')throw Error('cached pack expected; fake Terra must remain unused');
  assert.equal(spec.name,'palestinian_teacher_monthly_exam');
  const schema=spec.schema as {properties:{metadata:{properties:{durationMinutes:{enum:number[]}}}}};
  const duration=schema.properties.metadata.properties.durationMinutes.enum[0]!;
  const response=responseFor(activeType,activePacks,duration);providerResponses.push(response);
  const requestData=spec.input as {content?:{type:string;text:string}[]}[];
  const promptText=requestData.flatMap(item=>item.content??[]).filter(item=>item.type==='input_text').map(item=>item.text).join('\n');
  assert.match(promptText,/practical_training|Kotlin|كوتلن|IntelliJ/iu);
  measured({inputTokens:1200,outputTokens:700,cachedInputTokens:0},spec.model,{providerRequestId:`fake-luna-${crypto.randomUUID()}`,httpStatus:200});
  return response;
 };
 const store=openAIPilotStore(visualDbPath(profileDb));
 const sourceScope=developmentGrounding(profile,principal,true);
 activePacks=sourceScope.lessons.map((lesson,index)=>{
  const pages=sourceScope.pages.filter(page=>lesson.pages.includes(page.physicalPage));
  const identity=packIdentity(sourceScope,lesson,pages,defaultOpenAIModels.grounding),page=lesson.pages[0]!;
  const concepts=Array.from({length:2},(_,n)=>({id:`exercise_${n+1}`,label:`تمرين برمجي ${index+1}-${n+1}`,explanation:`تمرين من الدرس يطلب كتابة برنامج Kotlin واختباره بمدخلات ومخرجات واضحة ${index+1}-${n+1}.`,sourcePages:[page]}));
  const pack={...identity,generatedAt:new Date().toISOString(),concepts,facts:[],definitions:[],relationships:[],scientificNotation:[],tables:[],figures:[],learningObjectivesSuggested:['تنفيذ خطوات الحل البرمجي','اختبار البرنامج بمدخلات ومخرجات'],questionOpportunities:[{conceptIds:concepts.map(concept=>concept.id),suggestedType:'problem' as const,sourcePages:[page]}]} as LessonGroundingPack;
  const lease=`fixture-${lesson.id}`;assert.ok(store.claim(identity.key,lease));assert.ok(store.store(identity.key,lease,JSON.stringify(pack)));return pack;
 });
 store.close();
 const options={profileDb,usageControl:true,usageConfig,developmentGeneration:true,developmentProvider:{cachedOpenAI:{models:defaultOpenAIModels,adapter},authorizedExternalUse:true,allowUnreviewed:true,limits:defaultLimits},monthlyExamLiveGenerationEnabled:false};
 const usage=usageStore(profileDb,usageConfig);t.after(()=>usage.close());
 const artifacts=visualArtifactStore(visualDbPath(profileDb));
 const db=new DatabaseSync(visualDbPath(profileDb));t.after(()=>db.close());
 async function post(body:unknown,id:string){
  const req=Object.assign(Readable.from([JSON.stringify(body)]),{url:'/api/grounding/generate',method:'POST',socket:{remoteAddress:'127.0.0.1'},headers:{host:'127.0.0.1',origin:'http://127.0.0.1','content-type':'application/json','x-generation-request-id':id}}) as unknown as IncomingMessage;
  let status=0,result:Record<string,any>={};const res={writeHead(code:number){status=code;},end(value:string){result=JSON.parse(value);}} as unknown as ServerResponse;
  await booksHttp(req,res,()=>assert.fail('unhandled generation request'),async()=>principal,options);return {status,result};
 }
 const order=['daily_exam','monthly_exam','daily_exam_2','final_exam'] as const;
 for(const [index,type] of order.entries()){
  activeType=type;
  const request:ReturnType<typeof buildLiveTeacherGenerationRequest>=buildLiveTeacherGenerationRequest({task:'exam',documentType:type,selection:{...catalog.practical.coordinates,unitId:unit.id,lessonId:selectedLessonIds[0]!},config:{...defaultConfig('exam',selectedLessonIds[0]!),lessonIds:[...selectedLessonIds]}});
  assert.equal(request.task,'exam');assert.equal(request.documentType,type);assert.equal(request.config.target,typeMarks[type]);
  assert.equal(request.selection.subjectId,'subject-practical-training');
  assert.deepEqual(request.config.lessonIds,selectedLessonIds);
  const id=`70000000-0000-4000-8000-${String(index+1).padStart(12,'0')}`;
  const before=usage.summary(principal.id).used,providerBefore=providerNames.length;
  const result=await post(request,id);
  assert.equal(result.status,200,JSON.stringify(result.result));
  const artifact=result.result;
  assert.equal(artifact.type,'exam');assert.equal(artifact.target,typeMarks[type]);
  assert.equal(artifact.generationMeta.schoolAssessment.documentType,type);
  assert.equal(artifact.generationMeta.artifactState,'DRAFT');assert.equal(artifact.generationMeta.reviewStatus,'HUMAN_REVIEW_REQUIRED');
  assert.ok(['PASS','WARNING'].includes(artifact.generationMeta.assessmentEngine.validationStatus));
  assert.deepEqual(artifact.scope.lessonIds,selectedLessonIds);
  assert.deepEqual(artifact.generationMeta.sourceLessonIds,selectedLessonIds);
  assert.equal(artifact.questions.length,counts[type]);
  assert.ok(artifact.questions.every((question:any)=>question.type==='problem'&&question.questionType==='practical_scenario'&&question.practicalReference?.language==='kotlin'));
  assert.ok(artifact.questions.every((question:any)=>question.sourceExercise?.lessonId&&selectedLessonIds.includes(question.sourceExercise.lessonId)&&question.sourceExercise.sourcePages?.length&&question.sources?.length));
  const dbRow=db.prepare('SELECT original FROM visual_artifacts WHERE owner=? AND id=?').get(principal.id,artifact.id) as {original:string}|undefined;
  assert.ok(dbRow,'artifact persisted');const saved=JSON.parse(dbRow.original);
  assert.equal(saved.generationMeta.artifactState,'DRAFT');assert.equal(saved.generationMeta.reviewStatus,'HUMAN_REVIEW_REQUIRED');
  assert.deepEqual(saved.scope.lessonIds,selectedLessonIds);
  assert.equal(usage.summary(principal.id).used,before+1,'quota settles only after API returns a persisted artifact');
  assert.equal(providerNames.length,providerBefore+1,'one Luna call per successful assessment');
  const replay=await post(request,id);assert.equal(replay.status,200);assert.equal(replay.result.id,artifact.id);
  assert.equal(providerNames.length,providerBefore+1,'idempotent replay makes no provider calls');
  assert.equal(usage.summary(principal.id).used,before+1,'replay is not charged twice');
  assert.equal(artifacts.list(principal.id).filter(item=>item.id===artifact.id).length,1,'no duplicate artifact');
 }
 assert.ok(providerNames.every(name=>name==='palestinian_teacher_monthly_exam'));
 assert.equal(providerNames.length,4);assert.equal(providerResponses.length,4);
});
