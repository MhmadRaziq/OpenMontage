import {adaptArtifactToAssessmentDocument} from '../src/document-engine/adapter.ts';
import {renderAssessmentDocument} from '../src/document-engine/renderer.ts';
/** One controlled practical monthly exam: two lesson-owned Terra packs, one Luna call, no retries. */
import {readFile,writeFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {parseEnv} from 'node:util';
import {resolve} from 'node:path';
import {defaultConfig,mixTotal} from '../src/lib/generation.ts';
import {assessmentScope,schoolAssessmentConfig} from '../src/assessment-style/school-assessments.ts';
import {demoTeacherCatalog} from '../server/local/demo-catalog.ts';
import {defaultProfileDb,readTeacherCatalog,openProfileDb} from '../server/local/profile-db.ts';
import {developmentGrounding,developmentPackKeys,digest} from '../server/local/development-generation.ts';
import {prepareDevelopmentSource,verifyDevelopmentSource} from '../server/local/development-source.ts';
import {visualArtifactStore,visualDbPath} from '../server/local/visual-artifacts.ts';
import {estimatedUsd,openAIPilotStore} from '../server/local/openai-ledger.ts';
import {type LessonGroundingPack} from '../server/curriculum/grounding-pack.ts';
import {cachedGenerationEvidenceVersion,generateCachedOpenAI} from '../server/curriculum/cached-openai.ts';
import {planMonthlyExamLiveRouteFromScope} from '../server/curriculum/assessment-route.ts';
import type {MonthlyExamReadinessLookup} from '../src/assessment-generation/monthly-exam-dry-run.ts';
import {withSchoolAssessment} from '../server/curriculum/school-assessments.ts';
import {openAIResponses,defaultOpenAIModels,type OpenAIUsage,type ResponsesMeasuredMetadata} from '../server/openai-responses.ts';
import {GenerationError} from '../src/lib/generation-contract.ts';
const execute=process.argv.includes('--execute');
if(process.env.NODE_ENV==='production'||process.argv.slice(2).some(a=>!['--execute','--preflight'].includes(a)))throw Error('DEV_CANARY_ONLY');
const reportFile='reference/demo/GRADE11-PRACTICAL-PROBLEM-STATEMENT-CANARY.json';
const dbPath=visualDbPath(defaultProfileDb),demo=demoTeacherCatalog(readTeacherCatalog());
const unit=demo.outline.find(u=>u.pageStart===34)!;
const lessons=[37,50].map(start=>unit.lessons.find(l=>l.pageStart===start)!);
const profiles=openProfileDb(defaultProfileDb);const profile=profiles.getCurrentTeacherProfile({id:'local-teacher-1'});profiles.close();
if(!profile?.account.setup.teachingPairs.includes(demo.practical.pair))throw Error('TEACHER_SCOPE_MISMATCH');
const principal={id:'local-teacher-1',local:true as const,catalog:demo.tree,teachingPairs:profile.account.setup.teachingPairs};
const config=schoolAssessmentConfig('monthly_exam',assessmentScope({gradeId:'grade-11',subjectId:demo.practical.subjectId,branchLabel:'صناعي'}),defaultConfig('exam',lessons[0].id));
config.lessonIds=lessons.map(l=>l.id);
config.instructions='أنشئ اختبارا شهريا في التدريب العملي للصف الحادي عشر من درسي الخوارزميات ومخططات سير العمليات المحددين فقط. كل سؤال رئيسي سيناريو عملي واحد متكامل يتكون من ثلاثة أجزاء مرتبة: (أ) تحليل المسألة وتحديد المدخلات والمخرجات والمعالجة، (ب) كتابة الخوارزمية، (ج) رسم مخطط سير العمليات على الورق أو باستخدام أداة رسم مناسبة. أربعة أسئلة رئيسية فقط، كل سؤال 10 علامات، وبداخله ثلاثة أجزاء 3 و3 و4 علامات. يجب أن تظهر المسألة المصدرية المحددة في problemStatement قبل الأجزاء، مع ربطها بدليل تمرين من الحزمة. لا تضف أرقاما أو معاملات أو ثوابت ليست في المصدر. لا تكرر بيان المسألة أو الإجابات في أكثر من حقل، واختصر الإجابات النموذجية دون فقد خطوات الحل. 40 علامة إجمالية موزعة على الأسئلة بحيث تكون علامات كل سؤال حوالي 30٪ للتحليل و30٪ للخوارزمية و40٪ للمخطط. لا تستخدم اختيار من متعدد ولا صح وخطأ. اجعل كل مثال ومصطلح وإجابة مدعوما بحزم الدرسين فقط، وكل سؤال مرتبط بدرسه وحده. قدم معيار تصحيح واضحا لكل علامة. النسخة مسودة لمراجعة المعلم.';
const request={task:'exam' as const,documentType:'monthly_exam' as const,selection:{...demo.practical.coordinates,unitId:unit.id,lessonId:lessons[0].id},config};
if(config.target!==40||mixTotal(config)!==40)throw Error('PRACTICAL_MONTHLY_MARKS_MISMATCH');
let terraCalls=0,lunaCalls=0;const costs:{operation:string;model:string;costUsd?:number;usage:OpenAIUsage;metadata?:ResponsesMeasuredMetadata}[]=[];
const report:Record<string,unknown>={execute,subject:'التدريب العملي',marks:40,packs:[],exam:'NOT_RUN',savedDraftId:null,evidenceValidation:'NOT_RUN',quality:null,plan:null,questions:null,providerCalls:{terra:0,luna:0},totalCostUsd:0,approved:false};
const store=openAIPilotStore(dbPath);
async function main(){
 execFileSync('git',['check-ignore','-q','.env.local'],{stdio:'ignore'});
 const env=parseEnv(await readFile('.env.local','utf8'));
 if(!env.OPENAI_API_KEY?.trim())throw Error('CREDENTIAL_NOT_CONFIGURED');
 report.credentialConfigured=true;
 if(execute)process.env.ALLOW_EXTERNAL_TEXTBOOK_AI='true'; // Explicit authorization for this process only; no env files or rights records changed.
 if(digest(await readFile(resolve('curriculum-data',demo.book.file.path)))!==demo.book.file.sha256)throw Error('PDF_CHECKSUM_MISMATCH');
 const prepared=[];
 for(const [index,lesson] of lessons.entries()){
  const single={...request,selection:{...request.selection,lessonId:lesson.id},config:{...config,lessonIds:[lesson.id]}};
  const source=await prepareDevelopmentSource(single,principal);await verifyDevelopmentSource(source);
  const expected=Array.from({length:13},(_,i)=>i+(index===0?37:50));
  if(JSON.stringify(source.scope.provenance.physicalPages)!==JSON.stringify(expected))throw Error('LESSON_PAGE_OWNERSHIP_MISMATCH');
  prepared.push(source);
 }
 const adapter=openAIResponses(env.OPENAI_API_KEY,async(url,init)=>{
  const body=JSON.parse(String(init?.body)) as {model?:string};
  if(body.model===defaultOpenAIModels.grounding){throw Error('TERRA_FORBIDDEN_CACHED_PACKS_ONLY');}
  else if(body.model===defaultOpenAIModels.generation){if(lunaCalls>=1)throw Error('LUNA_CALL_LIMIT');lunaCalls++;}
  else throw Error('UNAUTHORIZED_MODEL');
  console.log(JSON.stringify({stage:'provider_attempt',model:body.model,terraCalls,lunaCalls}));
  return fetch(url,init);
 },{path:dbPath,limitMicroUsd:1_000_000});
 const packKeys:Record<string,string>={};
 for(const source of prepared){
  const scope=source.scope,lesson=scope.lessons[0],pages=lesson.pages;
  let cachedKey:string|undefined;
  try{cachedKey=developmentPackKeys(scope,dbPath)[lesson.id];}catch{/* Missing packs only: strict checks below still apply. */}
  const entry:Record<string,unknown>={lessonId:lesson.id,title:lesson.title,pages,source:source.path,status:cachedKey?'VALID_CACHED':'MISSING'};
  (report.packs as unknown[]).push(entry);
  if(cachedKey){packKeys[lesson.id]=cachedKey;entry.packKey=cachedKey;continue;}
  if(execute)throw Error('CACHED_PACK_REQUIRED_TERRA_FORBIDDEN'); // This run reuses both cached VALID packs; Terra must stay at 0.
  throw Error('CACHED_PACK_REQUIRED_NO_TERRA');
 }
 const scope=developmentGrounding(request,principal,true);
 const resolved=developmentPackKeys(scope,dbPath);
 if(JSON.stringify(Object.keys(resolved).sort())!==JSON.stringify(config.lessonIds.slice().sort()))throw Error('PACK_SET_MISMATCH');
 const packs:LessonGroundingPack[]=scope.lessons.map(lesson=>{
  const row=store.read(resolved[lesson.id]!);
  if(row?.status!=='VALID'||!row.payload)throw new GenerationError('grounding_pack_missing');
  return JSON.parse(row.payload) as LessonGroundingPack;
 });
 // Source readiness for the development source: a lesson is ready only when
 // its verified source and its VALID cached pack agree.
 const readiness:MonthlyExamReadinessLookup=(lessonId)=>{
  const lesson=scope.lessons.find(entry=>entry.id===lessonId);
  if(!lesson||!resolved[lessonId])return undefined;
  return {lessonGroundingReady:true,activationReady:false,sourcePages:[...lesson.pages]};
 };
 // The existing monthly exam engine plans the live route over the full
 // multi-lesson grounding set. READY only when every lesson is ready.
 const plan=planMonthlyExamLiveRouteFromScope({scope,packs,model:defaultOpenAIModels.generation,unitLabelAr:unit.title,enabled:true,readiness});
 const groundingScope=(plan.compiledPromptPreview?.groundingContext as {scope?:string}|undefined)?.scope;
 report.plan={status:plan.status,blockers:plan.blockers,devDiagnostics:plan.devDiagnostics,groundingPacks:plan.groundingPacks?.length,blueprintSections:plan.blueprint?.sections.length,multiLessonGrounding:groundingScope};
 if(plan.status!=='READY')throw Error('PLAN_NOT_READY:'+plan.blockers.join(','));
 if(plan.groundingPacks?.length!==lessons.length||groundingScope!=='multi_lesson_grounding_set')throw Error('MULTI_LESSON_GROUNDING_SET_MISMATCH');
 if(plan.structuredRequest)plan.structuredRequest.outputLimit=Math.max(plan.structuredRequest.outputLimit,16000);
 if(!execute){report.exam='PREFLIGHT_PASS';return;}
 const requestId=digest(JSON.stringify(['grade11-practical-problem-preservation-v1',scope.provenance,request,resolved,cachedGenerationEvidenceVersion]));
 scope.provenance.requestId=requestId;
 const claim=store.claimLogical(principal.id,requestId,digest(JSON.stringify(request)));
 if(claim.status!=='OWNED')throw Error('CANARY_ALREADY_ATTEMPTED_'+claim.status);
 try{
  const artifact=withSchoolAssessment(await generateCachedOpenAI(scope,'',{pages:36,images:36,chars:24000},defaultOpenAIModels,adapter,store,principal.id,{cachedPackKeys:resolved,singleGenerationAttempt:true,useAssessmentEngine:false,monthlyExamPlan:plan}),scope);
  const quality=artifact.generationMeta?.quality,engine=artifact.generationMeta?.assessmentEngine;
  const gateStatus=engine?.validationStatus;
  report.quality=gateStatus?{status:gateStatus,score:quality?.score??null,warnings:engine?.warnings}:null;
  report.evidenceValidation=engine?`${engine.validationStatus}@${engine.validationStage}`:'UNKNOWN';
  if(gateStatus==='FAIL')throw Error('QUALITY_BLOCKED');
  if(engine?.validationStatus!=='PASS'&&engine?.validationStatus!=='WARNING')throw Error('EVIDENCE_GATES_NOT_PASSED');
  const marks=artifact.questions.reduce((n,q)=>n+q.marks,0);
  if(artifact.target!==40||marks!==40)throw Error('PRACTICAL_MARKS_MISMATCH');
  if(artifact.scope.subjectId!==demo.practical.subjectId)throw Error('SUBJECT_MISMATCH');
  if(artifact.questions.length!==4||artifact.questions.some(q=>q.marks!==10||q.parts?.length!==3||!q.problemStatement?.trim()||!q.sourceExercise||!q.sourceEvidence?.includes(q.sourceExercise.conceptRef)))throw Error('PRACTICAL_PROBLEM_LINKAGE_MISMATCH');
  const document=adaptArtifactToAssessmentDocument(artifact,{template:'monthly_exam'});
  const html=renderAssessmentDocument(document,'STUDENT');
  if((html.match(/class="assessment-problem-statement"/g)??[]).length!==4)throw Error('VISIBLE_PROBLEM_COUNT_MISMATCH');
  report.visibleProblemStatements=4;report.textbookExerciseLinkages=4;

  if(artifact.generationMeta?.artifactState!=='DRAFT'||artifact.generationMeta?.reviewStatus!=='HUMAN_REVIEW_REQUIRED')throw Error('DRAFT_CONTRACT_MISMATCH');
  const byLesson:Record<string,number>={};
  for(const question of artifact.questions){const key=question.sourceLessonId??'UNKNOWN';byLesson[key]=(byLesson[key]??0)+1;}
  const crossLesson=artifact.questions.filter(question=>new Set((question.sourceEvidence??[]).map(ref=>ref.split(':')[0])).size>1).length;
  report.questions={count:artifact.questions.length,marks,byLesson,crossLessonQuestions:crossLesson};
  report.exam='PASS';
  visualArtifactStore(dbPath).record({requestId,teacherId:principal.id,task:'exam',bookEditionId:scope.provenance.bookEditionId,lessonIds:config.lessonIds,pageCount:26,groundingMode:'VALIDATED_CACHED_PACK',provider:'openai',model:defaultOpenAIModels.generation,requestedAt:artifact.createdAt,durationMs:0,status:'completed',modelCalls:lunaCalls},artifact);
  store.finishLogical(principal.id,requestId,artifact.id);report.savedDraftId=artifact.id;
 }catch(error){store.finishLogical(principal.id,requestId);throw error;}
 finally{for(const event of store.events(principal.id,requestId).filter(e=>e.operation!=='cache_hit'))costs.push({operation:event.operation,model:event.model,costUsd:estimatedUsd(event.model,event),usage:{inputTokens:event.inputTokens,cachedInputTokens:event.cachedInputTokens,outputTokens:event.outputTokens}});}
}
try{await main();}catch(error){report.blocker=error instanceof GenerationError?{code:error.code,diagnostic:error.diagnostic}:error instanceof Error?error.message:'UNKNOWN';report.exam='BLOCKED';process.exitCode=1;}
finally{
 report.providerCalls={terra:terraCalls,luna:lunaCalls};report.usage=costs;report.totalCostUsd=costs.reduce((n,c)=>n+(c.costUsd??0),0);
 store.close();await writeFile(reportFile,JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report,null,2));
}
