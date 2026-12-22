import {useLayoutEffect,useRef,useState} from 'react';
import type {InlineEdit} from '../lib/document-workspace';
import {PrintDocument} from '../components';import type {Artifact} from '../types';
type Props={artifact:Artifact;view:number;continuous?:boolean;onEdit?:(edit:InlineEdit)=>void;onSelect?:(id:string)=>void};
type InlineProps = Omit<Props, 'continuous'> & { selected?: string };

export function InlineWorksheetDocument(props: InlineProps) {
 const teacherTitle=props.view===1?'نموذج الإجابة':props.view===2?'سلم التصحيح':null;
 return <div className="worksheet-document-sheet" data-worksheet-teacher={teacherTitle?true:undefined} role="region" aria-label="عرض ورقة العمل">
  {teacherTitle&&<h2>{teacherTitle}</h2>}
  <EditableDocument {...props}/>
 </div>;
}
/** Reuses the printable document in the continuous reader and paginated preview. */
export function A4DocumentPreview({artifact,view,continuous,onEdit,onSelect}:Props){
 if(view===3&&artifact.type!=='lesson_plan')return <div className="a4-answer-bundle"><A4DocumentPreview artifact={artifact} view={0} onEdit={onEdit} onSelect={onSelect}/><p className="screen-only a4-preview-note">نموذج الإجابة — يبدأ في صفحة مستقلة</p><A4DocumentPreview artifact={artifact} view={1} onEdit={onEdit} onSelect={onSelect}/></div>;
 return <A4SingleDocument artifact={artifact} view={view} continuous={continuous} onEdit={onEdit} onSelect={onSelect}/>;
}
function A4SingleDocument({artifact,view,continuous,onEdit,onSelect}:Props){
 const host=useRef<HTMLDivElement>(null),[pages,setPages]=useState(1);
 useLayoutEffect(()=>{
  if(continuous)return;
  let active=true;const measure=()=>{if(!active||!host.current)return;const doc=host.current.querySelector<HTMLElement>('.assessment-document')??host.current.querySelector<HTMLElement>('.print-document');if(!doc)return;const stride=210*96/25.4;setPages(Math.max(1,Math.ceil((doc.scrollWidth+28*96/25.4-1)/stride)));};
  measure();void document.fonts.ready.then(measure);const resize=new ResizeObserver(measure);const source=host.current?.querySelector('.a4-preview-source');if(source)resize.observe(source);return()=>{active=false;resize.disconnect();};
 },[artifact,view,continuous]);
 return <div className="a4-preview-viewport" data-continuous={continuous||undefined} role="region" aria-label={continuous?"عرض خطة الدرس":"معاينة صفحات A4"} tabIndex={continuous?undefined:0}><div className="a4-preview-pages" ref={host} style={continuous?undefined:{width:`${pages*210}mm`}}>
 {!continuous&&Array.from({length:pages},(_,i)=><div key={i} className="a4-page-boundary" style={{insetInlineStart:`${i*210}mm`}} aria-hidden="true"><span>صفحة {i+1}</span></div>)}
 <EditableDocument artifact={artifact} view={view} onEdit={onEdit} onSelect={onSelect} paginated/>
 </div></div>;
}

function EditableDocument({artifact,view,onEdit,onSelect,selected,paginated}: InlineProps & {paginated?: boolean}){
 const host=useRef<HTMLDivElement>(null);
 useLayoutEffect(()=>{
  for(const el of host.current?.querySelectorAll<HTMLElement>('[data-edit-field]')??[]){
   if(onEdit){el.contentEditable='plaintext-only';el.setAttribute('role','textbox');el.setAttribute('aria-label',el.dataset.editField==='problemStatement'?'المسألة':el.dataset.editField==='prompt'?'نص السؤال أو الفقرة':el.dataset.editField==='answer'?'الإجابة':el.dataset.editField==='rubric'?'معيار التصحيح':el.dataset.editField==='title'?'عنوان القسم':'نص القسم');}
   else{el.removeAttribute('contenteditable');el.removeAttribute('role');el.removeAttribute('aria-label');}
  }
  if(!paginated)for(const el of host.current?.querySelectorAll<HTMLElement>('[data-question-id]')??[]){
   el.toggleAttribute('data-worksheet-selected', !!onEdit&&el.dataset.questionId===selected);
  }
 },[artifact,view,onEdit,selected,paginated]);
 function select(el: HTMLElement){
  const id=el.closest<HTMLElement>('[data-question-id]')?.dataset.questionId;
  if(id)onSelect?.(id);
 }
 return <div className={`${paginated?'a4-preview-source':'worksheet-inline-source'}${onEdit?' a4-editable':''}`} ref={host}
 onClick={e=>select(e.target as HTMLElement)}
 onFocus={e=>{const el=e.target as HTMLElement;if(el.dataset.editField){el.dataset.initialText=el.innerText;if(!paginated)select(el);}}}
 onBlur={e=>{const el=e.target as HTMLElement;if(!onEdit||!el.dataset.editField||el.innerText===el.dataset.initialText)return;
  onEdit({field:el.dataset.editField,value:el.innerText,questionId:el.closest<HTMLElement>('[data-question-id]')?.dataset.questionId,partId:el.closest<HTMLElement>('[data-part-id]')?.dataset.partId,itemId:el.closest<HTMLElement>('[data-item-id]')?.dataset.itemId,sectionId:el.closest<HTMLElement>('[data-plan-section-id]')?.dataset.planSectionId});
 }}><PrintDocument artifact={artifact} view={view} draft/></div>;
}
