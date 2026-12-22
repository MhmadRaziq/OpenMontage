import { readFile,writeFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { parseEnv } from 'node:util';
import { randomUUID } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { defaultConfig } from '../src/lib/generation.ts';
import { demoTeacherCatalog } from '../server/local/demo-catalog.ts';
import { defaultProfileDb,readTeacherCatalog,openProfileDb } from '../server/local/profile-db.ts';
import { developmentPackKeys,digest } from '../server/local/development-generation.ts';
import { prepareDevelopmentSource,verifyDevelopmentSource } from '../server/local/development-source.ts';
import { visualArtifactStore,visualDbPath } from '../server/local/visual-artifacts.ts';
import { estimatedUsd,openAIPilotStore } from '../server/local/openai-ledger.ts';
import { packIdentity,packInstructions,packSchema,packVersion,validatePack,type LessonGroundingPack } from '../server/curriculum/grounding-pack.ts';
import { cachedGenerationEvidenceVersion,generateCachedOpenAI,providerAttemptId } from '../server/curriculum/cached-openai.ts';
import { openAIResponses,defaultOpenAIModels,type OpenAIUsage,type ResponsesCall } from '../server/openai-responses.ts';
import { GenerationError } from '../src/lib/generation-contract.ts';
import { GenerationQualityError } from '../src/lib/generation-quality.ts';
import { estimateVisionRequestMaxCost } from '../server/local/vision-cost-profile.ts';
import { usageStore } from '../server/usage/store.ts';
import { teacherCostAdapter } from '../server/usage/adapter.ts';
const execute=process.argv.includes('--execute');
const pageCanary=process.argv.includes('--page-canary');
const evidenceCanary=pageCanary||process.argv.includes('--evidence-canary');
const algorithmCanary=process.argv.includes('--algorithm-lesson');
if(process.argv.some(a=>a==='--force')||process.env.NODE_ENV==='production')throw Error('DEV_CANARY_ONLY');
const profileDb=process.env.LOCAL_TEACHER_DB||defaultProfileDb;
const dbPath=visualDbPath(profileDb),demo=demoTeacherCatalog(readTeacherCatalog());
const unit=algorithmCanary?demo.outline.find(u=>u.lessons.some(l=>l.title==='توظيف الخوارزميات لإيجاد حلول برمجية'))!:demo.outline.find(u=>u.pageStart===63)!;
const lesson=algorithmCanary?unit.lessons.find(l=>l.title==='توظيف الخوارزميات لإيجاد حلول برمجية')!:unit.lessons.find(l=>l.pageStart===67)!;
const config=defaultConfig('worksheet',lesson.id);config.target=13;config.rows=config.rows.map(r=>({...r,enabled:r.type!=='problem',count:r.type==='mcq'?4:3,marks:r.type==='short'?2:1}));
config.instructions=algorithmCanary
 ?'أنشئ ورقة عمل عربية واضحة للصف الحادي عشر في درس توظيف الخوارزميات لإيجاد حلول برمجية. أربعة اختيار من متعدد بعلامة، وثلاثة صح أو خطأ بعلامة، وثلاث إجابات قصيرة بعلامتين: 10 أسئلة و13 علامة. اختبر تحليل المسألة وبناء خطوات الحل والخوارزمية بلغة الدرس. اجعل كل عبارة صح أو خطأ تختبر فكرة مختلفة؛ لا تكرر العبارة نفسها مع استبدال مصطلح واحد أو قلب الإجابة. كل سؤال وإجابته ومشتتاته يجب أن تستند حصراً إلى حزمة هذا الدرس وصفحاته.'
 :'أنشئ ورقة عمل عربية واضحة للصف الحادي عشر في أساسيات البرمجة بلغة Kotlin. أربعة اختيار من متعدد بعلامة، وثلاثة صح أو خطأ بعلامة، وثلاث إجابات قصيرة بعلامتين: 10 أسئلة و13 علامة. اختبر مفاهيم البرمجة والتطبيق العملي لا العثور على كلمات في الصفحات. كل سؤال وإجابته ومشتتاته من مفاهيم الحزمة فقط. حافظ على اتجاه وصحة كود Kotlin. وزع الأدلة على موضوعات الدرس المختلفة وعلى 14 صفحة مصدر على الأقل عندما تدعمها الحزمة، ولا تضف استشهادا لا تدعمه الأدلة.';
if(pageCanary)config.instructions=config.instructions.replace('وعلى 14 صفحة مصدر على الأقل عندما تدعمها الحزمة، ','').replace('ولا تضف استشهادا لا تدعمه الأدلة.','واستشهد فقط بصفحات تدعم السؤال والإجابة كلاهما دون توسيع قائمة الصفحات لزيادة التغطية.');
const profiles=openProfileDb(profileDb);const profile=profiles.getCurrentTeacherProfile({id:'local-teacher-1'});profiles.close();
if(!profile?.account.setup.teachingPairs.includes(demo.pair))throw Error('TEACHER_SCOPE_MISMATCH');
const principal={id:'local-teacher-1',local:true as const,teachingPairs:profile.account.setup.teachingPairs,catalog:demo.tree};
const request={task:'worksheet' as const,selection:{...demo.coordinates,unitId:unit.id,lessonId:lesson.id},config};
let terraCalls=0,lunaCalls=0;
const report:Record<string,unknown>={lesson:lesson.title,sourcePages:algorithmCanary?Array.from({length:13},(_,i)=>i+37):Array.from({length:28},(_,i)=>i+67),groundingPack:'NOT_RUN',document:'NOT_RUN',terraCalls:0,lunaCalls:0};
let teacherUsage:ReturnType<typeof usageStore>|undefined,usagePending=false,usageFinished=false,logicalClaimed=false,logicalFinished=false,canaryRequestId='';
const failedRequestId='db5122fe-5c29-4306-8600-38f52a8696eb';
function oldHold(){
 const db=new DatabaseSync(profileDb,{readOnly:true});
 try{return db.prepare('SELECT attempt_id,state,reserved,actual FROM teacher_cost_usage WHERE teacher_id=? AND request_id=? AND kind=? ORDER BY rowid DESC LIMIT 1').get('local-teacher-1',failedRequestId,'terra') as Record<string,unknown>|undefined;}
 finally{db.close();}
}
async function main(){
 const prepared=await prepareDevelopmentSource(request,principal);await verifyDevelopmentSource(prepared);
 if(JSON.stringify(prepared.source.pages.map(p=>p.physicalPage))!==JSON.stringify(report.sourcePages))throw Error('LESSON_BOUNDARY_MISMATCH');
 const {scope}=prepared;const pages=scope.provenance.physicalPages;
 const identity=packIdentity(scope,scope.lessons[0],scope.pages,defaultOpenAIModels.grounding);
 const key=digest(JSON.stringify([identity.key,prepared.fingerprint,packVersion]));
 report.source=prepared.path;report.sourceFingerprint=prepared.fingerprint;
 const requestId=digest(JSON.stringify([randomUUID(),algorithmCanary?'grade11-algorithm-recovery-canary-v1':'grade11-worksheet-canary-v1',scope.provenance,request,key,...(evidenceCanary?[cachedGenerationEvidenceVersion]:[])]));
 canaryRequestId=requestId;scope.provenance.requestId=requestId;
 const env=parseEnv(await readFile('.env.local','utf8'));
 execFileSync('git',['check-ignore','-q','.env.local'],{stdio:'ignore'});
 if(!env.OPENAI_API_KEY?.trim())throw Error('CREDENTIAL_NOT_CONFIGURED');
 const store=openAIPilotStore(dbPath);
 try{
  if(execute){
   const claim=store.claimLogical(principal.id,requestId,digest(JSON.stringify(request)));
   if(claim.status!=='OWNED')throw Error('CANARY_ALREADY_ATTEMPTED_'+claim.status);
   logicalClaimed=true;
   teacherUsage=usageStore(profileDb);
   if(algorithmCanary)report.oldUncertainHold=oldHold()??'NOT_FOUND';
   const quotaBefore=teacherUsage.summary(principal.id);
   report.quotaBefore={remaining:quotaBefore.remaining,used:quotaBefore.used};
   if(teacherUsage.begin(principal.id,requestId,digest(JSON.stringify(request))))throw Error('CANARY_ALREADY_ATTEMPTED_DOCUMENT');
   usagePending=true;
  }
  let packKey:string|undefined;
  try{packKey=developmentPackKeys(scope,dbPath)[lesson.id];}catch{/* Requires a Terra pack; never substitutes text or a mock. */}
  if(!packKey){
   const cached=store.read(key);
   if(cached?.status==='VALID'&&cached.payload){
    let saved:LessonGroundingPack;
    try{
     saved=JSON.parse(cached.payload) as LessonGroundingPack;
     if(saved.key!==key||Object.entries(identity).some(([field,value])=>field!=='key'&&JSON.stringify(saved[field as keyof LessonGroundingPack])!==JSON.stringify(value)))throw Error('cache identity');
     validatePack(saved,pages);
    }catch{throw Error('INVALID_CACHED_CANARY_PACK');}
    packKey=key;
   }
  }
  if(!packKey){
   if(evidenceCanary)throw Error('CACHED_PACK_REQUIRED_NO_TERRA');
   const prior=store.read(key);
   if(prior?.status==='NEEDS_REVIEW'||prior?.status==='VALID'&&prior.payload)throw Error('GROUNDING_REQUIRES_RECONCILIATION');
   if(algorithmCanary){
    const priorLogicalId=digest(JSON.stringify(['local-teacher-1',failedRequestId]));
    const diagnosticsDb=new DatabaseSync(dbPath,{readOnly:true});let responseCount=0;
    try{responseCount=Number(diagnosticsDb.prepare('SELECT COUNT(*) AS n FROM provider_response_diagnostics WHERE logical_request_id=?').get(priorLogicalId)?.n??0);}finally{diagnosticsDb.close();}
    if(responseCount>0)throw Error('PRIOR_PROVIDER_RESPONSE_REQUIRES_RECONCILIATION');
    report.priorResponsePersistence='NONE';
   }
   const parts:({type:'input_text';text:string}|{type:'input_image';image_url:string;detail:'high'})[]=[{type:'input_text',text:JSON.stringify({lessonId:lesson.id,title:lesson.title,grade:11,physicalPages:pages,authority:'rendered_pdf_page',noTextExtraction:true})}];
   for(const p of prepared.source.pages)parts.push({type:'input_text',text:JSON.stringify({physicalPage:p.physicalPage,printedPage:p.printedPage})},{type:'input_image',image_url:'data:image/webp;base64,'+(await readFile(p.path)).toString('base64'),detail:'high'});
   const instructions=packInstructions(pages)+' All original page images are authoritative. The PDF text layer is damaged and is intentionally excluded. Preserve Kotlin operators and source-supported programming concepts. Include supported concepts across the complete supplied lesson, not just the opening situation.';
   const schema=packSchema(pages);
   const groundingAttemptId=randomUUID();
   const spec:ResponsesCall={model:defaultOpenAIModels.grounding,name:'lesson_grounding_pack',instructions,schema,outputLimit:7500,imagePaths:prepared.source.pages.map(p=>p.path),input:[{role:'user',content:parts}],generationRequestId:providerAttemptId(requestId,'ground',pages,1,groundingAttemptId),groundingAttemptId};
   const estimate=await estimateVisionRequestMaxCost({model:spec.model,imagePaths:spec.imagePaths!,textTokenUpperBound:JSON.stringify([instructions,schema,parts.filter(p=>p.type==='input_text')]).length*4,maxOutputTokens:spec.outputLimit});
   report.reservationEstimateMicroUsd=estimate.estimatedMaxCostMicroUsd;
   if(!execute){report.groundingPack='MISSING';report.preflight='SOURCE_VALIDATED';return;}
   process.env.ALLOW_EXTERNAL_TEXTBOOK_AI='true'; // Explicit one-process textbook-use authorization for this requested canary only.
   const lease=randomUUID();if(!store.claim(key,lease))throw Error('GROUNDING_ALREADY_CLAIMED');
   let usage:OpenAIUsage={},model:string|undefined;
   const adapter=teacherCostAdapter(openAIResponses(env.OPENAI_API_KEY,async(url,init)=>{if(terraCalls++)throw Error('TERRA_SINGLE_ATTEMPT_GUARD');return fetch(url,init);},{path:dbPath,limitMicroUsd:1_000_000}),teacherUsage!,principal.id,requestId,defaultOpenAIModels.grounding);
   teacherUsage!.startGroundingAttempt(principal.id,{logicalRequestId:requestId,groundingAttemptId,lessonId:lesson.id,cacheKey:key});
   try{
    const start=Date.now();const raw=await adapter(spec,(u,m)=>{usage=u;model=m;});
    report.terraUsage=usage;report.terraCost=estimatedUsd(spec.model,usage);
    store.retainResponse({attemptId:spec.generationRequestId!,requestId,model:spec.model,response:raw,usage});
    teacherUsage!.providerResponsePersistence(principal.id,spec.generationRequestId!,'persisted');
    let data;try{data=validatePack(raw,pages);store.responseValidation(spec.generationRequestId!,'VALIDATION_PASS');}catch(error){store.responseValidation(spec.generationRequestId!,'VALIDATION_FAIL',error instanceof GenerationError?{code:error.code,diagnostic:error.diagnostic}:{code:'INVALID_PACK'});throw error;}
    const pack:LessonGroundingPack={...identity,key,...data,generatedAt:new Date().toISOString(),responseModel:model,originalInputTokens:usage.inputTokens,originalEstimatedUsd:estimatedUsd(spec.model,usage)};
    if(!store.store(key,lease,JSON.stringify(pack)))throw Error('GROUNDING_PERSIST_FAILED');
    teacherUsage!.finishGroundingAttempt(principal.id,groundingAttemptId,'completed');
    store.event({requestId:spec.generationRequestId!,teacherId:principal.id,operation:'ground',model:spec.model,edition:identity.bookEditionId,pages,status:'completed',...usage,durationMs:Date.now()-start});
    packKey=key;report.terraUsage=usage;report.terraCost=estimatedUsd(spec.model,usage);
   }catch(error){
    const code=error instanceof GenerationError?error.code:'PROVIDER_ATTEMPT_FAILED';
    teacherUsage!.finishGroundingAttempt(principal.id,groundingAttemptId,
     ['REQUEST_ALREADY_COMPLETED','REQUEST_ALREADY_IN_PROGRESS','PROVIDER_UNAVAILABLE','NETWORK_ERROR','TIMEOUT'].includes(code)?'uncertain':'failed',code);
    throw error;
   }finally{store.release(key,lease);}
  }
  report.groundingPack='VALID';
  report.validPackKey=packKey;
  if(!execute)return;
  try{
   // No Terra fallback and no automatic repair/retry. The adapter preserves real budget/lease guards.
   const adapter=teacherCostAdapter(openAIResponses(env.OPENAI_API_KEY,async(url,init)=>{if(lunaCalls>=1)throw Error('LUNA_CANARY_CALL_LIMIT');lunaCalls++;return fetch(url,init);},{path:dbPath,limitMicroUsd:1_000_000}),teacherUsage!,principal.id,requestId,defaultOpenAIModels.grounding);
   const artifact=await generateCachedOpenAI(scope,'',{pages:36,images:36,chars:24000},defaultOpenAIModels,adapter,store,principal.id,{cachedPackKeys:{[lesson.id]:packKey!},singleGenerationAttempt:true,legacyWorksheetPilotQuality:false,normalizeEvidencePages:false,targetedEvidenceRepair:false,maxEvidenceRepairs:0,onProviderResponsePersisted:(attemptId,persisted)=>teacherUsage!.providerResponsePersistence(principal.id,attemptId,persisted?'persisted':'failed')});
   if(artifact.generationMeta?.quality?.status!=='PASS')throw Error('QUALITY_BLOCKED');
   visualArtifactStore(dbPath).record({requestId,teacherId:principal.id,task:'worksheet',bookEditionId:identity.bookEditionId,lessonIds:[lesson.id],pageCount:pages.length,groundingMode:'VALIDATED_CACHED_PACK',provider:'openai',model:defaultOpenAIModels.generation,requestedAt:artifact.createdAt,durationMs:0,status:'completed',modelCalls:lunaCalls},artifact);
   teacherUsage!.finish(principal.id,requestId,artifact);usagePending=false;usageFinished=true;
   report.oldUncertainHoldTreatment='Preserved unchanged for operator review; not reused as the new attempt and not counted as known actual cost.';
   store.finishLogical(principal.id,requestId,artifact.id);logicalFinished=true;report.document='DRAFT_HUMAN_REVIEW_REQUIRED';report.artifactId=artifact.id;report.teacherVisibleResult='مسودة جاهزة للمراجعة';report.quality=artifact.generationMeta?.quality;report.evidencePageFixes=artifact.generationMeta?.evidencePageFixes??[];
   report.lunaUsage=store.events(principal.id,requestId).filter(e=>e.operation==='generate'||e.operation==='repair').map(e=>({inputTokens:e.inputTokens,outputTokens:e.outputTokens,cost:estimatedUsd(e.model,e)}));
   report.quotaAfter={remaining:teacherUsage!.summary(principal.id).remaining,used:teacherUsage!.summary(principal.id).used};
  }catch(error){store.finishLogical(principal.id,requestId);logicalFinished=true;throw error;}
 }finally{store.close();}
}
try{await main();}catch(error){report.blocker=error instanceof GenerationQualityError?{code:error.code,quality:error.quality}:error instanceof GenerationError?{code:error.code,diagnostic:error.diagnostic}:error instanceof Error?error.message:'UNKNOWN';process.exitCode=1;}
finally{
 if(teacherUsage){try{if(usagePending&&!usageFinished&&canaryRequestId){teacherUsage.finish(principal.id,canaryRequestId);usageFinished=true;usagePending=false;report.quotaAfter={remaining:teacherUsage.summary(principal.id).remaining,used:teacherUsage.summary(principal.id).used};}}catch(error){report.quotaFinalizeError=error instanceof Error?error.message:'UNKNOWN';}finally{teacherUsage.close();}}
 if(logicalClaimed&&!logicalFinished&&canaryRequestId){const store=openAIPilotStore(dbPath);try{store.finishLogical(principal.id,canaryRequestId);logicalFinished=true;}finally{store.close();}}
 report.terraCalls=terraCalls;report.lunaCalls=lunaCalls;report.totalCostUsd=Number(report.terraCost??0)+((report.lunaUsage as {cost?:number}[]|undefined)?.reduce((sum,event)=>sum+(event.cost??0),0)??0);
 await writeFile(algorithmCanary?'reference/demo/GRADE11-ALGORITHM-RECOVERY-CANARY-RESULT.json':pageCanary?'reference/demo/GRADE11-PAGE-CANARY-RESULT.json':evidenceCanary?'reference/demo/GRADE11-EVIDENCE-CANARY-RESULT.json':'reference/demo/GRADE11-CANARY-RESULT.json',JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report,null,2));
}
