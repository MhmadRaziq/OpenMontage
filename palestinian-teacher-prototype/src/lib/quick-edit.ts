import {adaptArtifactToAssessmentDocument} from '../document-engine/adapter.ts';
import {validateAssessmentDocument} from '../document-engine/marks.ts';
import type {Artifact,Config,Question,QuestionType} from '../types.ts';
import {canonical} from './document-history.ts';
import {evaluateGenerationQuality,qualityFingerprint,type QualityContext} from './generation-quality.ts';
export type QuickOperation='easier'|'harder'|'shorten'|'add'|'remove'|'replace'|'change_type'|'marks'|'print_mode';
export type QuickCommand={baseFingerprint:string;operation:QuickOperation;targetId?:string;itemId?:string;sourceQuestionId?:string;
 prompt?:string;answer?:string;rubric?:string;options?:string[];type?:QuestionType;marks?:number;minutes?:number;
 answersReviewed?:boolean;answerMode?:'none'|'separate'};
export type PrintApproval={baseFingerprint:string;answersReviewed:boolean;groundingReviewed:boolean;warningsReviewed:boolean;
 layout:{fingerprint:string;overflowCount:number;measured:boolean}};
export class QuickEditError extends Error{}
function fail(message:string):never{throw new QuickEditError(message);}
const text=(s:unknown,limit=16000):s is string=>typeof s==='string'&&s.trim().length>0&&s.length<=limit;
const mark=(n:unknown):n is number=>typeof n==='number'&&Number.isSafeInteger(n)&&n>=1&&n<=200;
export function editedConfig(a:Artifact):Config{
 const base=a.creationConfig;
 return{rows:(['mcq','true_false','short','problem'] as const).map(type=>{const qs=a.questions.filter(q=>q.type===type);return{type,enabled:qs.length>0,count:Math.max(1,qs.length),marks:qs[0]?.marks??1};}),
 target:a.target,duration:a.duration,difficulty:a.difficulty,approach:a.approach,instructions:base?.instructions??a.instructions,lessonIds:[...a.scope.lessonIds]};
}
export function quickContext(a:Artifact,base:Partial<QualityContext>={}):QualityContext{
 return{...base,config:editedConfig(a),lessonIds:[...a.scope.lessonIds],documentType:a.generationMeta?.assessmentEngine?.documentType??a.type,
  structured:true,upstreamAssessmentValidated:false,explicitFields:new Set<keyof Config>(['rows','target','difficulty','duration','approach','instructions','lessonIds'])};
}
/** Rechecks without changing teacher text. Mock mode cannot hide structural print failures. */
export function recheckEditedDocument(a:Artifact,base:Partial<QualityContext>={}){
 const check=evaluateGenerationQuality({...a,generationMeta:{...a.generationMeta!,mode:'real'}},quickContext(a,base));
 const result=structuredClone(a);result.generationMeta={...a.generationMeta!,quality:{...check.report,contentFingerprint:qualityFingerprint(a)}};
 delete result.printReadiness;return result;
}
function assertCommand(c:QuickCommand){
 if(!c||!['easier','harder','shorten','add','remove','replace','change_type','marks','print_mode'].includes(c.operation))fail('invalid_quick_action');
 for(const key of ['targetId','itemId','sourceQuestionId'] as const)if(c[key]!==undefined&&!text(c[key],100))fail('invalid_quick_target');
 for(const key of ['prompt','answer','rubric'] as const)if(c[key]!==undefined&&!text(c[key]))fail('invalid_quick_text');
 if(c.marks!==undefined&&!mark(c.marks))fail('invalid_quick_marks');
 if(c.type!==undefined&&!['mcq','true_false','short','problem'].includes(c.type))fail('invalid_quick_type');
 if(c.options!==undefined&&(!Array.isArray(c.options)||c.options.length>4||c.options.some(o=>!text(o,2000))))fail('invalid_quick_options');
}
export function applyQuickEdit(input:Artifact,c:QuickCommand,base:Partial<QualityContext>={}){
 assertCommand(c);if(c.baseFingerprint!==qualityFingerprint(input))fail('quick_edit_conflict');
 const a=structuredClone(input);delete a.printReadiness;
 if(c.operation==='print_mode'){
  if(c.answerMode!=='none'&&c.answerMode!=='separate')fail('invalid_print_mode');
  if(a.printSettings?.answerMode===c.answerMode)fail('quick_edit_unchanged');
  a.printSettings={...a.printSettings,answerMode:c.answerMode,showAnswers:c.answerMode==='separate'};
 }else if(a.type==='lesson_plan'){
  const section=a.sections.find(s=>s.id===c.targetId);if(!section)fail('quick_target_missing');
  if(!['easier','harder','shorten','replace','marks'].includes(c.operation))fail('quick_action_not_for_plan');
  if(c.operation==='marks'){
   if(!mark(c.minutes)||section.minutes===undefined)fail('invalid_plan_minutes');section.minutes=c.minutes;
   a.duration=a.sections.reduce((n,s)=>n+(s.minutes??0),0);
  }else{
   if(!text(c.prompt)||c.prompt===section.text)fail('quick_text_change_required');
   if(c.operation==='shorten'&&c.prompt.length>=section.text.length)fail('shorter_text_required');section.text=c.prompt;
  }
 }else{
  const selected=a.questions.find(q=>q.id===c.targetId);
  if(c.operation==='add'){
   if(a.questions.length>=80)fail('question_limit');
   const source=a.questions.find(q=>q.id===(c.sourceQuestionId??c.targetId));if(!source)fail('quick_source_required');
   const q:Question={...structuredClone(source),id:crypto.randomUUID(),prompt:'',answer:'',rubric:'',type:c.type??'short',marks:c.marks??1,items:undefined,expression:undefined,options:[]};
   setQuestionContent(q,c);a.questions.splice(a.questions.indexOf(source)+1,0,q);
   for(const section of a.sections)if(section.questionIds?.includes(source.id)){const index=section.questionIds.indexOf(source.id);section.questionIds.splice(index+1,0,q.id);}
  }else{
   if(!selected)fail('quick_target_missing');
   if(c.itemId){
    const item=selected.items?.find(i=>i.id===c.itemId);if(!item)fail('quick_target_missing');
    if(!['easier','harder','shorten','replace','marks'].includes(c.operation))fail('nested_action_not_supported');
    if(c.operation==='marks'){if(!mark(c.marks))fail('invalid_quick_marks');item.marks=c.marks;selected.marks=selected.items!.reduce((n,i)=>n+i.marks,0);}
    else{if(!text(c.prompt)||!text(c.answer)||!text(c.rubric)||c.answersReviewed!==true)fail('review_answer_required');
     if(c.prompt===item.prompt)fail('quick_text_change_required');if(c.operation==='shorten'&&c.prompt.length>=item.prompt.length)fail('shorter_text_required');
     item.prompt=c.prompt;item.answer=c.answer;item.rubric=c.rubric;}
   }else if(c.operation==='remove'){
    if(a.questions.length<=1)fail('cannot_remove_last_question');a.questions=a.questions.filter(q=>q.id!==selected.id);
    a.sections=a.sections.map(s=>({...s,questionIds:s.questionIds?.filter(id=>id!==selected.id)}));
   }else if(c.operation==='marks'){
    if(selected.items?.length)fail('select_nested_item_for_marks');if(!mark(c.marks))fail('invalid_quick_marks');selected.marks=c.marks;
   }else{
    if(selected.items?.length)fail('select_nested_item');
    if(c.operation!=='change_type'&&c.prompt===selected.prompt)fail('quick_text_change_required');
    if(c.operation==='shorten'&&(!c.prompt||c.prompt.length>=selected.prompt.length))fail('shorter_text_required');
    setQuestionContent(selected,c);
   }
  }
  a.target=a.questions.reduce((n,q)=>n+q.marks,0);
 }
 if(c.operation==='easier'||c.operation==='harder'){
  const level=c.operation==='easier'?'سهل':'متقدم';
  if(a.type==='lesson_plan'){const node=a.sections.find(s=>s.id===c.targetId);if(node)node.difficulty=level;}
  else{const node=a.questions.find(q=>q.id===c.targetId);const part=c.itemId?node?.items?.find(i=>i.id===c.itemId):undefined;if(part)part.difficulty=level;else if(node)node.difficulty=level;}
 }
 if(a.duration<1||a.duration>180||a.target>200)fail('quick_document_limit');
 a.creationConfig=editedConfig(a);a.updatedAt=new Date().toISOString();
 if(qualityFingerprint(input)===qualityFingerprint(a))fail('quick_edit_unchanged');
 a.lastQuickEdit={operation:c.operation,targetId:c.targetId,itemId:c.itemId,at:a.updatedAt,explicitTeacherAction:true};
 return recheckEditedDocument(a,base);
}
function setQuestionContent(q:Question,c:QuickCommand){
 if(!text(c.prompt)||!text(c.answer)||!text(c.rubric)||c.answersReviewed!==true)fail('review_answer_required');
 const oldType=q.type;
 if(c.type)q.type=c.type;
 q.prompt=c.prompt!;q.answer=c.answer!;q.rubric=c.rubric!;q.options=q.type==='mcq'?[...(c.options??q.options)]:[];
 if(q.type==='mcq'&&(![3,4].includes(q.options.length)||new Set(q.options).size!==q.options.length||!q.options.includes(q.answer)))fail('invalid_mcq_answer');
 if(q.type==='true_false'&&!['صحيح','خطأ'].includes(q.answer))fail('invalid_true_false_answer');
 if(c.operation==='change_type'||c.operation==='add'||q.type!==oldType)q.questionType={mcq:'mcq',true_false:'true_false',short:'short_answer',problem:'calculation'}[q.type];
 q.reviewAnswer=false;if(['easier','harder','replace','shorten'].includes(c.operation))delete q.cognitiveLevel;
}
export function printReadiness(a:Artifact,approval:PrintApproval,base:Partial<QualityContext>={}){
 if(approval?.baseFingerprint!==qualityFingerprint(a))fail('quick_edit_conflict');
 const checked=recheckEditedDocument(a,base),report=checked.generationMeta!.quality!;
 const template=a.generationMeta?.assessmentEngine?.documentType;
 let templateInvalid=false;
 if(template==='worksheet'||template==='monthly_exam'){try{const total=validateAssessmentDocument(adaptArtifactToAssessmentDocument(a,{template}));if(total!==a.target)templateInvalid=true;}catch{templateInvalid=true;}}
 const blockers=report.issuesFound.filter(i=>i.severity==='BLOCK').map(i=>i.code);
 if(templateInvalid)blockers.push('print_template_invalid');
 if(a.generationMeta?.mode==='real'&&!a.scope.lessonIds.every(id=>base.packs?.some(p=>p.lessonId===id)))blockers.push('grounding_pack_unavailable');
 if(approval.answersReviewed!==true||approval.groundingReviewed!==true)blockers.push('teacher_review_required');
 if((report.remainingWarnings.length||report.informationalFindings?.length)&&approval.warningsReviewed!==true)blockers.push('quality_warnings_unreviewed');
 if(approval.layout?.measured!==true||approval.layout.fingerprint!==qualityFingerprint(a)||approval.layout.overflowCount!==0)blockers.push('print_layout_unverified');
 if(blockers.length)fail([...new Set(blockers)].join(','));
 if(isPrintReady(a)){checked.printReadiness=structuredClone(a.printReadiness);return checked;}
 checked.printReadiness={status:'READY',fingerprint:qualityFingerprint(checked),checkedAt:new Date().toISOString(),answersReviewed:true,groundingReviewed:true,
  warningsAcknowledged:report.issuesFound.filter(i=>i.severity!=='BLOCK').map(i=>i.code+':'+i.path),layout:{...approval.layout},sourceMode:a.generationMeta?.mode??'mock'};
 return checked;
}
export function isPrintReady(a:Artifact){return a.printReadiness?.status==='READY'&&a.printReadiness.fingerprint===qualityFingerprint(a);}
/** A4-sized DOM probe; caller must wait for fonts/images first. No print dialog/network. */
export function measurePrintLayout(root:HTMLElement,a:Artifact){
 const clone=root.cloneNode(true) as HTMLElement;clone.classList.add('quick-a4-measure');clone.style.cssText='position:absolute;left:-10000px;top:0;width:794px;max-width:none;padding:12mm;box-sizing:border-box;height:auto;overflow:visible;';
 document.body.appendChild(clone);
 try{
  const nodes=[clone,...clone.querySelectorAll<HTMLElement>('*')];
  const overflowCount=nodes.filter(node=>{const box=node.getBoundingClientRect();return box.width>0&&node.clientWidth>0&&node.scrollWidth>node.clientWidth+3;}).length;
  const missingImages=[...clone.querySelectorAll('img')].filter(i=>!i.complete||i.naturalWidth===0).length;
  return{fingerprint:qualityFingerprint(a),overflowCount:overflowCount+missingImages,measured:true};
 }finally{clone.remove();}
}
export const quickEditLabel:Record<QuickOperation,string>={easier:'أسهل',harder:'أصعب',shorten:'اختصر',add:'أضف سؤال',remove:'احذف سؤال',replace:'بدل هذا السؤال',change_type:'غير نوع السؤال',marks:'عدل العلامات',print_mode:'نسخة الطباعة'};
export function quickComparable(a:Artifact){return canonical({questions:a.questions,sections:a.sections,scope:a.scope});}
