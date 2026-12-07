import type {DatabaseSync} from 'node:sqlite';
import type {Artifact} from '../../src/types.ts';
import type {QualityContext} from '../../src/lib/generation-quality.ts';
import {validatePack,type LessonGroundingPack} from '../curriculum/grounding-pack.ts';
/** Read the same owner's artifact's exact source identities; never trigger grounding/provider work. */
export function readQuickEditContext(db:DatabaseSync,a:Artifact):Partial<QualityContext>{
 const available=db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='lesson_grounding_cache'").get();
 const keys=new Set(a.generationMeta?.cachedGrounding?.packs.map(p=>p.key)??[]);
 const packs:LessonGroundingPack[]=available?db.prepare("SELECT cache_key,payload FROM lesson_grounding_cache WHERE status='VALID'").all().flatMap(row=>{
  try{const p=JSON.parse(String(row.payload)) as LessonGroundingPack;
   if((keys.size&&!keys.has(String(row.cache_key)))||p.key!==row.cache_key||!a.scope.lessonIds.includes(p.lessonId)||p.bookEditionId!==a.scope.bookEdition||
    (a.generationMeta?.visualGrounding&&p.pdfSha256!==a.generationMeta.visualGrounding.pdfSha256))return[];
   validatePack(p,p.physicalPages);return[p];
  }catch{return[];}
 }):[];
 const full=a.scope.lessonIds.every(id=>packs.some(p=>p.lessonId===id));
 return{packs:full?packs:[],allowedPages:a.generationMeta?.visualGrounding?.physicalPages??packs.flatMap(p=>p.physicalPages)};
}
