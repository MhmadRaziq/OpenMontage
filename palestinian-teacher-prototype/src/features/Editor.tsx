import {toolAccentStyle} from './tool-identities';
import {SourceWorkspace} from './extracted-app/Workspace';
import {useEffect,useRef,useState} from 'react';
import type {Artifact} from '../types';
import {Modal,PrintDocument,Toast} from '../components';
import {A4DocumentPreview,InlineWorksheetDocument} from './A4DocumentPreview';
import {DocumentViews} from './DocumentResultControls';
import {DocumentHeaderEditor} from './DocumentHeaderEditor';
import {GenerationQualityNotice} from './GenerationQualityNotice';
import {QuickEditPanel,qualityLabels,type QuickCommit} from './QuickEditPanel';
import {applyInlineEdit,editQuestionList,fixedPracticalMarks,type InlineEdit} from '../lib/document-workspace';
import {recheckEditedDocument,isPrintReady,measurePrintLayout} from '../lib/quick-edit';
import {marksPhrase} from '../document-engine/marks';
import {qualityFingerprint} from '../lib/generation-quality';
import {ArrowRight,BookOpen,Check,CheckCircle2,Copy,Eye,FileDown,Globe,History,Lock,MessageSquare,PencilLine,Printer,Save,Share2,SlidersHorizontal,X} from 'lucide-react';
import './document-header-preview.css';
import './document-presentation.css';
import './document-workspace.css';
import './worksheet-result.css';
import './lesson-plan-result.css';
export function Editor({artifact:a,update,back,saveVersion,showHistory,duplicateDocument,historyBusy=false,quickCommit,requestWorksheetPdf,requestLessonPlanPdf,requestExamPdf}:{
 artifact:Artifact;update:(a:Artifact)=>void;back:()=>void;saveVersion?:(final:boolean)=>void;showHistory?:()=>void;
 duplicateDocument?:()=>void;historyBusy?:boolean;quickCommit?:QuickCommit;requestWorksheetPdf?:typeof fetch;requestLessonPlanPdf?:typeof fetch;requestExamPdf?:typeof fetch;
}){
 const lessonPlan=a.type==='lesson_plan';
 const [selected,setSelected]=useState(a.questions[0]?.id??''),[view,setView]=useState(0),[clean,setClean]=useState(lessonPlan),[preview,setPreview]=useState(false),[headerControls,setHeaderControls]=useState(true);
 const [error,setError]=useState(''),[finalize,setFinalize]=useState(false),[answers,setAnswers]=useState(false),[sources,setSources]=useState(false),[warnings,setWarnings]=useState(false);
 const [workspaceView,setWorkspaceView]=useState('doc'),[copyMessage,setCopyMessage]=useState('');
 const [lessonPlanDialog,setLessonPlanDialog]=useState<'export'|'feedback'|null>(null);
 const [worksheetDialog,setWorksheetDialog]=useState<'export'|'feedback'|null>(null);
 const [examDialog,setExamDialog]=useState<'export'|'feedback'|null>(null);
 const [previewView,setPreviewView]=useState<number|null>(null);
 const [printHandoff,setPrintHandoff]=useState(false);
 const [printPreviewPrepared,setPrintPreviewPrepared]=useState(false);
 const [printNotice,setPrintNotice]=useState('');
 const [pdfStatus,setPdfStatus]=useState<'preparing'|'ready'|'error'|null>(null);
 const pdfRequest=useRef<AbortController|null>(null);
 useEffect(()=>()=>pdfRequest.current?.abort(),[]);
 useEffect(()=>{
  if(pdfStatus!=='ready')return;
  const timer=window.setTimeout(()=>setPdfStatus(null),5000);
  return ()=>window.clearTimeout(timer);
 },[pdfStatus]);
 const worksheet=a.type==='worksheet';
 const exam=a.type==='exam';
 /** Worksheets and exams share one captured result page; only the lesson plan differs. */
 const resultDocument=worksheet||exam;
 const answersReady=resultDocument&&a.questions.length>0&&a.questions.every(question=>question.answer?.trim());
 const isFinal=a.generationMeta?.artifactState==='FINAL'&&a.generationMeta.reviewStatus==='APPROVED'&&!!a.generationMeta.finalApproval;
 const contentReviewLabel=lessonPlan?'مراجعة أهداف الخطة وأنشطتها وتقويمها':'مراجعة الإجابات ومعايير التصحيح';
 function openApproval(){setAnswers(false);setSources(false);setWarnings(false);setError('');setFinalize(true);}
 const approvalChecks=[{done:answers,label:contentReviewLabel},{done:sources,label:'مراجعة المحتوى وصفحات المصدر'},{done:warnings,label:'مراجعة ملاحظات الجودة'}];
 const pendingApprovalChecks=approvalChecks.filter(check=>!check.done).map(check=>check.label);
 const qualityItems=[...(a.generationMeta?.quality?.issuesFound??[]),...(a.generationMeta?.assessmentEngine?.findings??[])];
 const probe=useRef<HTMLDivElement>(null),q=a.questions.find(q=>q.id===selected)??a.questions[0];
 function patch(values:Partial<Artifact>){if(!historyBusy)update(recheckEditedDocument({...a,...values,updatedAt:new Date().toISOString()}));}
 function inline(e:InlineEdit){if(historyBusy)return;try{update(applyInlineEdit(a,e));setError('');}catch{setError('تعذر التعديل. راجع النص وقواعد العلامات.');}}
 function list(action:Parameters<typeof editQuestionList>[2]){if(!q||historyBusy)return;try{const next=editQuestionList(a,q.id,action);if(action==='add'||action==='duplicate')setSelected(next.questions.find(n=>!a.questions.some(p=>p.id===n.id))!.id);update(next);setError('');}catch{setError('لا يمكن تنفيذ هذا الإجراء على السؤال المحدد.');}}
 function print(){
  if(!isPrintReady(a)){setError('اعتمد النسخة النهائية بعد مراجعة الجودة والمصدر قبل الطباعة.');return;}
  window.print();
  if(worksheet&&preview)setPrintHandoff(true);
 }
 async function downloadDocumentPdf(){
  const request=lessonPlan?requestLessonPlanPdf:worksheet?requestWorksheetPdf:requestExamPdf;
  const tool=lessonPlan?'lesson-plan':worksheet?'worksheet':'exam';
  if(!request){setPreview(true);return;}
  if(pdfRequest.current||!isFinal||!isPrintReady(a))return;
  const controller=new AbortController();
  pdfRequest.current=controller;
  setPdfStatus('preparing');
  try{
   const response=await request(`/api/grounding/artifacts/${encodeURIComponent(a.id)}/${tool}-pdf`,{
    method:'POST',headers:{'Content-Type':'application/json'},signal:controller.signal,
    body:JSON.stringify({view:lessonPlan?0:view,fingerprint:a.printReadiness?.fingerprint,version:a.generationMeta?.finalApproval?.version}),
   });
   if(!response.ok||response.headers.get('Content-Type')!=='application/pdf')throw new Error('PDF unavailable');
   const pdf=await response.blob();
   if(await pdf.slice(0,5).text()!=='%PDF-')throw new Error('Invalid PDF');
   if(controller.signal.aborted)return;
   const url=URL.createObjectURL(pdf);
   const link=document.createElement('a');
   const title=a.title.replace(/[\p{C}/\\:*?"<>|]/gu,'').trim().replace(/\s+/gu,'-').slice(0,110);
   link.href=url;
   link.download=`${title||(lessonPlan?'خطة-درس':worksheet?'ورقة-عمل':'اختبار')}.pdf`;
   document.body.append(link);
   link.click();
   link.remove();
   window.setTimeout(()=>URL.revokeObjectURL(url),1000);
   setPdfStatus('ready');
  }catch{
   if(!controller.signal.aborted)setPdfStatus('error');
  }finally{
   pdfRequest.current=null;
  }
 }
 function closePreview(){
  if(worksheet&&printHandoff)setPrintNotice('أُرسلت النسخة إلى أمر الطباعة. يحفظ المتصفح ملف PDF عند اختيار الحفظ.');
  setPreview(false);setPreviewView(null);setPrintHandoff(false);setPrintPreviewPrepared(false);
 }
 async function approve(){if(!quickCommit||!probe.current)return;setError('');await document.fonts.ready;
  await Promise.all([...probe.current.querySelectorAll('img')].map(img=>img.decode().catch(()=>{})));
  const ok=await quickCommit({approveDocument:true,printApproval:{baseFingerprint:qualityFingerprint(a),answersReviewed:answers,groundingReviewed:sources,warningsReviewed:warnings,layout:measurePrintLayout(probe.current,a)}});
  if(ok)setFinalize(false);else setError(lessonPlan?'لم تعتمد الخطة. راجع المحتوى والمصدر وملاحظات الجودة.':'لم يعتمد المستند. راجع الإجابات والمصدر والعلامات وملاحظات الجودة.');
 }
 async function copyDocument(){
  const options=(q:string[])=>q.length?`\n${q.map((option,index)=>`${index+1}. ${option}`).join('\n')}`:'';
  const entries=lessonPlan?a.sections.map(section=>`${section.title}\n${section.text}`):
   a.questions.map((question,index)=>`${index+1}. ${question.prompt}${options(question.options)}`);
  const text=[a.title,resultContext,'',a.instructions,'',...entries].join('\n');
  try{await navigator.clipboard.writeText(text);setCopyMessage(lessonPlan?'تم نسخ خطة الدرس':worksheet?'تم نسخ ورقة العمل':'تم نسخ الاختبار');}
  catch{setCopyMessage('تعذر النسخ من المتصفح');}
  window.setTimeout(()=>setCopyMessage(''),2600);
 }
 const resultActions=useRef<HTMLDivElement>(null);
 const resultHeading=useRef<HTMLHeadingElement>(null);
 const artifactId=a.id;
 useEffect(()=>{
  if(!resultDocument)return;
  // Wait for the app outlet to finish its generic page-focus handling.
  const frame=requestAnimationFrame(()=>{
   const heading=resultHeading.current;
   if(!heading)return;
   if(window.matchMedia('(min-width: 768px) and (max-width: 1023px)').matches&&resultActions.current){
    resultActions.current.scrollIntoView({block:'start',behavior:'instant'});
    resultActions.current.focus({preventScroll:true});
   }else{
    if(window.matchMedia('(max-width: 767px)').matches)
     heading.closest('header')?.scrollIntoView({block:'start',behavior:'instant'});
    heading.focus({preventScroll:true});
   }
  });
  return ()=>cancelAnimationFrame(frame);
 },[resultDocument,artifactId]);
 const resultContext=[a.scope.gradeLabel,a.scope.subjectLabel,a.scope.lessonLabels.join('، ')].filter(Boolean).join(' · ');
 const versions=<DocumentViews lessonPlan={lessonPlan} worksheet={worksheet} view={view} onChange={setView}/>;
 const resultCanvas=<section className="document-result-canvas" aria-label="محتوى المستند">
  {versions}
  <A4DocumentPreview artifact={a} view={view} continuous={lessonPlan} onEdit={!clean&&!historyBusy?inline:undefined} onSelect={setSelected}/>
 </section>;
 const bookId=a.curriculumSnapshot?.assignmentId??a.generationMeta?.visualGrounding?.assignmentId;
 /** One captured result page for worksheets and exams; only the wording differs. */
 const resultPdfRequest=exam?requestExamPdf:requestWorksheetPdf;
 const resultDialog=exam?setExamDialog:setWorksheetDialog;
 const resultHeader=<header className="worksheet-output-head">
  <div className="worksheet-output-heading">
   <nav className="worksheet-output-breadcrumb" aria-label={exam?'مسار الاختبار':'مسار ورقة العمل'}>
    <button type="button" className="worksheet-back" onClick={back}><ArrowRight aria-hidden="true"/> العودة إلى الإعدادات</button>
    <span aria-hidden="true">/</span>
    <span>{exam?'مخرجات الاختبار':'مخرجات ورقة العمل'}</span>
    <span className={`document-result-state${isFinal?' document-approved':''}`}>{isFinal?'معتمد':'مسودة'}</span>
   </nav>
   <h1 ref={resultHeading} className="context-title" tabIndex={-1}>{a.title}</h1>
   <p className="document-result-context">{resultContext}</p>
  </div>
  <div ref={resultActions} className="worksheet-output-actions" tabIndex={-1} role="group"
   aria-label={`إجراءات المستند: ${a.title}`} aria-describedby={answersReady?'worksheet-answer-ready':undefined}>
   <button type="button" onClick={()=>void copyDocument()}><Copy aria-hidden="true"/> نسخ</button>
   <button type="button" aria-label={resultPdfRequest?'تنزيل PDF':'طباعة / حفظ PDF'}
    title={resultPdfRequest&&!isFinal?(exam?'اعتمد الاختبار لتنزيل PDF':'اعتمد ورقة العمل لتنزيل PDF'):undefined}
    disabled={!!resultPdfRequest&&(historyBusy||!isFinal||!isPrintReady(a)||pdfStatus==='preparing')}
    aria-busy={pdfStatus==='preparing'} onClick={()=>void downloadDocumentPdf()}><FileDown aria-hidden="true"/> PDF</button>
   <button type="button" onClick={()=>resultDialog('export')}><Share2 aria-hidden="true"/> مشاركة</button>
   <button type="button" aria-label="حفظ كمسودة" disabled={isFinal||historyBusy||!saveVersion} onClick={()=>saveVersion?.(false)}><Save aria-hidden="true"/> حفظ</button>
  </div>
  <span className="worksheet-copy-status" role="status">{copyMessage}</span>
 </header>;
 const resultTools=<div className="worksheet-output-sub">
  <div className="worksheet-output-languages" dir="rtl">
   <span className="worksheet-language-label"><Globe aria-hidden="true"/> اللغة</span>
   <button type="button" aria-current="true" className="worksheet-language worksheet-language-active"><Check aria-hidden="true"/> العربية</button>
   <button type="button" disabled aria-disabled="true" className="worksheet-language worksheet-language-locked"><Lock aria-hidden="true"/> الإنجليزية</button>
   <button type="button" disabled aria-disabled="true" className="worksheet-language worksheet-language-locked"><Lock aria-hidden="true"/> الإنجليزية + العربية</button>
  </div>
  <div className="worksheet-output-tools" role="group" aria-label="أدوات المستند">
   <button type="button" aria-pressed={clean} title={clean?'إظهار أدوات التحرير':'معاينة بدون أدوات تعديل'} aria-label={clean?'إظهار أدوات التحرير':'معاينة بدون أدوات تعديل'} onClick={()=>setClean(value=>!value)}>{clean?<PencilLine aria-hidden="true"/>:<Eye aria-hidden="true"/>}</button>
   {showHistory&&<button type="button" title="سجل المستند" aria-label="سجل المستند" onClick={showHistory}><History aria-hidden="true"/></button>}
   {!isFinal&&<button type="button" className="worksheet-approval" disabled={historyBusy||!quickCommit} onClick={openApproval}><CheckCircle2 aria-hidden="true"/> اعتماد نهائي</button>}
   <button type="button" title={exam?'ملاحظات عن الاختبار':'ملاحظات عن ورقة العمل'} aria-label={exam?'ملاحظات عن الاختبار':'ملاحظات عن ورقة العمل'} onClick={()=>resultDialog('feedback')}><MessageSquare aria-hidden="true"/></button>
   {bookId&&<button type="button" title="كتاب المنهاج" aria-label="كتاب المنهاج" onClick={()=>setWorkspaceView('textbook')}><BookOpen aria-hidden="true"/></button>}
   <button type="button" title="طباعة" aria-label="طباعة" disabled={historyBusy||!isPrintReady(a)} onClick={print}><Printer aria-hidden="true"/></button>
  </div>
 </div>;
 const questionPanel=!clean&&q?(
  <section className="inline-question-tools" aria-label="أدوات السؤال">
   <label>السؤال المحدد<select aria-label="السؤال المحدد" value={q.id} onChange={e=>setSelected(e.target.value)}>{a.questions.map((q,i)=><option key={q.id} value={q.id}>السؤال {i+1}</option>)}</select></label>
   <div className="document-final-actions">{(['up','down','delete','duplicate','add'] as const).map((action,i)=><button key={action} disabled={historyBusy||(action==='delete'&&a.questions.length<2)||(action==='up'&&a.questions[0].id===q.id)||(action==='down'&&a.questions.at(-1)!.id===q.id)} onClick={()=>list(action)}>{['تحريك للأعلى','تحريك للأسفل','حذف السؤال','تكرار السؤال','إضافة سؤال يدوي'][i]}</button>)}</div>
   <details className="question-properties"><summary>الإجابة والعلامات والمصدر</summary><label>علامة السؤال<input aria-label="علامة السؤال المحدد" type="number" min={1} max={200} value={q.marks} disabled={historyBusy||fixedPracticalMarks(a)||!!q.parts?.length||!!q.items?.length} onChange={e=>inline({questionId:q.id,field:'marks',value:e.target.value})}/></label>
   {q.parts?.map(p=><label key={p.id}>علامة {p.label}<input aria-label={`علامة الفقرة ${p.label}`} type="number" min={1} max={200} value={p.marks} disabled={historyBusy||fixedPracticalMarks(a)} onChange={e=>inline({questionId:q.id,partId:p.id,field:'marks',value:e.target.value})}/></label>)}
   {q.items?.map(p=><label key={p.id}>علامة {p.label}<input aria-label={`علامة العنصر ${p.id}`} type="number" min={1} max={200} value={p.marks} disabled={historyBusy||fixedPracticalMarks(a)} onChange={e=>inline({questionId:q.id,itemId:p.id,field:'marks',value:e.target.value})}/></label>)}
   <label>الإجابة<textarea aria-label="إجابة السؤال المحدد" value={q.answer} onChange={e=>inline({questionId:q.id,field:'answer',value:e.target.value})}/></label>
   <label>معيار التصحيح<textarea aria-label="معيار السؤال المحدد" value={q.rubric} onChange={e=>inline({questionId:q.id,field:'rubric',value:e.target.value})}/></label>
   <label><input type="checkbox" checked={!q.reviewAnswer} disabled={historyBusy} onChange={e=>patch({questions:a.questions.map(p=>p.id===q.id?{...p,reviewAnswer:!e.target.checked}:p)})}/>راجعت إجابة السؤال وفقراته ومعايير التصحيح وفق المصدر</label>
   <details className="question-source"><summary>مصدر السؤال</summary><p>{a.scope.subjectLabel} · {a.scope.lessonLabels.join('، ')} · الصفحات: {q.sources?.map(s=>s.page).join('، ')||'تحتاج تحديد المصدر'}</p><p>الدرس: {q.sourceLessonId} · تمرين: {q.sourceExercise?.id}</p><p dir="auto">{[...new Set([...(q.sourceEvidence??[]),...(q.answerEvidence??[])])].join(' · ')}</p></details>
   <p className="muted">إضافة سؤال يدوي تستخدم مراجع السؤال المحدد كسياق فقط؛ يلزم التحقق من دعم النص الجديد قبل الاعتماد. يبقى مجموع التقييم {marksPhrase(a.target)}.</p></details>
  </section>
 ):null;
 const worksheetQuality=<>
  <GenerationQualityNotice artifact={a}/>
  {qualityItems.length>0&&<details className="workspace-quality"><summary>تفاصيل فحوص الجودة</summary><ul>{qualityItems.map((issue,i)=><li key={i}>{'severity'in issue&&issue.severity==='BLOCK'?'يلزم التصحيح':'ملاحظة'}: {qualityLabels[issue.code]??'راجع العنصر والمصدر'}{issue.path?' · '+issue.path:''}</li>)}</ul></details>}
 </>;
 const resultDetails=<details className="worksheet-details">
  <summary><SlidersHorizontal aria-hidden="true"/> تفاصيل المستند</summary>
  <div className="worksheet-details-body">
   {worksheetQuality}
   {/* Exams keep the formal header editor; worksheets edit the title inline. */}
   {!clean&&(exam
    ? <DocumentHeaderEditor artifact={a} onChange={documentHeader=>patch({documentHeader})} onSave={saveVersion?()=>saveVersion(false):undefined} busy={historyBusy}/>
    : <details className="document-header-editor"><summary>بيانات المستند</summary><label>العنوان<input aria-label="عنوان المستند" value={a.title} onChange={e=>patch({title:e.target.value})}/></label><label>التعليمات<textarea aria-label="التعليمات" value={a.instructions} onChange={e=>patch({instructions:e.target.value})}/></label></details>)}
   {quickCommit&&!clean&&<details className="workspace-more-tools"><summary>أدوات تعديل إضافية</summary><QuickEditPanel artifact={a} commit={quickCommit} busy={historyBusy} onPreview={mode=>{setPreviewView(mode==='separate'?3:0);setPreview(true);}}/></details>}
  </div>
 </details>;
 const printView=previewView??view;
 useEffect(()=>{
  if(!worksheet||!preview)return;
  let active=true;
  setPrintPreviewPrepared(false);
  void document.fonts.ready.then(()=>{if(active)setPrintPreviewPrepared(true);});
  return ()=>{active=false;};
 },[worksheet,preview,printView]);
 const failure=error&&<p role="alert">{error}</p>;
 return <>
 <SourceWorkspace title={a.title} label={a.type==='worksheet'?'ورقة عمل':a.type==='lesson_plan'?'تحضير درس':'اختبار'} back={back} save={()=>saveVersion?.(false)} pdf={print} busy={historyBusy} canSave={!isFinal&&!historyBusy&&!!saveVersion} canPrint={!historyBusy&&isPrintReady(a)} bookId={bookId} lessonId={a.scope.lessonIds[0]} hideHeader view={resultDocument?workspaceView:undefined} changeView={resultDocument?setWorkspaceView:undefined}>
 {resultDocument?<div className="screen-only document-editing-workspace editor-workspace worksheet-output" data-worksheet-result={worksheet?true:undefined} data-exam-result={exam?true:undefined} style={toolAccentStyle(a.type)}>
  {resultHeader}
  {resultTools}
  <section className="worksheet-document-canvas" aria-label="محتوى المستند">
   <div className="worksheet-result-tabs">{versions}</div>
   <div className="worksheet-secondary-row">
    {answersReady&&<span id="worksheet-answer-ready" className="worksheet-answer-ready">نموذج الإجابة جاهز للمراجعة.</span>}
    {/* Exams keep the question tools expanded; the worksheet flow opens them on demand. */}
    {questionPanel&&<details className="worksheet-question-details" open={exam||undefined}><summary>أدوات السؤال {a.questions.findIndex(question=>question.id===q?.id)+1}</summary>{questionPanel}</details>}
    {resultDetails}
   </div>
   {failure}
   <InlineWorksheetDocument artifact={a} view={view} selected={q?.id} onEdit={!clean&&!historyBusy?inline:undefined} onSelect={setSelected}/>
  </section>
 </div>:lessonPlan?<div className="screen-only document-editing-workspace editor-workspace lesson-plan-output" data-lesson-plan-result style={toolAccentStyle(a.type)}>
  <header className="lesson-plan-output-head">
   <nav className="lesson-plan-output-nav" aria-label="مسار خطة الدرس">
    <button type="button" onClick={back}><ArrowRight aria-hidden="true"/> العودة إلى الإعدادات</button>
    <span aria-hidden="true">/</span><span>مخرجات تحضير الدرس</span>
    <strong className="document-result-state">{isFinal?'معتمد':'مسودة'}</strong>
   </nav>
   <h1 className="context-title">{a.title}</h1>
   <p className="document-result-context">{resultContext}</p>
   <div className="lesson-plan-output-actions" role="group" aria-label="إجراءات المستند">
    <button type="button" onClick={()=>void copyDocument()}><Copy aria-hidden="true"/> نسخ</button>
    <button type="button" className="lesson-plan-pdf" aria-label={requestLessonPlanPdf?'تنزيل PDF':'طباعة / حفظ PDF'}
     aria-busy={pdfStatus==='preparing'} disabled={!!requestLessonPlanPdf&&(!isFinal||!isPrintReady(a)||historyBusy||pdfStatus==='preparing')}
     onClick={()=>void downloadDocumentPdf()}><FileDown aria-hidden="true"/> PDF</button>
    <button type="button" onClick={()=>setLessonPlanDialog('export')}><Share2 aria-hidden="true"/> مشاركة</button>
    <button type="button" aria-label="حفظ كمسودة" disabled={isFinal||historyBusy||!saveVersion} onClick={()=>saveVersion?.(false)}><Save aria-hidden="true"/> حفظ</button>
   </div>
   {copyMessage&&<p role="status">{copyMessage}</p>}
  </header>
  <div className="lesson-plan-output-secondary">
   <div className="lesson-plan-output-actions" role="group" aria-label="أدوات الخطة">
    <button type="button" aria-pressed={!clean} aria-label={clean?'إظهار أدوات التحرير':'معاينة بدون أدوات تعديل'} onClick={()=>setClean(value=>!value)}><PencilLine aria-hidden="true"/> تحرير</button>
    {showHistory&&<button type="button" aria-label="سجل المستند" onClick={showHistory}><History aria-hidden="true"/></button>}
    <button type="button" aria-label="ملاحظات عن خطة الدرس" onClick={()=>setLessonPlanDialog('feedback')}><MessageSquare aria-hidden="true"/></button>
    {!isFinal&&<button type="button" disabled={historyBusy||!quickCommit} onClick={openApproval}><CheckCircle2 aria-hidden="true"/> اعتماد نهائي</button>}
   </div>
   <details className="lesson-plan-output-details"><summary>تفاصيل المستند</summary>
    <GenerationQualityNotice artifact={a}/>
    {qualityItems.length>0&&<ul>{qualityItems.map((issue,i)=><li key={i}>{qualityLabels[issue.code]??'راجع العنصر والمصدر'}</li>)}</ul>}
    {!clean&&<label>العنوان<input aria-label="عنوان المستند" value={a.title} onChange={event=>patch({title:event.target.value})}/></label>}
    {!clean&&<label>التعليمات<textarea aria-label="التعليمات" value={a.instructions} onChange={event=>patch({instructions:event.target.value})}/></label>}
    {duplicateDocument&&<button type="button" disabled={historyBusy} onClick={duplicateDocument}>إنشاء نسخة</button>}
    <button type="button" aria-label="طباعة" disabled={historyBusy||!isPrintReady(a)} onClick={print}><Printer aria-hidden="true"/> طباعة</button>
   </details>
  </div>
  {failure}
  {resultCanvas}
  {!clean&&quickCommit&&<details className="workspace-more-tools"><summary>أدوات تعديل إضافية</summary><QuickEditPanel artifact={a} commit={quickCommit} busy={historyBusy} onPreview={()=>setPreview(true)}/></details>}
 </div>:null}
 </SourceWorkspace>
 {lessonPlanDialog==='export'&&<Modal className="worksheet-dialog worksheet-share-dialog" closeLabel="إغلاق" close={()=>setLessonPlanDialog(null)}>
  <h2 id="dialog-title">مشاركة خطة الدرس</h2>
  <p>{a.title}</p>
  <div className="worksheet-dialog-actions">
   <button type="button" onClick={()=>void copyDocument()}><Copy aria-hidden="true"/> نسخ المحتوى</button>
   <button type="button" disabled={!!requestLessonPlanPdf&&(!isFinal||!isPrintReady(a)||historyBusy)} onClick={()=>{setLessonPlanDialog(null);void downloadDocumentPdf();}}>PDF</button>
   <button type="button" disabled><Lock aria-hidden="true"/> رابط عام (غير متاح)</button>
  </div>
  <p role="status">{copyMessage}</p>
 </Modal>}
 {lessonPlanDialog==='feedback'&&<DocumentFeedback lessonPlan artifactId={a.id} close={()=>setLessonPlanDialog(null)}/>}
 {worksheetDialog==='export'&&<Modal className="worksheet-dialog worksheet-share-dialog" closeLabel="إغلاق" close={()=>setWorksheetDialog(null)}>
  <h2 id="dialog-title">مشاركة ورقة العمل</h2>
  <p>انسخ المحتوى أو احفظ النسخة المعتمدة بصيغة PDF.</p>
  <div className="worksheet-dialog-actions">
   <button type="button" onClick={()=>void copyDocument()}><Copy aria-hidden="true"/> نسخ المحتوى</button>
   <button type="button" onClick={()=>{setWorksheetDialog(null);setPreview(true);}}><FileDown aria-hidden="true"/> معاينة PDF</button>
   <button type="button" disabled><Lock aria-hidden="true"/> رابط عام (غير متاح)</button>
  </div>
  <p role="status">{copyMessage}</p>
 </Modal>}
 {worksheetDialog==='feedback'&&<DocumentFeedback artifactId={a.id} close={()=>setWorksheetDialog(null)}/>}
 {examDialog==='export'&&<Modal className="worksheet-dialog worksheet-share-dialog" closeLabel="إغلاق" close={()=>setExamDialog(null)}>
  <h2 id="dialog-title">مشاركة الاختبار</h2>
  <p>انسخ المحتوى أو احفظ النسخة المعتمدة بصيغة PDF.</p>
  <div className="worksheet-dialog-actions">
   <button type="button" onClick={()=>void copyDocument()}><Copy aria-hidden="true"/> نسخ المحتوى</button>
   <button type="button" onClick={()=>{setExamDialog(null);setPreview(true);}}><FileDown aria-hidden="true"/> معاينة PDF</button>
   <button type="button" disabled><Lock aria-hidden="true"/> رابط عام (غير متاح)</button>
  </div>
  <p role="status">{copyMessage}</p>
 </Modal>}
 {examDialog==='feedback'&&<DocumentFeedback exam artifactId={a.id} close={()=>setExamDialog(null)}/>}
 {preview&&<Modal className="preview-dialog document-result-dialog" closeLabel="العودة إلى المستند" close={closePreview}><h2 id="dialog-title">معاينة الطباعة</h2>{worksheet?<DocumentViews lessonPlan={false} worksheet view={printView} onChange={value=>{setPreviewView(value);setPrintHandoff(false);setPrintPreviewPrepared(false);}}/>:versions}
  {a.type==='exam'&&<button onClick={()=>setHeaderControls(!headerControls)}>{headerControls?'معاينة بدون أدوات تعديل':'إظهار أدوات تعديل الرأس'}</button>}
  {a.type==='exam'&&headerControls&&<DocumentHeaderEditor artifact={a} onChange={documentHeader=>patch({documentHeader})} onSave={saveVersion?()=>saveVersion(false):undefined} busy={historyBusy}/>}
  <p className="a4-preview-note">A4 · 210 × 297 مم · هوامش 14 مم · اسحب أفقيا لعرض الصفحات.</p><A4DocumentPreview artifact={a} view={printView}/>
  <button disabled={!isPrintReady(a)||(worksheet&&!printPreviewPrepared)} onClick={print}>طباعة النسخة المحددة</button>
  {worksheet&&<p role="status">{printHandoff?'تم طلب الطباعة. يتحكم المتصفح في حفظ ملف PDF.':
   !printPreviewPrepared?'جارٍ تجهيز المعاينة…':
   isPrintReady(a)?'النسخة المعتمدة جاهزة للطباعة أو الحفظ بصيغة PDF.':'اعتمد النسخة النهائية قبل حفظها بصيغة PDF.'}</p>}
  <p>اختر «حفظ بصيغة PDF» للتنزيل وألغ الترويسة والتذييل الخاصين بالمتصفح.</p></Modal>}
 {finalize&&<Modal className="preview-dialog document-result-dialog" close={()=>setFinalize(false)}><h2 id="dialog-title">اعتماد النسخة النهائية</h2><GenerationQualityNotice artifact={a}/>
  {(worksheet||a.type==='exam')&&qualityItems.length>0&&<details className="workspace-quality"><summary>تفاصيل فحوص الجودة</summary><ul>{qualityItems.map((issue,i)=><li key={i}>{'severity'in issue&&issue.severity==='BLOCK'?'يلزم التصحيح':'ملاحظة'}: {qualityLabels[issue.code]??'راجع العنصر والمصدر'}{issue.path?' · '+issue.path:''}</li>)}</ul></details>}
  {(worksheet||a.type==='exam')&&a.questions.some(question=>question.reviewAnswer)&&
   <p className="approval-checklist-hint">راجع إجابات الأسئلة التي عدّلتها من «الإجابة والعلامات والمصدر»، ثم أعد طلب الاعتماد.</p>}
  <fieldset className="document-result-review"><legend>فحوص الاعتماد</legend>
  <label><input type="checkbox" checked={answers} onChange={e=>setAnswers(e.target.checked)}/>{lessonPlan?'راجعت أهداف الخطة وأنشطتها وتقويمها':'راجعت الإجابات ومعايير التصحيح'}</label>
  <label><input type="checkbox" checked={sources} onChange={e=>setSources(e.target.checked)}/>راجعت المحتوى وصفحات المصدر</label>
  <label><input type="checkbox" checked={warnings} onChange={e=>setWarnings(e.target.checked)}/>راجعت ملاحظات الجودة</label>
  </fieldset>
  {pendingApprovalChecks.length>0?<p id="approval-checklist-hint" className="approval-checklist-hint" role="status">لتفعيل الاعتماد، أكمل: {pendingApprovalChecks.join('، ')}.</p>:<p id="approval-checklist-hint" className="approval-checklist-hint" role="status">اكتملت الفحوص؛ سيُعتمد الإصدار الحالي ببصمته نفسها.</p>}
  <div ref={probe} className="quick-print-probe"><PrintDocument artifact={a} view={view} draft/></div>{error&&<p role="alert">{error}</p>}
  <button aria-describedby="approval-checklist-hint" disabled={historyBusy||!answers||!sources||!warnings} onClick={()=>void approve()}>تحقق واعتمد نسخة نهائية للطباعة</button></Modal>}
 {(worksheet||lessonPlan||a.type==='exam')&&pdfStatus&&<aside className="worksheet-pdf-notice screen-only" aria-label="تنزيل ملف PDF">
  <div role={pdfStatus==='error'?'alert':'status'} aria-atomic="true">
   <strong>{pdfStatus==='preparing'?'جارٍ تجهيز ملف PDF…':pdfStatus==='ready'?'تم تجهيز ملف PDF':'تعذر تجهيز ملف PDF'}</strong>
   <p>{pdfStatus==='preparing'?(lessonPlan?'النسخة المعتمدة من خطة الدرس.':worksheet?'النسخة المعتمدة من ورقة العمل.':'النسخة المعتمدة من الاختبار.'):pdfStatus==='ready'?'أُرسل الملف إلى المتصفح للتنزيل.':'حاول مرة أخرى أو استخدم الطباعة.'}</p>
  </div>
  {pdfStatus!=='preparing'&&<button type="button" aria-label="إغلاق إشعار التنزيل" onClick={()=>setPdfStatus(null)}><X aria-hidden="true"/></button>}
 </aside>}
 {worksheet&&printNotice&&<Toast message={printNotice} dismiss={()=>setPrintNotice('')}/>}
 <div className="print-only" data-worksheet-print={worksheet||undefined} data-lesson-plan-print={lessonPlan||undefined}>{isPrintReady(a)?<PrintDocument artifact={a} view={printView}/>:<p>هذه النسخة مسودة. راجع المستند واعتمد النسخة النهائية قبل الطباعة.</p>}</div>
 </>;
}

function DocumentFeedback({artifactId, close, lessonPlan = false, exam = false}: { artifactId: string; close: () => void; lessonPlan?: boolean; exam?: boolean }) {
 const key = `musaned:${lessonPlan?'lesson-plan':exam?'exam':'worksheet'}-feedback:${artifactId}`;
 const [previous] = useState<{rating?: number; note?: string}>(() => {
  try { return JSON.parse(localStorage.getItem(key) ?? '{}') ?? {}; }
  catch { return {}; }
 });
 const [rating, setRating] = useState(previous.rating ?? 0);
 const [note, setNote] = useState(previous.note ?? '');
 const [message, setMessage] = useState('');
 return <Modal className="worksheet-dialog worksheet-feedback-dialog" closeLabel="إغلاق" close={close}>
  <h2 id="dialog-title">{lessonPlan?'ملاحظات عن خطة الدرس':exam?'ملاحظات عن الاختبار':'ملاحظات عن ورقة العمل'}</h2>
  <p>تُحفظ ملاحظاتك على هذا الجهاز.</p>
  <form onSubmit={event=>{
   event.preventDefault();
   try {
    localStorage.setItem(key, JSON.stringify({rating, note:note.trim()}));
    setMessage('حُفظت الملاحظات على هذا الجهاز.');
   } catch {
    setMessage('تعذر الحفظ على هذا الجهاز.');
   }
  }}>
   <fieldset className="worksheet-feedback-rating"><legend>التقييم من ١ إلى ٥</legend>
    {[1,2,3,4,5].map(value=><label key={value}><input type="radio" name="worksheet-rating" value={value} checked={rating===value} onChange={()=>setRating(value)}/>{value.toLocaleString('ar')}</label>)}
   </fieldset>
   <label className="worksheet-feedback-note">ملاحظات إضافية<textarea value={note} onChange={event=>setNote(event.target.value)} maxLength={1000}/></label>
   <button type="submit" disabled={!rating}>حفظ الملاحظات</button>
   <p role="status">{message}</p>
  </form>
 </Modal>;
}
