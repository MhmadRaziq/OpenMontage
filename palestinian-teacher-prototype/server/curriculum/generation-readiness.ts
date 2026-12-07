import {existsSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import type {GenerationReadiness,LessonReadiness} from '../../src/data/generation-readiness.ts';
import {GenerationError} from '../../src/lib/generation-contract.ts';
import {packIdentity,packVersion,validatePack,type LessonGroundingPack} from './grounding-pack.ts';
import type {Grounding} from './visual-pilot.ts';
import {defaultOpenAIModels} from '../openai-responses.ts';
export type ReadinessInspection=GenerationReadiness&{keys:Record<string,string>};
/** Read-only, no provider or budget activity. Every selected lesson is inspected. */
export function inspectGenerationReadiness(scope:Grounding,path:string,options:{developmentOverride?:boolean;reviewed?:(id:string)=>boolean}={}):ReadinessInspection{
 let db:DatabaseSync|undefined;
 let rows:Record<string,unknown>[]=[];
 let cacheUnreadable=false;
 try{if(existsSync(path)){db=new DatabaseSync(path,{readOnly:true});if(db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='lesson_grounding_cache'").get())rows=db.prepare('SELECT cache_key,status,payload FROM lesson_grounding_cache ORDER BY created_at DESC').all();}}
 catch{cacheUnreadable=true;}finally{db?.close();}
 const keys:Record<string,string>={};
 const lessons:LessonReadiness[]=scope.lessons.map(lesson=>{
  const source=scope.context.lessons.find(l=>l.id===lesson.id);
  const unit=scope.context.units.find(u=>u.id===source?.unitId);
  const result:LessonReadiness={lessonId:lesson.id,lessonTitle:lesson.title,unitId:source?.unitId,unitTitle:unit?.titleAr??'',pages:[...lesson.pages],status:'MISSING_GROUNDING_PACK'};
  let invalid=cacheUnreadable;
  const expectedKey=packIdentity(scope,lesson,scope.pages.filter(p=>lesson.pages.includes(p.physicalPage)),defaultOpenAIModels.grounding).key;
  for(const row of rows){
   let p:LessonGroundingPack;
   try{const value:unknown=JSON.parse(String(row.payload));
    if(!value||typeof value!=='object'||Array.isArray(value))throw Error('invalid_pack_payload');
    p=value as LessonGroundingPack;
   }catch{if(row.cache_key===expectedKey)invalid=true;continue;}
   if(p.assignmentId!==scope.provenance.assignmentId||p.bookEditionId!==scope.provenance.bookEditionId||p.pdfSha256!==scope.provenance.pdfSha256||p.lessonId!==lesson.id)continue;
   try{
    if(row.status!=='VALID'||p.key!==row.cache_key||p.provider!=='openai'||p.model!==defaultOpenAIModels.grounding||p.schemaVersion!==packVersion.schema||p.promptVersion!==packVersion.prompt||JSON.stringify(p.physicalPages)!==JSON.stringify(lesson.pages)||
      (options.developmentOverride&&(p.lessonTitle!==lesson.title||p.unitId!==source?.unitId)))throw Error('invalid_pack');
    validatePack(p,lesson.pages);keys[lesson.id]=p.key;break;
   }catch{invalid=true;}
  }
  result.status=keys[lesson.id]?'READY':invalid?'INVALID_PACK':'MISSING_GROUNDING_PACK';
  if(!options.developmentOverride){
   if(scope.context.anchor.currentApplicability!=='CURRENT_CONFIRMED')result.status='BOOK_UNCONFIRMED';
   else {let reviewed=false;try{reviewed=options.reviewed?.(lesson.id)===true;}catch{/* Missing/stale review fails closed for this lesson only. */}
    if(!reviewed)result.status='SOURCE_UNREVIEWED';}
  }
  return result;
 });
 return {ready:lessons.length>0&&lessons.every(l=>l.status==='READY'),lessons,keys};
}
export function requireReadyPackKeys(result:ReadinessInspection){
 if(!result.ready){const status=result.lessons.find(l=>l.status!=='READY')?.status;
  throw new GenerationError(status==='SOURCE_UNREVIEWED'?'source_unreviewed':status==='BOOK_UNCONFIRMED'?'source_unreviewed':'cached_grounding_pack_missing');}
 return result.keys;
}
