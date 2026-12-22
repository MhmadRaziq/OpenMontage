import type { ResponsesAdapter, OpenAIUsage } from '../openai-responses.ts';
import { estimatedUsd } from '../local/openai-ledger.ts';
import { estimateVisionRequestMaxCost } from '../local/vision-cost-profile.ts';
import { GenerationError } from '../../src/lib/generation-contract.ts';
import type { usageStore } from './store.ts';
export function teacherCostAdapter(adapter:ResponsesAdapter,store:ReturnType<typeof usageStore>,teacher:string,request:string,groundingModel:string):ResponsesAdapter {
  return async(call,measured)=>{
    if(!call.generationRequestId)throw new GenerationError('PILOT_COST_ESTIMATE_UNAVAILABLE');
    const input=Array.isArray(call.input)?call.input:[];
    const images=input.flatMap(item=>'content' in item&&Array.isArray(item.content)?item.content.filter(p=>p.type==='input_image'):[]);
    const text=JSON.stringify([call.instructions,call.schema,input.map(item=>'content' in item&&Array.isArray(item.content)?{...item,content:item.content.filter(p=>p.type!=='input_image')}:item)]);
    let maximum:number;
    if(images.length){
      if(!call.imagePaths||call.imagePaths.length!==images.length)throw new GenerationError('PILOT_IMAGE_COST_ESTIMATE_UNAVAILABLE');
      maximum=(await estimateVisionRequestMaxCost({model:call.model,imagePaths:call.imagePaths,textTokenUpperBound:text.length*4,maxOutputTokens:call.outputLimit})).estimatedMaxCostMicroUsd;
    } else {
      const cost=estimatedUsd(call.model,{inputTokens:JSON.stringify([call.instructions,call.input,call.schema]).length*4+1024,outputTokens:call.outputLimit});
      if(cost===undefined)throw new GenerationError('PILOT_COST_ESTIMATE_UNAVAILABLE');maximum=Math.max(1,Math.ceil(cost*1e6));
    }
    const attempt=call.generationRequestId;
    const provider=call.model===groundingModel?'terra':'luna';
    store.reserveProviderAttempt(teacher,{logicalRequestId:request,...(provider==='terra'&&call.groundingAttemptId?{groundingAttemptId:call.groundingAttemptId}:{}),providerAttemptId:attempt,provider,reservation:maximum});
    let usage:OpenAIUsage|undefined;
    let providerRequestId:string|undefined;
    let completed=false;
    try{
      const result=await adapter(call,(u,m,meta)=>{usage=u;providerRequestId=meta?.providerRequestId;measured(u,m,meta);});
      completed=true;
      return result;
    }catch(error){
      const code=error instanceof GenerationError?error.code:'PROVIDER_ATTEMPT_FAILED';
      store.finishProviderAttempt(teacher,attempt,{status:usage?'failed':'uncertain',...(providerRequestId?{providerRequestId}:{}),
        ...(usage&&estimatedUsd(call.model,usage)!==undefined?{actualCost:Math.ceil(estimatedUsd(call.model,usage)!*1e6)}:{}),errorCode:code});
      throw error;
    }finally{
      const cost=usage&&estimatedUsd(call.model,usage);
      store.settle(teacher,attempt,cost===undefined?undefined:Math.ceil(cost*1e6));
      if(completed)store.finishProviderAttempt(teacher,attempt,{status:'completed',...(providerRequestId?{providerRequestId}:{}),
        ...(cost!==undefined?{actualCost:Math.ceil(cost*1e6)}:{})});
      else if(!usage)store.providerResponsePersistence(teacher,attempt,'not_received');
    }
  };
}
