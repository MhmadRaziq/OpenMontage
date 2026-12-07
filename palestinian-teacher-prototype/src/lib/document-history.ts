import type {TeacherDocumentReview} from './document-review.ts';
import {qualityFingerprint} from './generation-quality.ts';
import type { Artifact } from '../types.ts';

export type VersionKind = 'GENERATED' | 'EDITED' | 'FINAL' | 'RESTORED' | 'DUPLICATED' | 'LEGACY';
export type EditSignal = { kind: string; path: string; before?: unknown; after?: unknown };
export type DocumentVersion = {
  id: string; number: number; kind: VersionKind; createdAt: string; snapshot: Artifact;
  fromOriginal: EditSignal[]; fromPrevious: EditSignal[]; restoredFrom?: number;
};
export type DocumentHistory = {
  schemaVersion: 1; documentId: string; originalAvailable: boolean;
  duplicateOf?: string; versions: DocumentVersion[]; reviews?:TeacherDocumentReview[];
};
export const versionLabels: Record<VersionKind, string> = {
  GENERATED: 'مولدة', EDITED: 'معدلة', FINAL: 'نهائية', RESTORED: 'مستعادة', DUPLICATED: 'نسخة مكررة', LEGACY: 'نسخة سابقة',
};
export function canonical(value: unknown): string {
  if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']';
  if (value && typeof value === 'object') return '{' + Object.entries(value).filter(([,v])=>v !== undefined)
    .sort(([a],[b])=>a.localeCompare(b)).map(([k,v])=>JSON.stringify(k)+':'+canonical(v)).join(',') + '}';
  return JSON.stringify(value) ?? 'null';
}
const copy = <T>(v: T): T => structuredClone(v);
// View/bookmark timestamps are not document edits. Source/provenance stays in every snapshot.
export function documentContent(a: Artifact) {
  const { id: _id, createdAt: _created, updatedAt: _updated, saved: _saved, generationMeta, ...content } = a;
  // Quality freshness is audit metadata, not a teacher edit or an extra save.
  const {quality:_quality,...provenance}=generationMeta??{};
  return canonical({...content,...(generationMeta?{generationMeta:provenance}:{})});
}
export function documentDiff(original: Artifact, current: Artifact): EditSignal[] {
  const changes: EditSignal[] = [];
  const add = (kind: string, path: string, before: unknown, after: unknown) => {
    if (canonical(before) !== canonical(after)) changes.push({kind,path,before:copy(before),after:copy(after)});
  };
  for (const key of ['title','instructions','schoolName','duration','target','difficulty','approach','printSettings','documentHeader'] as const)
    add(key === 'difficulty' ? 'difficulty_changed' : key === 'target' ? 'marks_changed' : 'formatting_changed', key, original[key], current[key]);
  add('question_count_changed','questions.length',original.questions.length,current.questions.length);
  const prior = new Map(original.questions.map(q=>[q.id,q]));
  const now = new Map(current.questions.map(q=>[q.id,q]));
  for (const q of original.questions) if (!now.has(q.id)) changes.push({kind:'question_deleted',path:`questions.${q.id}`,before:copy(q)});
  for (const q of current.questions) {
    const old = prior.get(q.id);
    if (!old) { changes.push({kind:'question_added',path:`questions.${q.id}`,after:copy(q)}); continue; }
    for (const key of ['type','questionType','difficulty','prompt','problemStatement','parts','expression','options','answer','rubric','marks','items','activitySectionId','visualCaption','comparison'] as const)
      add(key === 'difficulty' ? 'difficulty_changed' : key === 'type'||key === 'questionType' ? 'question_type_changed' : key === 'answer'||key === 'rubric' ? 'answer_key_changed' : key === 'marks' ? 'marks_changed' : 'wording_changed',`questions.${q.id}.${key}`,old[key],q[key]);
    const oldParts=new Map((old.parts??[]).map(p=>[p.id,p]));
    for(const part of q.parts??[]){const before=oldParts.get(part.id);if(!before)continue;
      for(const field of ['prompt','answer','rubric','marks'] as const)add(field==='marks'?'marks_changed':field==='answer'||field==='rubric'?'answer_key_changed':'wording_changed',`questions.${q.id}.parts.${part.id}.${field}`,before[field],part[field]);
    }
    const oldItems=new Map((old.items??[]).map(item=>[item.id,item]));
    const currentItems=new Map((q.items??[]).map(item=>[item.id,item]));
    for(const item of old.items??[]) if(!currentItems.has(item.id)) changes.push({kind:'question_deleted',path:`questions.${q.id}.items.${item.id}`,before:copy(item)});
    for(const item of q.items??[]) {
      const before=oldItems.get(item.id);
      if(!before) {changes.push({kind:'question_added',path:`questions.${q.id}.items.${item.id}`,after:copy(item)});continue;}
      for(const field of ['prompt','label','answer','rubric','marks','difficulty'] as const)
        add(field==='difficulty'?'difficulty_changed':field==='marks'?'marks_changed':field==='answer'||field==='rubric'?'answer_key_changed':'wording_changed',`questions.${q.id}.items.${item.id}.${field}`,before[field],item[field]);
    }
  }
  add('question_order_changed','questions.order',original.questions.map(q=>q.id),current.questions.map(q=>q.id));
  add('section_order_changed','sections.order',original.sections.map(s=>s.id),current.sections.map(s=>s.id));
  const oldSections = new Map(original.sections.map(s=>[s.id,s]));
  for (const s of current.sections) add('section_changed',`sections.${s.id}`,oldSections.get(s.id),s);
  for (const s of original.sections) if (!current.sections.some(n=>n.id===s.id)) changes.push({kind:'section_deleted',path:`sections.${s.id}`,before:copy(s)});
  return changes;
}
export function createHistory(artifact: Artifact, kind: 'GENERATED'|'LEGACY' = 'GENERATED'): DocumentHistory {
  return {schemaVersion:1,documentId:artifact.id,originalAvailable:kind==='GENERATED',versions:[{
    id:crypto.randomUUID(),number:1,kind,createdAt:artifact.createdAt,snapshot:copy(artifact),fromOriginal:[],fromPrevious:[],
  }]};
}
export function appendVersion(history: DocumentHistory, artifact: Artifact, kind: Exclude<VersionKind,'GENERATED'|'LEGACY'>, restoredFrom?: number): DocumentHistory {
  if (history.documentId !== artifact.id) throw Error('document_history_identity_mismatch');
  const last = history.versions.at(-1)!;
  if (documentContent(last.snapshot) === documentContent(artifact) && kind !== 'RESTORED' && kind !== 'DUPLICATED' && (kind !== 'FINAL' || last.kind === 'FINAL')) return history;
  const snapshot=copy(artifact);
  if(snapshot.generationMeta?.quality&&documentDiff(last.snapshot,artifact).length&&snapshot.generationMeta.quality.contentFingerprint!==qualityFingerprint(snapshot)){
    snapshot.generationMeta.quality={...snapshot.generationMeta.quality,status:'NEEDS_RECHECK'};
  }
  const version: DocumentVersion = {id:crypto.randomUUID(),number:last.number+1,kind,createdAt:new Date().toISOString(),
    snapshot,fromOriginal:documentDiff(history.versions[0].snapshot,artifact),fromPrevious:documentDiff(last.snapshot,artifact),
    ...(restoredFrom !== undefined ? {restoredFrom} : {})};
  return {...history,versions:[...history.versions,version]};
}
export function duplicateHistory(history: DocumentHistory, current: Artifact): { artifact: Artifact; history: DocumentHistory } {
  const now = new Date().toISOString(), id = crypto.randomUUID();
  const artifact = {...copy(current),id,title:current.title+' — نسخة',createdAt:now,updatedAt:now,saved:false};
  delete artifact.printReadiness;
  const baseline = {...copy(history.versions[0].snapshot),id,createdAt:now,updatedAt:now,saved:false};
  const next = createHistory(baseline,history.originalAvailable?'GENERATED':'LEGACY');
  next.duplicateOf=history.documentId;
  return {artifact,history:appendVersion(next,artifact,'DUPLICATED')};
}
