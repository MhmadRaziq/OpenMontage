import {useLayoutEffect,useRef,useState} from 'react';
import type {InlineEdit} from '../lib/document-workspace';
import {PrintDocument} from '../components';import type {Artifact} from '../types';
type Props={artifact:Artifact;view:number;onEdit?:(edit:InlineEdit)=>void;onSelect?:(id:string)=>void};
/** Same document markup; CSS column fragmentation shows A4-sized pages without scaling text. */
export function A4DocumentPreview({artifact,view,onEdit,onSelect}:Props){
 if(view===3&&artifact.type!=='lesson_plan')return <div className="a4-answer-bundle"><A4DocumentPreview artifact={artifact} view={0} onEdit={onEdit} onSelect={onSelect}/><p className="screen-only a4-preview-note">نموذج الإجابة — يبدأ في صفحة مستقلة</p><A4DocumentPreview artifact={artifact} view={1} onEdit={onEdit} onSelect={onSelect}/></div>;
 return <A4SingleDocument artifact={artifact} view={view} onEdit={onEdit} onSelect={onSelect}/>;
}
function A4SingleDocument({artifact,view,onEdit,onSelect}:Props){
 const host=useRef<HTMLDivElement>(null),[pages,setPages]=useState(1);
 useLayoutEffect(()=>{
  let active=true;const measure=()=>{if(!active||!host.current)return;const doc=host.current.querySelector<HTMLElement>('.assessment-document')??host.current.querySelector<HTMLElement>('.print-document');if(!doc)return;const stride=210*96/25.4;setPages(Math.max(1,Math.ceil((doc.scrollWidth+28*96/25.4-1)/stride)));};
  if(host.current)for(const el of host.current.querySelectorAll<HTMLElement>('[data-edit-field]')){
   if(onEdit){el.contentEditable='plaintext-only';el.setAttribute('role','textbox');el.setAttribute('aria-label',el.dataset.editField==='problemStatement'?'المسألة':el.dataset.editField==='prompt'?'نص السؤال أو الفقرة':el.dataset.editField==='answer'?'الإجابة':el.dataset.editField==='rubric'?'معيار التصحيح':'نص القسم');}
   else{el.removeAttribute('contenteditable');el.removeAttribute('role');el.removeAttribute('aria-label');}
  }
  measure();void document.fonts.ready.then(measure);const resize=new ResizeObserver(measure);if(host.current)resize.observe(host.current);return()=>{active=false;resize.disconnect();};
 },[artifact,view,onEdit]);
 return <div className="a4-preview-viewport" role="region" aria-label="معاينة صفحات A4" tabIndex={0}><div className="a4-preview-pages" style={{width:`${pages*210}mm`}}>
 {Array.from({length:pages},(_,i)=><div key={i} className="a4-page-boundary" style={{insetInlineStart:`${i*210}mm`}} aria-hidden="true"><span>صفحة {i+1}</span></div>)}
 <div className={`a4-preview-source${onEdit?' a4-editable':''}`} ref={host}
 onClick={e=>{const q=(e.target as HTMLElement).closest<HTMLElement>('[data-question-id]');if(q)onSelect?.(q.dataset.questionId!);}}
 onFocus={e=>{const el=e.target as HTMLElement;if(el.dataset.editField)el.dataset.initialText=el.innerText;}}
 onBlur={e=>{const el=e.target as HTMLElement;if(!onEdit||!el.dataset.editField||el.innerText===el.dataset.initialText)return;
  onEdit({field:el.dataset.editField,value:el.innerText,questionId:el.closest<HTMLElement>('[data-question-id]')?.dataset.questionId,partId:el.closest<HTMLElement>('[data-part-id]')?.dataset.partId,itemId:el.closest<HTMLElement>('[data-item-id]')?.dataset.itemId,sectionId:el.closest<HTMLElement>('[data-plan-section-id]')?.dataset.planSectionId});
 }}><PrintDocument artifact={artifact} view={view} draft/></div></div></div>;
}
