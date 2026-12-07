import {useRef,useState} from 'react';
import type {Artifact} from '../types';
import {Icon,Modal,PrintDocument} from '../components';
import {A4DocumentPreview} from './A4DocumentPreview';
import {DocumentHeaderEditor} from './DocumentHeaderEditor';
import {GenerationQualityNotice} from './GenerationQualityNotice';
import {QuickEditPanel,qualityLabels,type QuickCommit} from './QuickEditPanel';
import {applyInlineEdit,editQuestionList,fixedPracticalMarks,type InlineEdit} from '../lib/document-workspace';
import {recheckEditedDocument,isPrintReady,measurePrintLayout} from '../lib/quick-edit';
import {marksPhrase} from '../document-engine/marks';
import {qualityFingerprint} from '../lib/generation-quality';
import './document-header-preview.css';
import './document-presentation.css';
import './document-workspace.css';
export function Editor({artifact:a,update,back,saveVersion,showHistory,duplicateDocument,historyBusy=false,quickCommit}:{
 artifact:Artifact;update:(a:Artifact)=>void;back:()=>void;saveVersion?:(final:boolean)=>void;showHistory?:()=>void;
 duplicateDocument?:()=>void;historyBusy?:boolean;quickCommit?:QuickCommit;
}){
 const [selected,setSelected]=useState(a.questions[0]?.id??''),[view,setView]=useState(0),[clean,setClean]=useState(false),[preview,setPreview]=useState(false),[headerControls,setHeaderControls]=useState(true);
 const [error,setError]=useState(''),[finalize,setFinalize]=useState(false),[answers,setAnswers]=useState(false),[sources,setSources]=useState(false),[warnings,setWarnings]=useState(false);
 const probe=useRef<HTMLDivElement>(null),q=a.questions.find(q=>q.id===selected)??a.questions[0];
 function patch(values:Partial<Artifact>){if(!historyBusy)update(recheckEditedDocument({...a,...values,updatedAt:new Date().toISOString()}));}
 function inline(e:InlineEdit){if(historyBusy)return;try{update(applyInlineEdit(a,e));setError('');}catch{setError('تعذر التعديل. راجع النص وقواعد العلامات.');}}
 function list(action:Parameters<typeof editQuestionList>[2]){if(!q||historyBusy)return;try{const next=editQuestionList(a,q.id,action);if(action==='add'||action==='duplicate')setSelected(next.questions.find(n=>!a.questions.some(p=>p.id===n.id))!.id);update(next);setError('');}catch{setError('لا يمكن تنفيذ هذا الإجراء على السؤال المحدد.');}}
 function print(){if(!isPrintReady(a)){setError('اعتمد النسخة النهائية بعد مراجعة الجودة والمصدر قبل الطباعة.');return;}window.print();}
 async function approve(){if(!quickCommit||!probe.current)return;setError('');await document.fonts.ready;
  await Promise.all([...probe.current.querySelectorAll('img')].map(img=>img.decode().catch(()=>{})));
  const ok=await quickCommit({printApproval:{baseFingerprint:qualityFingerprint(a),answersReviewed:answers,groundingReviewed:sources,warningsReviewed:warnings,layout:measurePrintLayout(probe.current,a)}});
  if(ok)setFinalize(false);else setError('لم يعتمد المستند. راجع الإجابات والمصدر والعلامات وملاحظات الجودة.');
 }
 const versions=<div className="workspace-versions" role="group" aria-label="نسخة الطباعة">{(a.type==='lesson_plan'?['نسخة المعلم']:['نسخة الطالب','نموذج الإجابة','سلم التصحيح','الأسئلة ثم الإجابات منفصلة']).map((label,i)=><button key={label} aria-pressed={view===i} onClick={()=>setView(i)}>{label}</button>)}</div>;
 return <>
 <div className="screen-only document-editing-workspace editor-workspace">
  <button className="back" onClick={back}><Icon name="back"/> العودة إلى الإعدادات</button>
  <h1>المستند — مساحة التحرير والطباعة</h1>
  <div className="document-final-actions" aria-label="إجراءات المستند">
   <button disabled={historyBusy||!saveVersion} onClick={()=>saveVersion?.(false)}>حفظ كمسودة</button>
   <button disabled={historyBusy||!quickCommit} onClick={()=>{setAnswers(false);setSources(false);setWarnings(false);setFinalize(true);}}>اعتماد نهائي</button>
   <button disabled={historyBusy||!isPrintReady(a)} onClick={print}>طباعة</button>
   <button disabled={historyBusy||!isPrintReady(a)} onClick={print}>تنزيل PDF</button>
   <button disabled={historyBusy||!duplicateDocument} onClick={duplicateDocument}>إنشاء نسخة</button>
   {showHistory&&<button onClick={showHistory}>سجل المستند</button>}
   <button onClick={()=>setPreview(true)}>طباعة / حفظ PDF</button>
   <button aria-pressed={clean} onClick={()=>setClean(!clean)}>{clean?'إظهار أدوات التحرير':'معاينة بدون أدوات تعديل'}</button>
  </div>
  <p className="muted">حرر النص مباشرة على الورقة ثم انقر خارج العنصر. احفظ كمسودة لإنشاء نسخة في السجل. تنزيل PDF يستخدم خيار «حفظ بصيغة PDF» في نافذة الطباعة.</p>
  <GenerationQualityNotice artifact={a}/>
  {!!a.generationMeta?.quality?.issuesFound.length&&<details className="workspace-quality"><summary>تفاصيل فحوص الجودة</summary><ul>{a.generationMeta.quality.issuesFound.map((issue,i)=><li key={i}>{issue.severity==='BLOCK'?'يلزم التصحيح':'ملاحظة'}: {qualityLabels[issue.code]??'راجع العنصر والمصدر'} · {issue.path}</li>)}</ul></details>}{error&&<p role="alert">{error}</p>}
  {!clean&&a.type==='exam'&&<DocumentHeaderEditor artifact={a} onChange={documentHeader=>patch({documentHeader})} onSave={saveVersion?()=>saveVersion(false):undefined} busy={historyBusy}/>}
  {!clean&&a.type!=='exam'&&<details className="document-header-editor"><summary>بيانات المستند</summary><label>العنوان<input aria-label="عنوان المستند" value={a.title} onChange={e=>patch({title:e.target.value})}/></label><label>التعليمات<textarea aria-label="التعليمات" value={a.instructions} onChange={e=>patch({instructions:e.target.value})}/></label></details>}
  {versions}
  {!clean&&q&&<section className="inline-question-tools" aria-label="أدوات السؤال">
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
  </section>}
  <A4DocumentPreview artifact={a} view={view} onEdit={!clean&&!historyBusy?inline:undefined} onSelect={setSelected}/>
  {quickCommit&&<details className="workspace-more-tools"><summary>أدوات تعديل إضافية</summary><QuickEditPanel artifact={a} commit={quickCommit} busy={historyBusy} onPreview={mode=>{setView(mode==='separate'?3:0);setPreview(true);}}/></details>}
 </div>
 {preview&&<Modal className="preview-dialog" closeLabel="العودة إلى المستند" close={()=>setPreview(false)}><h2 id="dialog-title">معاينة الطباعة</h2>{versions}
  {a.type==='exam'&&<button onClick={()=>setHeaderControls(!headerControls)}>{headerControls?'معاينة بدون أدوات تعديل':'إظهار أدوات تعديل الرأس'}</button>}
  {a.type==='exam'&&headerControls&&<DocumentHeaderEditor artifact={a} onChange={documentHeader=>patch({documentHeader})} onSave={saveVersion?()=>saveVersion(false):undefined} busy={historyBusy}/>}
  <p className="a4-preview-note">A4 · 210 × 297 مم · هوامش 14 مم · اسحب أفقيا لعرض الصفحات.</p><A4DocumentPreview artifact={a} view={view}/>
  <button disabled={!isPrintReady(a)} onClick={print}>طباعة النسخة المحددة</button><p>اختر «حفظ بصيغة PDF» للتنزيل وألغ الترويسة والتذييل الخاصين بالمتصفح.</p></Modal>}
 {finalize&&<Modal className="preview-dialog" close={()=>setFinalize(false)}><h2 id="dialog-title">اعتماد النسخة النهائية</h2><GenerationQualityNotice artifact={a}/>
  <label><input type="checkbox" checked={answers} onChange={e=>setAnswers(e.target.checked)}/>راجعت الإجابات ومعايير التصحيح</label>
  <label><input type="checkbox" checked={sources} onChange={e=>setSources(e.target.checked)}/>راجعت المحتوى وصفحات المصدر</label>
  <label><input type="checkbox" checked={warnings} onChange={e=>setWarnings(e.target.checked)}/>راجعت ملاحظات الجودة</label>
  <div ref={probe} className="quick-print-probe"><PrintDocument artifact={a} view={view} draft/></div>{error&&<p role="alert">{error}</p>}
  <button disabled={historyBusy||!answers||!sources||!warnings} onClick={()=>void approve()}>تحقق واعتمد نسخة نهائية للطباعة</button></Modal>}
 <div className="print-only">{isPrintReady(a)?<PrintDocument artifact={a} view={view}/>:<p>هذه النسخة مسودة. راجع المستند واعتمد النسخة النهائية قبل الطباعة.</p>}</div>
 </>;
}
