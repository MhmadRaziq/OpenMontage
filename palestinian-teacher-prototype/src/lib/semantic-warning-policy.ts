import {normalizeArabicText} from '../assessment-generation/evidence-refs.ts';
export type QualityLevel='info'|'warning'|'blocking';
export type QualityConfidence='LOW'|'MEDIUM'|'HIGH';
export const semanticCalibrationVersion='provisional-semantic-1';
const limitations=new Set(['semantic_grounding_requires_review','unsupported_claims_require_source_review',
 'answer_semantics_requires_review','item_answer_semantics_requires_review','grade_difficulty_requires_review']);
/** Conservative policy, not empirically fitted: there are no teacher-final labels yet.
 * Absence of a semantic oracle is information, not evidence of an incorrect answer.
 * All existing blocking checks retain their exact predicates and compatibility flag.
 */
export function qualityIssuePolicy(code:string,blocking:boolean,mock:boolean){
 if(blocking)return{level:mock?'warning' as const:'blocking' as const,confidence:'HIGH' as const,basis:'STRUCTURAL' as const};
 if(limitations.has(code))return{level:'info' as const,confidence:'LOW' as const,basis:'REVIEW_REQUIRED' as const};
 return{level:'warning' as const,confidence:code==='grade_readability_review'?'LOW' as const:'MEDIUM' as const,basis:'HEURISTIC' as const};
}
/** Numeric notation and isolated technical labels are not non-Arabic prose. */
export function arabicClarityConcern(text:string,subject:string){
 if(/english|إنجليز|انجليز/iu.test(subject)||/\p{Script=Arabic}/u.test(text))return false;
 return (text.match(/[A-Za-z]{2,}/gu)?.length??0)>=3;
}
function demand(text:string){
 const n=normalizeArabicText(text);
 for(const [family,pattern]of [
  ['compare',/^(?:قارن|وازن)/u],['explain',/^(?:فسر|علل|اشرح)/u],['calculate',/^(?:احسب|اوجد|حل)/u],
  ['define',/^(?:عرف|ما المقصود|ما تعريف)/u],['recall',/^(?:اذكر|عدد|سم|حدد)/u],['infer',/^(?:استنتج|توقع)/u],
 ] as const)if(pattern.test(n))return family;
 return null;
}
export function conceptRepetitionConfidence(left:string,right:string){
 const l=demand(left),r=demand(right);
 return l&&l===r?{level:'warning' as const,confidence:'MEDIUM' as const}:{level:'info' as const,confidence:'LOW' as const};
}
