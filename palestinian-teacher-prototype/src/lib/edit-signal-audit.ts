/** Audited, deterministic signal eligibility; no persistence or provider access. */
import type { Artifact } from '../types.ts';
import {canonical,documentDiff,type DocumentHistory,type EditSignal} from './document-history.ts';

export type SignalAssessment = {
  signal: EditSignal; classification:'STRONG'|'WEAK'|'IGNORED';
  confidence:'HIGH'|'MEDIUM'|'LOW'; preferenceCandidate:boolean;
  minimumDistinctDocuments:number|null; reason:string;
};
export type AuditScope = {teacherId:string;documentType:string;gradeId:string;subjectId:string;semesterId:string};
export function signalScope(teacherId:string,artifact:Artifact):AuditScope {
  return {teacherId,documentType:artifact.generationMeta?.schoolAssessment?.documentType??artifact.generationMeta?.assessmentEngine?.documentType??artifact.type,
    gradeId:artifact.scope.gradeId,subjectId:artifact.scope.subjectId,semesterId:artifact.scope.semesterId};
}
const strings=(value:unknown):value is string[]=>Array.isArray(value)&&value.every(x=>typeof x==='string');
function permutation(before:unknown,after:unknown){
  return strings(before)&&strings(after)&&before.length===after.length&&new Set(before).size===before.length&&
    new Set(after).size===after.length&&canonical([...before].sort())===canonical([...after].sort());
}
export function assessEditSignal(signal:EditSignal):SignalAssessment {
  const result=(classification:SignalAssessment['classification'],confidence:SignalAssessment['confidence'],
    preferenceCandidate:boolean,minimumDistinctDocuments:number|null,reason:string):SignalAssessment=>
    ({signal,classification,confidence,preferenceCandidate,minimumDistinctDocuments,reason});
  const ignore=(reason:string)=>result('IGNORED','HIGH',false,null,reason);
  const weak=(reason:string)=>result('WEAK','LOW',true,5,reason);
  if(canonical(signal.before)===canonical(signal.after))return ignore('NO_CHANGE');
  if(typeof signal.before==='string'&&typeof signal.after==='string'&&
     signal.before.trim().replace(/\s+/gu,' ')===signal.after.trim().replace(/\s+/gu,' ')) return ignore('WHITESPACE_ONLY');
  switch(signal.kind){
    case 'question_count_changed':
      return Number.isSafeInteger(signal.before)&&Number.isSafeInteger(signal.after)&&Number(signal.before)>=0&&Number(signal.after)>=0
        ?result('STRONG','HIGH',true,3,'TOP_LEVEL_COUNT_ONLY_VERIFY_COUNT_UNIT'):ignore('INVALID_COUNT');
    case 'question_type_changed':
      return typeof signal.before==='string'&&typeof signal.after==='string'&&signal.before.trim()&&signal.after.trim()
        ?result('STRONG','HIGH',true,3,'EXPLICIT_TYPE_CHANGE_DEDUP_TYPE_FIELDS'):ignore('TYPE_METADATA_ADDED_OR_INVALID');
    case 'difficulty_changed':
      return typeof signal.before==='string'&&typeof signal.after==='string'&&signal.before.trim()&&signal.after.trim()
        ?result('STRONG','MEDIUM',true,3,'EXPLICIT_DIFFICULTY_LABEL_NOT_SEMANTIC_DIFFICULTY'):ignore('INVALID_DIFFICULTY');
    case 'marks_changed':
      return typeof signal.before==='number'&&typeof signal.after==='number'&&Number.isFinite(signal.before)&&Number.isFinite(signal.after)
        ?result('STRONG','HIGH',true,3,'VALIDATE_TOTALS_AND_DEDUP_PARENT_CHILD'):ignore('INVALID_MARKS');
    case 'answer_key_changed':
      return result('STRONG','HIGH',false,null,'CONTENT_CORRECTION_NOT_A_FACTUAL_PREFERENCE');
    case 'section_order_changed':
      return permutation(signal.before,signal.after)?result('STRONG','HIGH',true,3,'PURE_REORDER_MAP_STABLE_SECTION_ROLES'):ignore('SECTION_MEMBERSHIP_CHANGE_NOT_REORDER');
    case 'question_added': case 'question_deleted':
      return result('STRONG','MEDIUM',true,4,'SINGLE_EVENT_NOT_PATTERN_REQUIRE_REPEATED_VALID_INTENT');
    case 'question_order_changed':
      return permutation(signal.before,signal.after)?weak('QUESTION_REORDER_INTENT_UNCONFIRMED'):ignore('DERIVED_ORDER_CHANGE_FROM_MEMBERSHIP');
    case 'section_deleted':
      return result('STRONG','MEDIUM',true,4,'SECTION_REMOVAL_REQUIRE_ROLE_AND_REPEATED_VALID_INTENT');
    case 'section_changed':
      return weak('BROAD_SECTION_CHANGE_NEEDS_FIELD_LEVEL_REVIEW');
    case 'formatting_changed':
      if(typeof signal.before==='string'&&typeof signal.after==='string'&&
        signal.before.replace(/\p{P}/gu,'').trim()===signal.after.replace(/\p{P}/gu,'').trim())return ignore('PUNCTUATION_ONLY_NOT_STYLE_EVIDENCE');
      if(signal.path==='schoolName')return ignore('PERSONAL_SCHOOL_DATA_NOT_PREFERENCE');
      if(signal.path==='printSettings'){
        const before=signal.before as Artifact['printSettings'],after=signal.after as Artifact['printSettings'];
        if(before?.showAnswers!==after?.showAnswers)return ignore('ANSWER_VISIBILITY_MUST_NEVER_BECOME_AUTOMATIC_DEFAULT');
      }
      return weak('BROAD_LABEL_MAY_INCLUDE_TITLE_INSTRUCTIONS_DURATION_OR_APPROACH');
    case 'wording_changed':
      if(/\.items$/.test(signal.path))return ignore('CONTAINER_DIFF_USE_ITEM_LEVEL_EVENTS');
      if(/\.activitySectionId$/.test(signal.path))return ignore('INTERNAL_IDENTIFIER_NOT_PREFERENCE');
      if(/\.(expression|options|comparison)$/.test(signal.path))return result('WEAK','LOW',false,null,'CONTENT_OR_NOTATION_CHANGE_REQUIRES_REVIEW');
      if(typeof signal.before==='string'&&typeof signal.after==='string'&&
        signal.before.replace(/\p{P}/gu,'').trim()===signal.after.replace(/\p{P}/gu,'').trim())return ignore('PUNCTUATION_ONLY_NOT_STYLE_EVIDENCE');
      return weak('WORDING_CHANGE_DOES_NOT_PROVE_DIFFICULTY_OR_STYLE');
    default:return ignore('UNKNOWN_SIGNAL_KIND');
  }
}

export type HistorySignalAudit = {
  status:'CANDIDATE_OBSERVATIONS'|'IGNORED';reason:string;scope:AuditScope|null;
  documentId:string;version:number|null;signals:SignalAssessment[];
};
/** One final snapshot per document, never a count of saves. Caller must verify teacher ownership. */
export function auditHistorySignals(history:DocumentHistory,teacherId:string):HistorySignalAudit {
  const blocked=(reason:string):HistorySignalAudit=>({status:'IGNORED',reason,scope:null,documentId:history.documentId,version:null,signals:[]});
  if(!teacherId.trim())return blocked('TEACHER_SCOPE_MISSING');
  if(history.duplicateOf)return blocked('DUPLICATE_LINEAGE_NOT_INDEPENDENT_DOCUMENT');
  const baseline=history.versions[0],last=history.versions.at(-1);
  if(!history.originalAvailable||baseline?.kind!=='GENERATED')return blocked('AI_BASELINE_UNAVAILABLE');
  if(!last||last.kind!=='FINAL')return blocked('LATEST_STATE_NOT_EXPLICIT_FINAL');
  if(history.versions.some((v,i)=>v.number!==i+1||v.snapshot.id!==history.documentId))return blocked('INVALID_VERSION_CHAIN');
  const scope=signalScope(teacherId,last.snapshot);
  if(!scope.gradeId||!scope.subjectId||!scope.semesterId)return blocked('CURRICULUM_SCOPE_MISSING');
  if(canonical(scope)!==canonical(signalScope(teacherId,baseline.snapshot)))return blocked('CURRICULUM_OR_DOCUMENT_TYPE_CHANGED');
  const actual=documentDiff(baseline.snapshot,last.snapshot);
  if(canonical(actual)!==canonical(last.fromOriginal))return blocked('DIFF_SNAPSHOT_MISMATCH');
  const seen=new Set<string>();
  const signals=actual.map(signal=>{
    const assessment=assessEditSignal(signal);
    // The duplicate type/typeQuestion representations describe one edit, not independent evidence.
    const key=signal.kind==='question_type_changed'?signal.path.replace(/\.(type|questionType)$/u,'.type'):signal.kind+':'+signal.path;
    if(seen.has(key))return {...assessment,classification:'IGNORED' as const,preferenceCandidate:false,minimumDistinctDocuments:null,reason:'DUPLICATE_ATTRIBUTE_OBSERVATION'};
    seen.add(key);return assessment;
  });
  return {status:'CANDIDATE_OBSERVATIONS',reason:'PROVISIONAL_SINGLE_DOCUMENT_OBSERVATIONS_NOT_PREFERENCES',scope,documentId:history.documentId,version:last.number,signals};
}
