import {useRef,useState} from 'react';
import {PresentationResultPreview} from './PresentationResultPreview';
import {SourceWritingPreview} from './WritingPreview';
import {ToolFlow} from './ToolFlow';
import {curriculumToolGroups} from './tool-curriculum';
import {useTeacherCurriculum} from '../../data/use-teacher-curriculum';
import type {CurriculumCoordinates} from '../../data/teacher-curriculum';
import {defaultConfig} from '../../lib/generation';
import type {FutureTool} from '../Shell';
export function SourceToolPreview({tool,back}:{tool:FutureTool;back:()=>void}){return tool==='writing'?<SourceWritingPreview back={back}/>:<CurriculumToolPreview key={tool} tool={tool} back={back}/>;}
function CurriculumToolPreview({tool,back}:{tool:Exclude<FutureTool,'writing'>;back:()=>void}){
 const {repository,paths,error}=useTeacherCurriculum();
 const [scope,setScope]=useState<CurriculumCoordinates>({});
 const [config,setConfig]=useState(()=>defaultConfig('worksheet',''));
 const [step,setStep]=useState<1|2|3>(1);
 const [showPresentation,setShowPresentation]=useState(false);
 const previewTrigger=useRef<HTMLButtonElement>(null);
 if(error)return <p role="alert">تعذر تحميل فهرس المنهاج.</p>;
 if(!repository||!paths)return <p role="status">جار تحميل المنهاج…</p>;
 const groups=curriculumToolGroups(repository,paths,scope,config.lessonIds,'worksheet',next=>{setScope(next);setConfig(c=>({...c,lessonIds:next.lessonIds??[]}));});
 const previewAction=tool==='presentation'&&(
  <button ref={previewTrigger} type="button" className="presentation-preview-link min-h-11 rounded-control border border-teachpad-cardBorder bg-teachpad-input px-3 text-sm font-semibold" onClick={()=>setShowPresentation(true)}>
   معاينة عرض تجريبي
  </button>
 );
 return <>
  <ToolFlow tool={tool} step={step} groups={groups} config={config} setConfig={setConfig} back={back}
   previous={()=>setStep(s=>s===3?2:1)} next={()=>setStep(s=>tool==='presentation'&&s===2?3:2)}
   assistant={()=>location.assign('/app?view=assistant')} hidden={showPresentation} previewAction={previewAction}/>
  {showPresentation&&<PresentationResultPreview back={()=>{
   setShowPresentation(false);
   requestAnimationFrame(()=>previewTrigger.current?.focus());
  }}/>}
 </>;
}
