export const lessonReadinessStatuses=['READY','MISSING_GROUNDING_PACK','INVALID_PACK','SOURCE_UNREVIEWED','BOOK_UNCONFIRMED'] as const;
export type LessonReadinessStatus=typeof lessonReadinessStatuses[number];
export type LessonReadiness={lessonId:string;lessonTitle:string;unitId?:string;unitTitle:string;pages:number[];status:LessonReadinessStatus};
export type GenerationReadiness={ready:boolean;canPrepare?:boolean;lessons:LessonReadiness[]};
/** This server-verified result is the single gate for both creating and submitting. */
export function canGenerateFromReadiness(readiness:GenerationReadiness|null|undefined){
 return readiness?.ready===true||readiness?.canPrepare===true;
}
const retryableGenerationFailures=new Set(['network_error','backend_unavailable','backend_busy','ai_timeout','provider_rate_limited','ollama_unreachable','model_error','REPLACEMENT_ID_REQUIRED','OUTPUT_LIMIT_EXCEEDED']);
export function canRetryGenerationFailure(code:string|null|undefined){return !!code&&retryableGenerationFailures.has(code);}
export const lessonReadinessLabels:Record<LessonReadinessStatus,string>={READY:'جاهز للتوليد',MISSING_GROUNDING_PACK:'حزمة الدرس غير موجودة',INVALID_PACK:'حزمة الدرس غير صالحة أو لا تطابق المصدر',SOURCE_UNREVIEWED:'مصدر الدرس لم يجتز المراجعة',BOOK_UNCONFIRMED:'الكتاب غير معتمد حاليا'};
export function readinessPageLabel(pages:readonly number[]){
 const sorted=[...new Set(pages)].sort((a,b)=>a-b),ranges:string[]=[];
 for(let i=0;i<sorted.length;i++){const start=sorted[i];while(i+1<sorted.length&&sorted[i+1]===sorted[i]+1)i++;ranges.push(start===sorted[i]?String(start):`${start}–${sorted[i]}`);}
 return ranges.join('، ');
}
