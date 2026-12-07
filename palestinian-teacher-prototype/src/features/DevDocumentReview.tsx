import {useEffect,useState} from 'react';
import type {Artifact} from '../types';
import type {DocumentHistory} from '../lib/document-history';
import {reviewDecisions,questionFeedbackLabels,reviewFingerprint,type ReviewInput} from '../lib/document-review';

export function DevDocumentReview({artifact,send}:{artifact:Artifact;send:typeof fetch}){
 const [history,setHistory]=useState<DocumentHistory>();
 const [decision,setDecision]=useState<ReviewInput['decision']>();
 const [questions,setQuestions]=useState<ReviewInput['questions']>({});
 const [status,setStatus]=useState('');const [busy,setBusy]=useState(false);
 const fingerprint=reviewFingerprint(artifact),endpoint=`/api/grounding/artifacts/${artifact.id}/review`;
 useEffect(()=>{
  const abort=new AbortController();setHistory(undefined);setStatus('');setDecision(undefined);setQuestions({});
  void send(endpoint,{signal:abort.signal}).then(async r=>{
   if(!r.ok)return;const h:DocumentHistory=await r.json();if(abort.signal.aborted)return;setHistory(h);
   const prior=h.reviews?.filter(r=>r.fingerprint===fingerprint&&r.version===h.versions.at(-1)?.number).at(-1);
   if(prior){setDecision(prior.decision);setQuestions(prior.questions);setStatus('المراجعة محفوظة في سجل المستند');}
  }).catch(()=>{});return()=>abort.abort();
 },[send,endpoint,fingerprint]);
 if(!history)return null;
 const version=history.versions.at(-1)!;
 const saved=reviewFingerprint(version.snapshot)===fingerprint;
 async function save(){
  if(!decision||!saved||busy)return;setBusy(true);setStatus('');
  try{
   const response=await send(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({fingerprint,version:version.number,decision,questions})});
   if(!response.ok)throw Error();
   const review=await response.json();setHistory(h=>h?{...h,reviews:[...(h.reviews??[]),review]}:h);setStatus('المراجعة محفوظة في سجل المستند');
  }catch{setStatus('تعذر حفظ المراجعة. احفظ التعديلات وأعد فتح المستند ثم حاول مرة أخرى.');}finally{setBusy(false);}
 }
 return <section className="dev-document-review screen-only" aria-label="مراجعة المعلم التجريبية" dir="rtl">
  <h2>مراجعة المعلم <small>DEV ONLY</small></h2>
  <p>قيّم النسخة v{version.number}. ملاحظاتك تحفظ مع السجل وأدلة معايرة الجودة؛ لا تغير الأسئلة أو تعتمد المصدر تلقائيا.</p>
  <a href={`/app?review=${artifact.id}`}>رابط مباشر لهذا المستند</a>
  <fieldset disabled={busy}><legend>التقييم العام</legend><div className="review-decisions">
   {Object.entries(reviewDecisions).map(([key,label])=><button type="button" key={key} aria-pressed={decision===key} onClick={()=>setDecision(key as ReviewInput['decision'])}>{label}</button>)}
  </div></fieldset>
  <details><summary>تقييم كل سؤال ({Object.keys(questions).length} / {artifact.questions.length})</summary>
   {artifact.questions.map((q,i)=><label className="review-question" key={q.id}><span>السؤال {i+1}: {q.prompt}</span>
    <select aria-label={`تقييم السؤال ${i+1}`} value={questions[q.id]??''} onChange={e=>setQuestions(old=>{const next={...old};if(e.target.value)next[q.id]=e.target.value as ReviewInput['questions'][string];else delete next[q.id];return next;})} disabled={busy}>
     <option value="">لم يقيّم بعد</option>{Object.entries(questionFeedbackLabels).map(([key,label])=><option key={key} value={key}>{label}</option>)}
    </select></label>)}
  </details>
  {!saved&&<p role="alert">احفظ التعديلات في سجل المستند قبل المراجعة.</p>}
  <button type="button" className="primary" onClick={()=>void save()} disabled={busy||!decision||!saved}>حفظ مراجعة المعلم</button>
  <p role="status">{status}</p>
 </section>;
}
