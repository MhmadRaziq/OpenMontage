import {useState,useRef} from 'react';
import type {Artifact,QuestionType} from '../types';
import {Modal,PrintDocument} from '../components';
import {qualityFingerprint} from '../lib/generation-quality';
import {quickEditLabel,measurePrintLayout,isPrintReady,type QuickOperation,type QuickCommand,type PrintApproval} from '../lib/quick-edit';
export type QuickCommit=(value:
 {quick:QuickCommand;printApproval?:never;approveDocument?:never} |
 {quick?:never;printApproval:PrintApproval;approveDocument?:true}
)=>Promise<boolean>;
export const qualityLabels:Record<string,string>={marks_total_mismatch:'مجموع العلامات غير متطابق',invalid_marks:'علامة غير صالحة',item_marks_mismatch:'علامات الفقرات لا تطابق السؤال',
 assessment_rule_marks_mismatch:'العلامات لا تطابق قواعد هذا التقييم',practical_assessment_structure:'التدريب العملي يتطلب أربعة أسئلة مع المسألة وثلاث فقرات بعلامات 3 و3 و4',answer_key_incomplete:'أكمل الإجابة ومعيار التصحيح',item_answer_key_incomplete:'أكمل إجابة الفقرة ومعيارها',answer_not_in_options:'الإجابة لا تطابق الخيارات',invalid_mcq_options:'راجع خيارات الاختيار المتعدد',invalid_true_false_answer:'راجع إجابة صح أو خطأ',
 duplicate_question:'يوجد سؤال مكرر',near_duplicate_question:'يوجد تشابه كبير بين سؤالين',unsupported_evidence:'مرجع المصدر غير صالح',source_page_not_allowed:'الصفحة خارج نطاق الدرس',evidence_page_mismatch:'المرجع لا يدعم الصفحة',
 missing_evidence:'مرجع المحتوى غير مكتمل',missing_page_citations:'صفحة المصدر غير محددة',broken_or_empty_text:'نص غير مكتمل أو أحرف تالفة',print_overflow_risk:'راجع اتساع النص في الطباعة',print_font_risk:'راجع حجم الخط',
 absurd_distractor:'راجع ملاءمة أحد البدائل',concept_coverage_low:'تغطية المفاهيم أقل من المستهدف',concept_overconcentration:'تكرر التركيز على مفهوم واحد',cognitive_coverage_low:'راجع تنوع مستويات التفكير',cognitive_level_missing:'بعض مستويات التفكير غير ممثلة',cognitive_imbalance:'راجع توزيع مستويات التفكير',cognitive_drift:'راجع توزيع مستويات التفكير',difficulty_unbalanced:'راجع توازن الصعوبة',limited_type_diversity:'راجع تنوع أنماط الأسئلة',conceptual_redundancy:'راجع تكرار الفكرة بين سؤالين',practical_duplicate_task:'توجد مهمة برمجية مكررة',practical_near_duplicate_task:'توجد مهمتان متقاربتان',
 answer_semantics_requires_review:'راجع صحة الإجابة من المصدر',item_answer_semantics_requires_review:'راجع صحة إجابة الفقرة',grade_difficulty_requires_review:'راجع ملاءمة الصعوبة للصف',semantic_grounding_requires_review:'يلزم التحقق من المحتوى الأصلي',unsupported_claims_require_source_review:'راجع صحة المعلومات من المصدر',
 repeated_concept_demand:'راجع تكرار الفكرة التعليمية',grade_readability_review:'راجع طول العبارة للصف',lesson_plan_duration:'راجع مجموع دقائق التحضير'};
const labels:Record<QuestionType,string>={mcq:'اختيار من متعدد',true_false:'صح أو خطأ',short:'إجابة قصيرة',problem:'مسألة'};
export function QuickEditPanel({artifact:a,commit,busy,onPreview}:{artifact:Artifact;commit:QuickCommit;busy:boolean;onPreview:(mode?:'none'|'separate')=>void}){
 const [target,setTarget]=useState(a.questions[0]?.id??a.sections[0]?.id??'');
 const [operation,setOperation]=useState<QuickOperation|null>(null),[prompt,setPrompt]=useState(''),[answer,setAnswer]=useState(''),[rubric,setRubric]=useState('');
 const [type,setType]=useState<QuestionType>('short'),[options,setOptions]=useState<string[]>([]),[marks,setMarks]=useState(1),[reviewed,setReviewed]=useState(false);
 const [error,setError]=useState(''),[ready,setReady]=useState(false),[answersOK,setAnswersOK]=useState(false),[sourceOK,setSourceOK]=useState(false),[warningsOK,setWarningsOK]=useState(false);
 const [working,setWorking]=useState(false);const printRoot=useRef<HTMLDivElement>(null);
 const pendingApprovalChecks=[!answersOK?'مراجعة الإجابات ومعايير التصحيح':null,!sourceOK?'مراجعة المحتوى وصفحات المصدر':null,!warningsOK?'مراجعة ملاحظات الجودة':null].filter((value):value is string=>!!value);
 const validTargets=a.type==='lesson_plan'?a.sections.map(s=>s.id):a.questions.flatMap(q=>[q.id,...(q.items??[]).map(i=>q.id+'::'+i.id)]);
 const actualTarget=validTargets.includes(target)?target:validTargets[0]??'';
 const [id,itemId]=actualTarget.split('::');const question=a.questions.find(q=>q.id===id),item=question?.items?.find(i=>i.id===itemId),section=a.sections.find(s=>s.id===id);
 const disabled=busy||working;
 function start(op:QuickOperation){
  setError('');setReviewed(false);setOperation(op);setPrompt(item?.prompt??question?.prompt??section?.text??'');setAnswer(item?.answer??question?.answer??'');setRubric(item?.rubric??question?.rubric??'');
  setType(op==='add'?'short':question?.type??'short');setOptions(question?.options??[]);setMarks(item?.marks??question?.marks??section?.minutes??1);
  if(op==='add'){setPrompt('');setAnswer('');setRubric('');setOptions([]);setMarks(1);}
 }
 async function submit(){
  if(!operation)return;setWorking(true);setError('');
  const c:QuickCommand={baseFingerprint:qualityFingerprint(a),operation,targetId:id,itemId:itemId||undefined,
   ...(operation==='add'?{sourceQuestionId:id}:{}),...(textAction?{prompt}:{}),
   ...(a.type!=='lesson_plan'&&textAction?{answer,rubric,answersReviewed:reviewed,options,type}:{}),
   ...(a.type!=='lesson_plan'&&(operation==='marks'||operation==='add')?{marks}:{}),
   ...(a.type==='lesson_plan'&&operation==='marks'?{minutes:marks}:{})};
  try{if(await commit({quick:c}))setOperation(null);else setError('لم يحفظ التعديل. راجع الرسالة وأعد المحاولة.');}finally{setWorking(false);}
 }
 async function printMode(mode:'none'|'separate'){
  setWorking(true);setError('');try{if(await commit({quick:{baseFingerprint:qualityFingerprint(a),operation:'print_mode',answerMode:mode}}))onPreview(mode);}finally{setWorking(false);}
 }
 async function finalize(){
  if(!printRoot.current)return;setWorking(true);setError('');
  try{
   await document.fonts.ready;
   await Promise.all([...printRoot.current.querySelectorAll('img')].map(img=>img.decode().catch(()=>{})));
   const layout=measurePrintLayout(printRoot.current,a);
   if(layout.overflowCount){setError('يوجد محتوى أو صورة لا تتسع للطباعة. اختصره أو راجع التنسيق أولا.');return;}
   const ok=await commit({printApproval:{baseFingerprint:qualityFingerprint(a),answersReviewed:answersOK,groundingReviewed:sourceOK,warningsReviewed:warningsOK,layout}});
   if(ok){setReady(false);onPreview(a.printSettings?.answerMode);}else setError('لم يعتمد المستند للطباعة. أصلح الفحوص غير المكتملة ثم أعد المحاولة.');
  }finally{setWorking(false);}
 }
 const findings=[...new Map((a.generationMeta?.quality?.issuesFound??[]).map(issue=>[issue.code+':'+issue.severity,issue])).values()];
 const textAction=operation&&['easier','harder','shorten','replace','add','change_type'].includes(operation);
 return <section className="panel quick-edit-panel screen-only" aria-label="تعديلات سريعة">
  <h2>تعديلات سريعة</h2>
  <label>العنصر المحدد<select aria-label="العنصر المحدد" value={actualTarget} onChange={e=>setTarget(e.target.value)} disabled={disabled}>
   {a.type==='lesson_plan'?a.sections.map(s=><option key={s.id} value={s.id}>{s.title}</option>):a.questions.flatMap((q,i)=>[
    <option key={q.id} value={q.id}>السؤال {i+1}</option>,...(q.items??[]).map((part,j)=><option key={q.id+'::'+part.id} value={q.id+'::'+part.id}>السؤال {i+1} · الفقرة {j+1}</option>)])}
  </select></label>
  <div className="actions">{(['easier','harder','shorten',...(a.type==='lesson_plan'?[]:['add','remove']),'replace',...(a.type==='lesson_plan'?[]:['change_type']),'marks'] as QuickOperation[]).map(op=>
   <button key={op} disabled={disabled||!id||(!itemId&&!!question?.items?.length&&['easier','harder','shorten','replace','change_type','marks'].includes(op))||(a.type==='lesson_plan'&&op==='marks'&&section?.minutes===undefined)||(!!itemId&&['add','remove','change_type'].includes(op))} onClick={()=>start(op)}>{a.type==='lesson_plan'&&op==='replace'?'بدل هذا القسم':a.type==='lesson_plan'&&op==='marks'?'عدل الوقت':quickEditLabel[op]}</button>)}
  </div>
  <div className="actions">
   {a.type!=='lesson_plan'&&<><button disabled={disabled||a.printSettings?.answerMode==='separate'} onClick={()=>void printMode('separate')}>الإجابات في صفحة منفصلة</button>
    <button disabled={disabled||a.printSettings?.answerMode==='none'} onClick={()=>void printMode('none')}>نسخة بدون إجابات</button></>}
   <button className="primary" disabled={disabled} onClick={()=>{setReady(true);setError('');setAnswersOK(false);setSourceOK(false);setWarningsOK(false);}}>جاهز للطباعة</button>
   {isPrintReady(a)&&<span role="status">اعتمدت هذه النسخة للطباعة</span>}
  </div>
  <p className="muted">تعديل العنصر المحدد فقط. راجع النص والإجابة ثم احفظ نسخة في السجل.</p>
  {operation&&<Modal close={()=>setOperation(null)}><h2 id="dialog-title">{quickEditLabel[operation]}</h2>
   {operation==='remove'?<p>سيحذف السؤال المحدد ويحدث مجموع العلامات. يمكنك استعادته من سجل المستند.</p>:<>
    {textAction&&<><p className="muted">اكتب الصياغة المطلوبة لهذا العنصر ثم راجع الإجابة ومعيار التصحيح.</p>
     <label>النص الجديد<textarea aria-label="النص الجديد" value={prompt} onChange={e=>setPrompt(e.target.value)} /></label>
     {a.type!=='lesson_plan'&&<>
      {!itemId&&<label>نوع السؤال<select aria-label="نوع السؤال السريع" value={type} onChange={e=>{setType(e.target.value as QuestionType);if(e.target.value==='mcq'&&options.length<3)setOptions(['','','','']);}}>{Object.entries(labels).map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label>}
      {type==='mcq'&&!itemId&&options.map((o,i)=><label key={i}>الخيار {i+1}<input aria-label={`خيار سريع ${i+1}`} value={o} onChange={e=>setOptions(options.map((x,n)=>n===i?e.target.value:x))}/></label>)}
      <label>الإجابة<textarea aria-label="الإجابة السريعة" value={answer} onChange={e=>setAnswer(e.target.value)}/></label>
      <label>معيار التصحيح<textarea aria-label="معيار التصحيح السريع" value={rubric} onChange={e=>setRubric(e.target.value)}/></label>
      <label><input type="checkbox" checked={reviewed} onChange={e=>setReviewed(e.target.checked)}/>راجعت الإجابة ومعيار التصحيح وفق المصدر</label>
     </>}
    </>}
    {(operation==='marks'||operation==='add')&&<label>{a.type==='lesson_plan'?'الدقائق':'العلامات'}<input aria-label="قيمة التعديل السريع" type="number" min="1" max="200" value={marks} onChange={e=>setMarks(+e.target.value)}/></label>}
   </>}
   {error&&<p role="alert">{error}</p>}
   <button className="primary" disabled={disabled||(!!textAction&&a.type!=='lesson_plan'&&!reviewed)} onClick={()=>void submit()}>حفظ التعديل السريع</button>
  </Modal>}
  {ready&&<Modal className="preview-dialog" close={()=>setReady(false)}><h2 id="dialog-title">فحص الجاهزية للطباعة</h2>
   <p>يمنع الاعتماد عند وجود خطأ في العلامات أو الإجابات أو مراجع المصدر أو تجاوز للصفحة. تبقى المراجعة البشرية ضرورية لصحة المعنى.</p>
   {!!a.generationMeta?.quality?.issuesFound.length&&<ul className="quick-quality-list">{findings.map((issue,i)=>{
    const related=a.generationMeta!.quality!.issuesFound.filter(r=>r.code===issue.code&&r.severity===issue.severity);
    const location=related.length===1?/^(questions|sections)\.(\d+)/u.exec(issue.path):null;
    return <li key={i}><strong>{issue.severity==='BLOCK'?'يلزم التصحيح':issue.level==='info'?'معلومة':'ملاحظة'}: </strong>{qualityLabels[issue.code]??'راجع جودة هذا العنصر'}{related.length>1?` · ${related.length} عناصر`:''}{location?` · ${location[1]==='questions'?'السؤال':'القسم'} ${+location[2]+1}`:''}</li>;
   })}</ul>}
   <label><input type="checkbox" checked={answersOK} onChange={e=>setAnswersOK(e.target.checked)}/>راجعت الإجابات ومعايير التصحيح</label>
   <label><input type="checkbox" checked={sourceOK} onChange={e=>setSourceOK(e.target.checked)}/>راجعت المحتوى وصفحات المصدر</label>
   <label><input type="checkbox" checked={warningsOK} onChange={e=>setWarningsOK(e.target.checked)}/>راجعت ملاحظات الجودة والمعلومات التي تتطلب تأكيدا</label>
   <div ref={printRoot} className="quick-print-probe"><PrintDocument artifact={a} view={a.printSettings?.answerMode==='separate'?3:0} draft/></div>
   {pendingApprovalChecks.length>0?<p className="approval-checklist-hint" role="status">لتفعيل الاعتماد، أكمل: {pendingApprovalChecks.join('، ')}.</p>:<p className="approval-checklist-hint" role="status">اكتملت الفحوص؛ سيُعتمد الإصدار الحالي ببصمته نفسها.</p>}
   {error&&<p role="alert">{error}</p>}
   <button className="primary" disabled={disabled||!answersOK||!sourceOK||!warningsOK} onClick={()=>void finalize()}>تحقق واعتمد نسخة نهائية للطباعة</button>
  </Modal>}
 </section>;
}
