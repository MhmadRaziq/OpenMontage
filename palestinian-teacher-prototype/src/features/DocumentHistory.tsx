import {reviewDecisions,questionFeedbackLabels} from '../lib/document-review';
import { useState } from 'react';
import type { Artifact } from '../types';
import { versionLabels, type DocumentHistory as History } from '../lib/document-history';
import { Modal, PrintDocument } from '../components';

export function DocumentHistory({artifact,history,close,open,action,busy,error}: {
  artifact:Artifact;history?:History;close:()=>void;open:()=>void;
  action:(action:'restore'|'duplicate',version?:number)=>void;busy:boolean;error:string;
}) {
  const [selected,setSelected]=useState<number>();
  const version=history?.versions.find(v=>v.number===selected);
  return <Modal close={close} className="document-history" closeLabel="إغلاق السجل">
    <h2 id="dialog-title">سجل المستند</h2><p>{artifact.title}</p>
    <p className="muted">{artifact.scope.gradeLabel} · {artifact.scope.subjectLabel} · {artifact.scope.semesterLabel}</p>
    <p>الكتاب: {artifact.scope.sourceLabel}</p>
    <p>الدرس: {artifact.scope.lessonLabels.join('، ')}</p>
    {artifact.generationMeta?.visualGrounding?.physicalPages.length ? <p>صفحات المصدر: {artifact.generationMeta.visualGrounding.physicalPages.join('، ')}</p> : null}
    {error&&<p role="alert">{error}</p>}
    {!history&&!error&&<p role="status">جار تحميل السجل...</p>}
    {history&&<>
      {!history.originalAvailable&&<p className="notice">هذا مستند سابق؛ النسخة الأصلية المولدة غير متاحة بشكل منفصل.</p>}
      <div className="actions"><button onClick={open} disabled={busy}>فتح النسخة الحالية</button>
        <button onClick={()=>action('duplicate')} disabled={busy}>تكرار المستند</button></div>
      {!!history.reviews?.length&&<section aria-label="مراجعات المعلم"><h3>مراجعات المعلم</h3>{history.reviews.map(r=><article key={r.id}>
        <p>{r.decision==='READY'?'اعتماد المعلم':'مراجعة المعلم'} · النسخة v{r.version} · {reviewDecisions[r.decision]} · <time dateTime={r.createdAt}>{new Date(r.createdAt).toLocaleString('ar')}</time></p>
        <p className="muted">اعتمده الحساب: {r.reviewerId}</p>
        <ul>{Object.entries(r.questions).map(([id,value])=><li key={id}>السؤال {history.versions.find(v=>v.number===r.version)?.snapshot.questions.findIndex(q=>q.id===id)!+1}: {questionFeedbackLabels[value]}</li>)}</ul>
      </article>)}</section>}
      <ol className="history-versions">{history.versions.map(v=><li key={v.id}>
        <button type="button" aria-pressed={selected===v.number} onClick={()=>setSelected(v.number)}>v{v.number} · {versionLabels[v.kind]}</button>
        <time dateTime={v.createdAt}>{new Date(v.createdAt).toLocaleString('ar')}</time>
      </li>)}</ol>
      {version&&<section aria-label="معاينة النسخة السابقة"><h3>v{version.number} · {versionLabels[version.kind]}</h3>
        <button disabled={busy} onClick={()=>action('restore',version.number)}>استعادة هذه النسخة</button>
        <p className="muted">تضيف الاستعادة نسخة جديدة وتحافظ على السجل السابق.</p>
        <div className="history-preview"><PrintDocument artifact={version.snapshot} view={1} /></div>
      </section>}
    </>}
  </Modal>;
}
