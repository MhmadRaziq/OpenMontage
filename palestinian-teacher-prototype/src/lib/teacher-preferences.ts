import type {Artifact,Config,MixRow,QuestionType} from '../types.ts';
import {sectionTypes,timedSections} from './generation-contract.ts';
import type {DocumentHistory} from './document-history.ts';
import {canonical,documentContent,documentDiff} from './document-history.ts';
import {auditHistorySignals,assessEditSignal} from './edit-signal-audit.ts';

export type PreferenceScope={teacherId:string;documentType:string;gradeId:string|null;subjectId:string|null;semesterId:string|null};
export type PreferenceKey='question_count'|'question_types'|'difficulty'|'marks_distribution'|'section_order'|'duration'|'approach'|`pattern_${QuestionType}`;
export type Preference={demoExample?:boolean;id:string;scope:PreferenceScope;key:PreferenceKey;value:unknown;strength:'STRONG'|'WEAK';confidence:number;
 evidenceCount:number;lessonsCount:number;daysCount:number;firstObserved:string;lastObserved:string;
 active:boolean;thresholdMet:boolean;disabled:boolean;deleted:boolean;confirmed:boolean;global:boolean;sourcePreferenceId?:string;labels?:{grade:string;subject:string;semester:string}};
export type HistoryExample={history:DocumentHistory;current?:Artifact};
const types:QuestionType[]=['mcq','true_false','short','problem'];
const difficulties=['سهل','متوازن','متقدم'];
const approaches=['تلقائي','تعلم نشط','تعلم تعاوني'];
const roles:string[]=[...sectionTypes];
export const preferenceId=(scope:PreferenceScope,key:PreferenceKey)=>canonical([scope,key]);
const scopeKey=(scope:PreferenceScope)=>canonical(scope);
const day=(date:string)=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Hebron',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(date));
const integer=(n:unknown,min:number,max:number)=>typeof n==='number'&&Number.isSafeInteger(n)&&n>=min&&n<=max;

/** Conservative final-document checks. Neither validates new facts nor learns answer content. */
export function validPreferenceDocument(a:Artifact,baseline:Artifact){
 if(!a.title?.trim()||!difficulties.includes(a.difficulty)||!Array.isArray(a.questions)||!Array.isArray(a.sections))return false;
 const provenance=(item:Artifact)=>{const {quality:_quality,...meta}=item.generationMeta??{};return meta;};
 if(canonical(a.curriculumSnapshot)!==canonical(baseline.curriculumSnapshot)||canonical(provenance(a))!==canonical(provenance(baseline)))return false;
 if(a.type==='lesson_plan')return !a.questions.length&&a.sections.length===roles.length&&new Set(a.sections.map(s=>s.id)).size===a.sections.length&&
  a.sections.every(s=>s.title?.trim()&&s.text?.trim())&&a.sections.reduce((n,s)=>n+(s.minutes??0),0)===a.duration&&
  (a.generationMeta?.mode!=='real'||(new Set(a.sections.map(s=>s.type)).size===roles.length&&a.sections.every(s=>s.type&&roles.includes(s.type)&&
    (timedSections.includes(s.type)?integer(s.minutes,1,a.duration):s.minutes===undefined))));
 if(!a.questions.length||a.questions.length>80||new Set(a.questions.map(q=>q.id)).size!==a.questions.length)return false;
 const evidence=new Set(baseline.questions.flatMap(q=>[...(q.sourceEvidence??[]),...(q.answerEvidence??[])]));
 const pages=new Set(baseline.generationMeta?.visualGrounding?.physicalPages??baseline.questions.flatMap(q=>(q.sources??[]).map(s=>s.page)));
 let total=0;
 for(const q of a.questions){
  if(!types.includes(q.type)||!q.prompt?.trim()||!q.answer?.trim()||!q.rubric?.trim()||q.reviewAnswer||!integer(q.marks,1,200))return false;
  if(q.type==='mcq'&&(q.options.length!==4||new Set(q.options).size!==4))return false;
  if(q.items&&(q.items.length===0||new Set(q.items.map(i=>i.id)).size!==q.items.length||q.items.some(i=>!i.prompt?.trim()||!integer(i.marks,1,200))||q.items.reduce((n,i)=>n+i.marks,0)!==q.marks))return false;
  if((q.sources??[]).some(s=>!pages.has(s.page)))return false;
  if([...(q.sourceEvidence??[]),...(q.answerEvidence??[])].some(id=>!evidence.has(id)))return false;
  if(a.generationMeta?.mode==='real'&&!baseline.questions.some(old=>old.id===q.id)&&(!q.sourceEvidence?.length||!q.answerEvidence?.length))return false;
  total+=q.marks;
 }
 return integer(a.target,1,200)&&total===a.target;
}
type Feature={key:PreferenceKey;value:unknown;prior:unknown;changed:boolean;minimum:number;lessons:number;strength:'STRONG'|'WEAK'};
function features(before:Artifact,after:Artifact):Feature[]{
 const result:Feature[]=[];
 const add=(key:PreferenceKey,value:unknown,prior:unknown,minimum=3,lessons=2,strength:'STRONG'|'WEAK'='STRONG')=>
  result.push({key,value,prior,changed:canonical(value)!==canonical(prior),minimum,lessons,strength});
 add('difficulty',after.difficulty,before.difficulty);
 if(integer(after.duration,after.type==='lesson_plan'?20:5,after.type==='lesson_plan'?120:180))add('duration',after.duration,before.duration,5,3,'WEAK');
 if(approaches.includes(after.approach))add('approach',after.approach,before.approach,5,3,'WEAK');
 const sectionRoles=(a:Artifact)=>a.sections.map(s=>s.type??(roles.includes(s.id)?s.id:''));
 const oldOrder=sectionRoles(before),newOrder=sectionRoles(after);
 if(newOrder.length&&newOrder.every(r=>roles.includes(r))&&new Set(newOrder).size===newOrder.length&&canonical([...newOrder].sort())===canonical([...oldOrder].sort()))add('section_order',newOrder,oldOrder);
 if(after.type==='lesson_plan')return result;
 const count=(a:Artifact)=>a.questions.reduce((n,q)=>n+(q.items?.length??1),0);
 if(count(after)<=80)add('question_count',count(after),count(before));
 // Group counts are not question-type counts in V2.1. Do not guess child categories.
 if([...before.questions,...after.questions].some(q=>q.items?.length))return result;
 const counts=(a:Artifact)=>Object.fromEntries(types.map(t=>[t,a.questions.filter(q=>q.type===t).length]));
 const changedType=documentDiff(before,after).some(s=>s.kind==='question_type_changed'&&assessEditSignal(s).preferenceCandidate);
 add('question_types',counts(after),counts(before),changedType?3:4,changedType?2:3);
 const distribution=(a:Artifact)=>types.map(type=>{const qs=a.questions.filter(q=>q.type===type);return{type,enabled:qs.length>0,count:Math.max(1,qs.length),marks:qs[0]?.marks??1};});
 const uniform=(a:Artifact)=>types.every(t=>new Set(a.questions.filter(q=>q.type===t).map(q=>q.marks)).size<=1);
 if(uniform(after)&&uniform(before))add('marks_distribution',distribution(after),distribution(before));
 for(const type of types){
  const current=after.questions.filter(q=>q.type===type).length,prior=before.questions.filter(q=>q.type===type).length;
  const membershipChanged=after.questions.some(q=>q.type===type&&!before.questions.some(old=>old.id===q.id))||before.questions.some(q=>q.type===type&&!after.questions.some(next=>next.id===q.id));
  add(`pattern_${type}`,current,prior,4,3);
  result.at(-1)!.changed=membershipChanged&&current!==prior;
 }
 return result;
}
/** Rebuild aggregate evidence from current finals; no append-only vote counter to inflate/revive old edits. */
export function learnTeacherPreferences(teacherId:string,examples:HistoryExample[],previous:Preference[]=[],allowMock=false):Preference[]{
 const groups=new Map<string,{scope:PreferenceScope;docs:{a:Artifact;date:string;features:Feature[]}[]}>();
 const roots=new Set<string>();
 for(const {history,current} of examples){
  if(roots.has(history.documentId))continue;roots.add(history.documentId);
  const audit=auditHistorySignals(history,teacherId),first=history.versions[0]?.snapshot,last=history.versions.at(-1);
  if(history.versions.some(v=>v.kind==='RESTORED'||v.restoredFrom!==undefined))continue;
  if(audit.status!=='CANDIDATE_OBSERVATIONS'||!audit.scope||!first||!last)continue;
  const a=last.snapshot;
  if(!allowMock&&a.generationMeta?.mode!=='real')continue;
  if(current&&documentContent(current)!==documentContent(a))continue;
  if(!Number.isFinite(Date.parse(last.createdAt))||!validPreferenceDocument(first,first)||!validPreferenceDocument(a,first))continue;
  // Corrections are content QA, not style. Hold the document rather than infer intent from repair.
  if(audit.signals.some(s=>s.signal.kind==='answer_key_changed'||/\.(expression|options)$/u.test(s.signal.path)))continue;
  const scope:PreferenceScope=audit.scope;
  const context=canonical([a.generationMeta?.provider,a.generationMeta?.model,a.generationMeta?.assessmentEngine?.compilerVersion,a.scope.bookEdition]);
  const key=scopeKey(scope)+context;
  if(!groups.has(key))groups.set(key,{scope,docs:[]});
  groups.get(key)!.docs.push({a,date:last.createdAt,features:features(first,a)});
 }
 const learned=new Map<string,Preference>();
 for(const {scope,docs} of groups.values()){
  const keys=new Set(docs.flatMap(d=>d.features.map(f=>f.key)));
  for(const key of keys){
   const opportunities=docs.filter(d=>d.features.some(f=>f.key===key));
   const candidates=new Map<string,Feature>();
   for(const doc of opportunities)for(const f of doc.features)if(f.key===key&&f.changed)candidates.set(canonical(f.value),f);
   for(const f of candidates.values()){
    const comparable=opportunities.filter(d=>d.features.some(item=>item.key===key&&(item.changed||canonical(item.prior)!==canonical(f.value))));
    const evidence=comparable.filter(d=>d.features.some(item=>item.key===key&&item.changed&&canonical(item.value)===canonical(f.value)));
    const lessonsCount=new Set(evidence.flatMap(d=>d.a.scope.lessonIds)).size;
    const daysCount=new Set(evidence.map(d=>day(d.date))).size;
    const confidence=evidence.length/comparable.length;
    const minimum=Math.max(f.minimum,...evidence.map(d=>d.features.find(item=>item.key===key)!.minimum));
    const minimumLessons=Math.max(f.lessons,...evidence.map(d=>d.features.find(item=>item.key===key)!.lessons));
    const thresholdMet=evidence.length>=minimum&&lessonsCount>=minimumLessons&&daysCount>=2&&confidence>=.75;
    const dates=evidence.map(d=>d.date).sort(),id=preferenceId(scope,key),old=previous.find(p=>p.id===id&&p.scope.teacherId===teacherId);
    const sameValue=old&&canonical(old.value)===canonical(f.value);
    const p:Preference={id,scope,key,value:f.value,strength:f.strength,confidence,evidenceCount:evidence.length,lessonsCount,daysCount,
      firstObserved:dates[0],lastObserved:dates.at(-1)!,labels:{grade:evidence[0].a.scope.gradeLabel,subject:evidence[0].a.scope.subjectLabel,semester:evidence[0].a.scope.semesterLabel},thresholdMet,active:false,global:false,
      disabled:old?.disabled??false,deleted:old?.deleted??false,confirmed:Boolean(sameValue&&old?.confirmed)};
    p.active=thresholdMet&&!p.disabled&&!p.deleted&&(p.strength==='STRONG'||p.confirmed);
    const existing=learned.get(id);
    if(!existing||p.evidenceCount>existing.evidenceCount)learned.set(id,p);
    else if(p.evidenceCount===existing.evidenceCount&&canonical(p.value)!==canonical(existing.value))existing.active=false;
   }
  }
 }
 // Tombstones and disabled flags survive recomputation, including when evidence disappears.
 for(const p of previous.filter(p=>p.scope.teacherId===teacherId)){
  if(p.global){const source=learned.get(p.sourcePreferenceId??'');const eligible=Boolean(source?.thresholdMet&&canonical(source.value)===canonical(p.value));learned.set(p.id,{...p,evidenceCount:source?.evidenceCount??0,lessonsCount:source?.lessonsCount??0,daysCount:source?.daysCount??0,confidence:source?.confidence??0,firstObserved:source?.firstObserved??p.firstObserved,lastObserved:source?.lastObserved??p.lastObserved,thresholdMet:eligible,active:eligible&&!p.disabled&&!p.deleted&&p.confirmed});continue;}
  if(!learned.has(p.id))learned.set(p.id,{...p,active:false,thresholdMet:false,evidenceCount:0,lessonsCount:0,daysCount:0});
 }
 return [...learned.values()].sort((a,b)=>a.id.localeCompare(b.id));
}
export type PreferenceAction='disable'|'enable'|'delete'|'confirm'|'global';
export function controlPreference(memory:Preference[],teacherId:string,id:string,action:PreferenceAction):Preference[]{
 const row=memory.find(p=>p.id===id&&p.scope.teacherId===teacherId&&!p.deleted);
 if(!row)throw Error('preference_not_found');
 if(!['disable','enable','delete','confirm','global'].includes(action))throw Error('invalid_preference_action');
 if((action==='confirm'||action==='global')&&!row.thresholdMet)throw Error('preference_threshold_not_met');
 if(action==='global'){
  if(row.global)throw Error('invalid_preference_action');
  const scope={...row.scope,gradeId:null,subjectId:null,semesterId:null},id=preferenceId(scope,row.key);
  if(memory.some(p=>p.id===id&&p.deleted))throw Error('preference_deleted');
  const broader={...row,id,scope,global:true,sourcePreferenceId:row.id,confirmed:true,disabled:false,active:true};
  return [...memory.filter(p=>p.id!==id),broader];
 }
 return memory.map(p=>p!==row?p:{...p,disabled:action==='disable'?true:action==='enable'?false:p.disabled,
  deleted:action==='delete',confirmed:action==='confirm'?true:p.confirmed,
  active:action==='delete'||action==='disable'?false:!((action==='enable')?false:p.disabled)&&p.thresholdMet&&(p.strength==='STRONG'||action==='confirm'||p.confirmed)});
}
export function scopedPreferences(memory:Preference[],scope:PreferenceScope):Preference[]{
 const owner=memory.filter(p=>p.scope.teacherId===scope.teacherId&&p.scope.documentType===scope.documentType);
 const selected:Preference[]=[];
 for(const key of new Set(owner.map(p=>p.key))){
  const exact=owner.find(p=>p.key===key&&scopeKey(p.scope)===scopeKey(scope));
  const p=exact??owner.find(p=>p.key===key&&p.global&&p.scope.gradeId===null&&p.scope.subjectId===null&&p.scope.semesterId===null);
  if(p?.active&&!p.disabled&&!p.deleted&&p.thresholdMet&&(p.strength==='STRONG'||p.confirmed))selected.push(p);
 }
 return selected;
}
export const preferenceLabels:Record<PreferenceKey,string>={question_count:'عدد الأسئلة',question_types:'توزيع أنواع الأسئلة',difficulty:'مستوى الصعوبة',marks_distribution:'توزيع العلامات',section_order:'ترتيب الأقسام',duration:'المدة',approach:'طريقة التعليم',pattern_mcq:'نمط أسئلة الاختيار',pattern_true_false:'نمط الصح والخطأ',pattern_short:'نمط الأسئلة القصيرة',pattern_problem:'نمط المسائل'};
/** Only existing Config fields are changed; all explicit fields remain byte-for-byte authoritative. */
export function applyTeacherPreferences(config:Config,memory:Preference[],scope:PreferenceScope,explicit:ReadonlySet<keyof Config>=new Set()):Config{
 const result=structuredClone(config),rowsOriginal=structuredClone(config.rows),active=scopedPreferences(memory,scope);
 const get=(key:PreferenceKey)=>active.find(p=>p.key===key)?.value;
 if(!explicit.has('difficulty')&&difficulties.includes(String(get('difficulty'))))result.difficulty=String(get('difficulty'));
 if(!explicit.has('duration')&&integer(get('duration'),scope.documentType==='lesson_plan'?20:5,scope.documentType==='lesson_plan'?120:180))result.duration=Number(get('duration'));
 if(!explicit.has('approach')&&approaches.includes(String(get('approach'))))result.approach=String(get('approach'));
 if(!explicit.has('rows')&&scope.documentType!=='lesson_plan'&&active.some(p=>['question_count','question_types','marks_distribution'].includes(p.key)||p.key.startsWith('pattern_'))){
  const distribution=get('marks_distribution');
  if(Array.isArray(distribution)&&distribution.length===4&&distribution.every(r=>types.includes(r.type)&&integer(r.count,1,20)&&integer(r.marks,1,20)&&typeof r.enabled==='boolean')&&new Set(distribution.map(r=>r.type)).size===4)result.rows=structuredClone(distribution as MixRow[]);
  const counts=get('question_types') as Record<string,number>|undefined;
  if(counts&&types.every(t=>integer(counts[t],0,20)))result.rows=result.rows.map(r=>({...r,enabled:counts[r.type]>0,count:Math.max(1,counts[r.type])}));
  if(!counts)for(const type of types){const n=get(`pattern_${type}`);if(integer(n,0,20))result.rows=result.rows.map(r=>r.type===type?{...r,enabled:Number(n)>0,count:Math.max(1,Number(n))}:r);}
  const count=get('question_count');
  if(integer(count,1,80)){
   const enabled=result.rows.filter(r=>r.enabled);
   let remainder=Number(count),total=enabled.reduce((n,r)=>n+r.count,0);
   result.rows=result.rows.map(r=>{if(!r.enabled)return r;const n=Math.min(20,Math.max(0,Math.floor(Number(count)*r.count/Math.max(1,total))));remainder-=n;return{...r,enabled:n>0,count:Math.max(1,n)};});
   for(let i=0;remainder>0&&i<80;i++){const row=result.rows.find(r=>enabled.some(old=>old.type===r.type)&&(!r.enabled||r.count<20));if(!row)break;if(!row.enabled){row.enabled=true;row.count=1;}else row.count++;remainder--;}
   if(remainder>0)result.rows=rowsOriginal;
  }
  const sum=result.rows.reduce((n,r)=>n+(r.enabled?r.count*r.marks:0),0);
  if(sum<1||sum>200||(explicit.has('target')&&sum!==config.target))result.rows=rowsOriginal;
  else if(!explicit.has('target'))result.target=sum;
 }
 const order=get('section_order');
 if(!explicit.has('instructions')&&Array.isArray(order)&&order.every(r=>roles.includes(r))&&new Set(order).size===order.length){
  const names:Record<string,string>={objectives:'الأهداف',materials:'المواد والأدوات',introduction:'التهيئة',main_activity:'النشاط الرئيسي',teacher_role:'دور المعلم',student_role:'دور الطلبة',practice:'التطبيق',assessment:'التقويم',homework:'الواجب'};
  const note='ترتيب الأقسام المفضل عند توافقه مع قالب المستند: '+order.map(role=>names[role]).join('، ')+'.';
  if(!result.instructions.includes(note)&&result.instructions.length+note.length+1<=2000)result.instructions=[result.instructions,note].filter(Boolean).join('\n');
 }
 return result;
}
