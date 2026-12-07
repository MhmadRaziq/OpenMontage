/** Controlled DEV dataset preparation; no automatic human approval or calibration labels. */
import { readFile,writeFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { parseEnv } from 'node:util';
import { randomUUID } from 'node:crypto';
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
import { estimateVisionRequestMaxCost } from '../server/local/vision-cost-profile.ts';
const execute=process.argv.includes('--execute');
const second=process.argv.includes('--second');
const datasetFile='reference/demo/GRADE11-REAL-REVIEW-DATASET-'+(second?'02':'01')+'.json';
const pageCanary=true;
const evidenceCanary=pageCanary||process.argv.includes('--evidence-canary');
if(process.argv.some(a=>a==='--force')||process.env.NODE_ENV==='production')throw Error('DEV_CANARY_ONLY');
const dbPath=visualDbPath(defaultProfileDb),demo=demoTeacherCatalog(readTeacherCatalog());
const unit=demo.outline.find(u=>u.pageStart===63)!,lesson=unit.lessons.find(l=>l.pageStart===(second?95:67))!;
const config=defaultConfig('worksheet',lesson.id);config.target=13;config.rows=config.rows.map(r=>({...r,enabled:r.type!=='problem',count:r.type==='mcq'?4:3,marks:r.type==='short'?2:1}));
config.instructions='أنشئ ورقة عمل عربية واضحة للصف الحادي عشر في أساسيات البرمجة بلغة Kotlin. أربعة اختيار من متعدد بعلامة، وثلاثة صح أو خطأ بعلامة، وثلاث إجابات قصيرة بعلامتين: 10 أسئلة و13 علامة. اختبر مفاهيم البرمجة والتطبيق العملي لا العثور على كلمات في الصفحات. كل سؤال وإجابته ومشتتاته من مفاهيم الحزمة فقط. حافظ على اتجاه وصحة كود Kotlin. وزع الأدلة على موضوعات الدرس المختلفة وعلى 14 صفحة مصدر على الأقل عندما تدعمها الحزمة، ولا تضف استشهادا لا تدعمه الأدلة.';
if(pageCanary)config.instructions=config.instructions.replace('وعلى 14 صفحة مصدر على الأقل عندما تدعمها الحزمة، ','').replace('ولا تضف استشهادا لا تدعمه الأدلة.','واستشهد فقط بصفحات تدعم السؤال والإجابة كلاهما دون توسيع قائمة الصفحات لزيادة التغطية.');
config.instructions='أنشئ ورقة عمل عربية للصف الحادي عشر من الدرس '+lesson.title+' فقط. 10 أسئلة و13 علامة: أربعة اختيار من متعدد بعلامة، ثلاثة صح أو خطأ بعلامة، وثلاث إجابات قصيرة بعلامتين. غط مفاهيم الحزمة بتنوع، واطلب فهما وتطبيقا لا استخراج كلمات. استخدم أمثلة تقييم بسيطة عندما تدعمها المفاهيم فقط. لا تدخل مفهوما من درس آخر. وزع مواقع الإجابات الصحيحة. كل حقيقة وإجابة ومشتت من مفاهيم الحزمة فقط، وأدلة السؤال والإجابة تدعم كل صفحة مستشهد بها بصورة مستقلة. لا تعيد أسئلة محفوظة حرفيا. النسخة مسودة تحتاج مراجعة المعلم.';
const profiles=openProfileDb(defaultProfileDb);const profile=profiles.getCurrentTeacherProfile({id:'local-teacher-1'});profiles.close();
if(!profile?.account.setup.teachingPairs.includes(demo.pair))throw Error('TEACHER_SCOPE_MISMATCH');
const principal={id:'local-teacher-1',local:true as const,teachingPairs:profile.account.setup.teachingPairs,catalog:demo.tree};
const request={task:'worksheet' as const,selection:{...demo.coordinates,unitId:unit.id,lessonId:lesson.id},config};
let terraCalls=0,lunaCalls=0;
const report:Record<string,unknown>={sourcePages:Array.from({length:second?22:28},(_,i)=>i+(second?95:67)),groundingPack:'NOT_RUN',document:'NOT_RUN',terraCalls:0,lunaCalls:0};
async function main(){
 const prepared=await prepareDevelopmentSource(request,principal);await verifyDevelopmentSource(prepared);
 if(JSON.stringify(prepared.source.pages.map(p=>p.physicalPage))!==JSON.stringify(report.sourcePages))throw Error('LESSON_BOUNDARY_MISMATCH');
 const {scope}=prepared;const pages=scope.provenance.physicalPages;
 const identity=packIdentity(scope,scope.lessons[0],scope.pages,defaultOpenAIModels.grounding);
 const key=digest(JSON.stringify([identity.key,prepared.fingerprint,packVersion]));
 report.source=prepared.path;report.sourceFingerprint=prepared.fingerprint;
 const env=parseEnv(await readFile('.env.local','utf8'));
 execFileSync('git',['check-ignore','-q','.env.local'],{stdio:'ignore'});
 if(!env.OPENAI_API_KEY?.trim())throw Error('CREDENTIAL_NOT_CONFIGURED');
 const store=openAIPilotStore(dbPath);
 try{
  let packKey:string|undefined;
  try{packKey=developmentPackKeys(scope,dbPath)[lesson.id];}catch{/* Requires a Terra pack; never substitutes text or a mock. */}
  if(!packKey){
   if(!second)throw Error('CACHED_PACK_REQUIRED_NO_TERRA');
   if(store.read(key))throw Error('GROUNDING_ALREADY_ATTEMPTED');
   const parts:({type:'input_text';text:string}|{type:'input_image';image_url:string;detail:'high'})[]=[{type:'input_text',text:JSON.stringify({lessonId:lesson.id,title:lesson.title,grade:11,physicalPages:pages,authority:'rendered_pdf_page',noTextExtraction:true})}];
   for(const p of prepared.source.pages)parts.push({type:'input_text',text:JSON.stringify({physicalPage:p.physicalPage,printedPage:p.printedPage})},{type:'input_image',image_url:'data:image/webp;base64,'+(await readFile(p.path)).toString('base64'),detail:'high'});
   const instructions=packInstructions(pages)+' All original page images are authoritative. The PDF text layer is damaged and is intentionally excluded. Preserve Kotlin operators and source-supported programming concepts. Include supported concepts across the complete supplied lesson, not just the opening situation.';
   const schema=packSchema(pages);
   const spec:ResponsesCall={model:defaultOpenAIModels.grounding,name:'lesson_grounding_pack',instructions,schema,outputLimit:7500,imagePaths:prepared.source.pages.map(p=>p.path),input:[{role:'user',content:parts}],generationRequestId:providerAttemptId('grade11-ground-'+key,'ground',pages,1)};
   const estimate=await estimateVisionRequestMaxCost({model:spec.model,imagePaths:spec.imagePaths!,textTokenUpperBound:JSON.stringify([instructions,schema,parts.filter(p=>p.type==='input_text')]).length*4,maxOutputTokens:spec.outputLimit});
   report.reservationEstimateMicroUsd=estimate.estimatedMaxCostMicroUsd;
   if(!execute){report.groundingPack='MISSING';report.preflight='SOURCE_VALIDATED';return;}
   process.env.ALLOW_EXTERNAL_TEXTBOOK_AI='true'; // Explicit one-process textbook-use authorization for this requested canary only.
   const lease=randomUUID();if(!store.claim(key,lease))throw Error('GROUNDING_ALREADY_CLAIMED');
   let usage:OpenAIUsage={},model:string|undefined;
   const adapter=openAIResponses(env.OPENAI_API_KEY,async(url,init)=>{if(terraCalls++)throw Error('TERRA_SINGLE_ATTEMPT_GUARD');return fetch(url,init);},{path:dbPath,limitMicroUsd:1_000_000});
   try{
    const start=Date.now();const raw=await adapter(spec,(u,m)=>{usage=u;model=m;});
    report.terraUsage=usage;report.terraCost=estimatedUsd(spec.model,usage);
    store.retainResponse({attemptId:spec.generationRequestId!,requestId:'grade11-ground-'+key,model:spec.model,response:raw,usage});
    let data;try{data=validatePack(raw,pages);store.responseValidation(spec.generationRequestId!,'VALIDATION_PASS');}catch(error){store.responseValidation(spec.generationRequestId!,'VALIDATION_FAIL',error instanceof GenerationError?{code:error.code,diagnostic:error.diagnostic}:{code:'INVALID_PACK'});throw error;}
    const pack:LessonGroundingPack={...identity,key,...data,generatedAt:new Date().toISOString(),responseModel:model,originalInputTokens:usage.inputTokens,originalEstimatedUsd:estimatedUsd(spec.model,usage)};
    if(!store.store(key,lease,JSON.stringify(pack)))throw Error('GROUNDING_PERSIST_FAILED');
    store.event({requestId:spec.generationRequestId!,teacherId:principal.id,operation:'ground',model:spec.model,edition:identity.bookEditionId,pages,status:'completed',...usage,durationMs:Date.now()-start});
    packKey=key;report.terraUsage=usage;report.terraCost=estimatedUsd(spec.model,usage);
   }finally{store.release(key,lease);}
  }
  report.groundingPack='VALID';
  if(!execute)return;
  const requestId=digest(JSON.stringify(['grade11-real-review-dataset-v1',scope.provenance,request,packKey,...(evidenceCanary?[cachedGenerationEvidenceVersion]:[])]));scope.provenance.requestId=requestId;
  const claim=store.claimLogical(principal.id,requestId,digest(JSON.stringify(request)));
  if(claim.status!=='OWNED')throw Error('CANARY_ALREADY_ATTEMPTED_'+claim.status);
  try{
   // No Terra fallback and no automatic repair/retry. The adapter preserves real budget/lease guards.
   const adapter=openAIResponses(env.OPENAI_API_KEY,async(url,init)=>{if(lunaCalls>=(3))throw Error('LUNA_CANARY_CALL_LIMIT');lunaCalls++;return fetch(url,init);},{path:dbPath,limitMicroUsd:1_000_000});
   const artifact=await generateCachedOpenAI(scope,'',{pages:36,images:36,chars:24000},defaultOpenAIModels,adapter,store,principal.id,{cachedPackKeys:{[lesson.id]:packKey!},singleGenerationAttempt:true,legacyWorksheetPilotQuality:false,normalizeEvidencePages:pageCanary,targetedEvidenceRepair:evidenceCanary,maxEvidenceRepairs:2});
   if(artifact.generationMeta?.quality?.status!=='PASS')throw Error('QUALITY_BLOCKED');
   visualArtifactStore(dbPath).record({requestId,teacherId:principal.id,task:'worksheet',bookEditionId:identity.bookEditionId,lessonIds:[lesson.id],pageCount:pages.length,groundingMode:'VALIDATED_CACHED_PACK',provider:'openai',model:defaultOpenAIModels.generation,requestedAt:artifact.createdAt,durationMs:0,status:'completed',modelCalls:lunaCalls},artifact);
   store.finishLogical(principal.id,requestId,artifact.id);report.document='DRAFT_HUMAN_REVIEW_REQUIRED';report.artifactId=artifact.id;report.quality=artifact.generationMeta?.quality;report.evidencePageFixes=artifact.generationMeta?.evidencePageFixes??[];
   report.lunaUsage=store.events(principal.id,requestId).filter(e=>e.operation==='generate'||e.operation==='repair').map(e=>({inputTokens:e.inputTokens,outputTokens:e.outputTokens,cost:estimatedUsd(e.model,e)}));
  }catch(error){store.finishLogical(principal.id,requestId);throw error;}
 }finally{store.close();}
}
try{await main();}catch(error){report.blocker=error instanceof GenerationError?{code:error.code,diagnostic:error.diagnostic}:error instanceof Error?error.message:'UNKNOWN';process.exitCode=1;}
finally{report.terraCalls=terraCalls;report.lunaCalls=lunaCalls;report.manualReviewRequired=true;report.approved=false;await writeFile(datasetFile,JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({...report,quality:report.quality?{status:(report.quality as {status:string}).status,score:(report.quality as {score:number}).score}:undefined},null,2));}
