/** DEV-only orchestration of existing source preparation, guarded adapter and pack cache.
 * No alternate OCR/generation engine and no relaxed source or evidence validation. */
import {randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {prepareDevelopmentSource,verifyDevelopmentSource} from './development-source.ts';
import {digest} from './development-generation.ts';
import {openAIPilotStore,estimatedUsd} from './openai-ledger.ts';
import {visualDbPath} from './visual-artifacts.ts';
import {packIdentity,packInstructions,packSchema,packVersion,validatePack,type LessonGroundingPack} from '../curriculum/grounding-pack.ts';
import {providerAttemptId} from '../curriculum/cached-openai.ts';
import {inspectGenerationReadiness} from '../curriculum/generation-readiness.ts';
import type {Grounding,VisualPilotSettings} from '../curriculum/visual-pilot.ts';
import type {Principal} from '../curriculum/teacher-access.ts';
import type {ResponsesCall,OpenAIUsage,ResponsesMeasuredMetadata} from '../openai-responses.ts';
import {GenerationError} from '../../src/lib/generation-contract.ts';

/** Rebuild a per-lesson request without dropping the teacher's curriculum path. */
export function developmentLessonPreparationRequest(scope:Grounding,lessonId:string){
 const lesson=scope.context.lessons.find(entry=>entry.id===lessonId);
 if(!lesson)throw new GenerationError('source_missing');
 return {...scope.context.input,selection:{...scope.context.input.selection,
  gradeId:scope.context.anchor.grade.id,branchId:scope.context.anchor.branch?.id,
  specializationId:scope.context.anchor.specialization?.id,semester:scope.context.anchor.semester.number,
  subjectId:scope.context.anchor.subject.id,assignmentId:scope.provenance.assignmentId,
  unitId:lesson.unitId,lessonId},config:{...scope.context.config,lessonIds:[lessonId]}};
}

export async function prepareDevelopmentLessonPacks(scope:Grounding,principal:Principal,settings:VisualPilotSettings,profileDb?:string,sourceIO={prepare:prepareDevelopmentSource,verify:verifyDevelopmentSource}){
 if(!settings.authorizedExternalUse||!settings.cachedOpenAI?.adapter)throw new GenerationError('external_use_not_authorized');
 const path=visualDbPath(profileDb),{models,adapter}=settings.cachedOpenAI;
 for(const lesson of scope.lessons){
  const inspection=inspectGenerationReadiness(scope,path,{developmentOverride:true});
  const state=inspection.lessons.find(l=>l.lessonId===lesson.id);
  if(state?.status==='READY')continue;
  if(state?.status!=='MISSING_GROUNDING_PACK')throw new GenerationError('invalid_grounding_pack');
  const request=developmentLessonPreparationRequest(scope,lesson.id);
  const prepared=await sourceIO.prepare(request,principal);await sourceIO.verify(prepared);
  const pages=prepared.source.pages.map(p=>p.physicalPage);
  if(JSON.stringify(pages)!==JSON.stringify(lesson.pages))throw new GenerationError('source_missing');
  const identity=packIdentity(prepared.scope,prepared.scope.lessons[0],prepared.scope.pages,models.grounding);
  const key=digest(JSON.stringify([identity.key,prepared.fingerprint,packVersion])),requestId='grade11-ground-'+key;
  const store=openAIPilotStore(path),lease=randomUUID();
  try{
   // Existing failed/ambiguous executions remain protected. No automatic force retry.
   if(store.read(key)||!store.claim(key,lease))throw new GenerationError('backend_busy');
   let usage:OpenAIUsage={},responseModel:string|undefined,metadata:ResponsesMeasuredMetadata|undefined;
   const attemptId=providerAttemptId(requestId,'ground',pages,1),started=Date.now();
   try{
    const content:({type:'input_text';text:string}|{type:'input_image';image_url:string;detail:'high'})[]=[{type:'input_text',text:JSON.stringify({lesson:lesson.title,physicalPages:pages,authority:'rendered_pdf_page'})}];
    for(const page of prepared.source.pages)content.push({type:'input_text',text:JSON.stringify({physicalPage:page.physicalPage,printedPage:page.printedPage})},{type:'input_image',image_url:'data:image/webp;base64,'+(await readFile(page.path)).toString('base64'),detail:'high'});
    const spec:ResponsesCall={model:models.grounding,name:'lesson_grounding_pack',instructions:packInstructions(pages)+' Rendered PDF images are authoritative. Do not invent unsupported content.',schema:packSchema(pages),input:[{role:'user',content}],imagePaths:prepared.source.pages.map(p=>p.path),outputLimit:7500,generationRequestId:attemptId};
    const raw=await adapter(spec,(u,m,meta)=>{usage=u;responseModel=m;metadata=meta;});
    store.retainResponse({attemptId,requestId,model:spec.model,response:raw,usage,...metadata});
    let data;try{data=validatePack(raw,pages);store.responseValidation(attemptId,'VALIDATION_PASS');}catch(error){store.responseValidation(attemptId,'VALIDATION_FAIL',{code:'invalid_grounding_pack'});throw error;}
    const pack:LessonGroundingPack={...identity,key,...data,generatedAt:new Date().toISOString(),responseModel,originalInputTokens:usage.inputTokens,originalEstimatedUsd:estimatedUsd(spec.model,usage)};
    if(!store.store(key,lease,JSON.stringify(pack)))throw new GenerationError('backend_busy');
    store.event({requestId,teacherId:principal.id,operation:'ground',model:models.grounding,edition:identity.bookEditionId,pages,status:'completed',durationMs:Date.now()-started,...usage});
   }finally{store.release(key,lease);}
  }finally{store.close();}
 }
}
