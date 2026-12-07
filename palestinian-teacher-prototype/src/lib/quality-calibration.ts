import type {QualityIssue} from './generation-quality.ts';
export type CalibrationClass='TRUE_POSITIVE'|'FALSE_POSITIVE'|'MISSED_ISSUE'|'UNCERTAIN';
export type CalibrationAnnotation={code:string;path:string;decision:Exclude<CalibrationClass,'UNCERTAIN'>;reason:string};
export type CalibrationReview={status:'HUMAN_CONFIRMED';originalFingerprint:string;finalFingerprint:string;annotations:CalibrationAnnotation[]};
/** An edit or acceptance is not a per-rule human adjudication. No implicit labels. */
export function classifyCalibrationEvidence(input:{before:QualityIssue[];after?:QualityIssue[];originalFingerprint:string;finalFingerprint?:string;review?:CalibrationReview}){
 const observations=new Map(input.before.map(issue=>[issue.code+':'+issue.path,{code:issue.code,path:issue.path,presentBefore:true,presentAfter:input.after?.some(i=>i.code===issue.code&&i.path===issue.path)??null}]));
 for(const a of input.review?.annotations??[])if(!observations.has(a.code+':'+a.path))observations.set(a.code+':'+a.path,{code:a.code,path:a.path,presentBefore:false,presentAfter:input.after?.some(i=>i.code===a.code&&i.path===a.path)??null});
 const fresh=Boolean(input.review?.status==='HUMAN_CONFIRMED'&&input.finalFingerprint&&input.review.originalFingerprint===input.originalFingerprint&&input.review.finalFingerprint===input.finalFingerprint);
 return [...observations.values()].map(o=>{
  const annotations=input.review?.annotations.filter(a=>a.code===o.code&&a.path===o.path)??[];const a=annotations[0];
  const consistent=annotations.length===1&&a.reason.trim()&&(a.decision==='MISSED_ISSUE'?!o.presentBefore:o.presentBefore);
  const classification:CalibrationClass=fresh&&consistent?a.decision:'UNCERTAIN';
  return {...o,classification,reason:classification==='UNCERTAIN'?'No fresh explicit per-rule teacher adjudication; a changed/unchanged draft is not proof.':a.reason};
 });
}
