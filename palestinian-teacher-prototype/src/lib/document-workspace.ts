import type {Artifact,Question} from '../types.ts';
import {recheckEditedDocument} from './quick-edit.ts';
export type InlineEdit={questionId?:string;partId?:string;itemId?:string;sectionId?:string;field:string;value:string};
export function fixedPracticalMarks(a:Artifact){return a.scope.subjectId==='subject-practical-training'&&a.generationMeta?.schoolAssessment?.documentType==='monthly_exam';}
/** Teacher text only. Provenance and assessment maxima are never editable payload fields. */
export function applyInlineEdit(input:Artifact,e:InlineEdit):Artifact{
 const a=structuredClone(input);const value=e.value.replace(/\r\n/g,'\n');if(value.length>16000)throw Error('text_limit');
 if(e.sectionId){const s=a.sections.find(s=>s.id===e.sectionId);if(!s||!['title','text'].includes(e.field))throw Error('invalid_edit_target');s[e.field as 'title'|'text']=value;}
 else{
  const q=a.questions.find(q=>q.id===e.questionId);if(!q)throw Error('invalid_edit_target');
  const node=e.partId?q.parts?.find(p=>p.id===e.partId):e.itemId?q.items?.find(p=>p.id===e.itemId):q;if(!node)throw Error('invalid_edit_target');
  if(e.field==='marks'){
   const n=Number(value);if(fixedPracticalMarks(a)||!Number.isSafeInteger(n)||n<1||n>200||(!e.partId&&!e.itemId&&(q.parts?.length||q.items?.length)))throw Error('assessment_marks_locked');
   node.marks=n;if(e.partId)q.marks=q.parts!.reduce((n,p)=>n+p.marks,0);if(e.itemId)q.marks=q.items!.reduce((n,p)=>n+p.marks,0);
  }else if(e.field.startsWith('option:')&&node===q){const i=Number(e.field.slice(7));if(!Number.isInteger(i)||i<0||i>=q.options.length)throw Error('invalid_edit_target');q.options[i]=value;q.reviewAnswer=true;}
  else{
   const allowed=node===q?['prompt','problemStatement','answer','rubric']:['prompt','answer','rubric'];if(!allowed.includes(e.field))throw Error('invalid_edit_target');
   Object.assign(node,{[e.field]:value});q.reviewAnswer=true;
  }
 }
 a.updatedAt=new Date().toISOString();return recheckEditedDocument(a);
}
export function editQuestionList(input:Artifact,id:string,action:'up'|'down'|'delete'|'duplicate'|'add'):Artifact{
 const a=structuredClone(input),i=a.questions.findIndex(q=>q.id===id),q=a.questions[i];if(!q)throw Error('invalid_edit_target');
 if(action==='delete') {if(a.questions.length<=1)throw Error('cannot_remove_last_question');a.questions.splice(i,1);}
 else if(action==='up'||action==='down'){a.manualQuestionOrder=true;const next=i+(action==='up'?-1:1);if(next<0||next>=a.questions.length)return input;[a.questions[i],a.questions[next]]=[a.questions[next],a.questions[i]];}
 else{
  if(a.questions.length>=80)throw Error('question_limit');
  const copy:Question={...structuredClone(q),id:crypto.randomUUID(),derivedFromQuestionId:q.id,reviewAnswer:true};
  if(action==='add'){copy.prompt='';copy.problemStatement=undefined;copy.parts=undefined;copy.items=undefined;copy.type='short';copy.questionType='short_answer';copy.options=[];copy.answer='';copy.rubric='';copy.marks=1;copy.sourceExercise=undefined;}
  if(copy.parts)copy.parts=copy.parts.map(p=>({...p,id:crypto.randomUUID()}));
  if(copy.items)copy.items=copy.items.map(p=>({...p,id:crypto.randomUUID()}));
  a.questions.splice(i+1,0,copy);
  const group=a.sections.find(s=>s.questionIds?.includes(q.id));if(group)group.questionIds!.splice(group.questionIds!.indexOf(q.id)+1,0,copy.id);
 }
 const order=new Map(a.questions.map((q,i)=>[q.id,i]));
 a.sections=a.sections.map(s=>({...s,questionIds:s.questionIds?.filter(id=>order.has(id)).sort((x,y)=>order.get(x)!-order.get(y)!)}));
 a.sections.sort((x,y)=>Math.min(...(x.questionIds??[]).map(id=>order.get(id)!))-Math.min(...(y.questionIds??[]).map(id=>order.get(id)!)));
 // Keep the assessment maximum; edits must satisfy it again before finalizing.
 a.updatedAt=new Date().toISOString();return recheckEditedDocument(a);
}
