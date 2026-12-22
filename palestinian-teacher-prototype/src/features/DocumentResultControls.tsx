import { CheckCircle2, Copy, Eye, FileDown, History, Printer } from 'lucide-react';

const documentViews = ['نسخة الطالب', 'نموذج الإجابة', 'سلم التصحيح'];
const teacherViews = ['نسخة المعلم'];

export function DocumentViews({ lessonPlan, worksheet = false, view, onChange }: {
  lessonPlan: boolean;
  worksheet?: boolean;
  view: number;
  onChange: (view: number) => void;
}) {
  return (
    <div className="workspace-versions document-view-picker" data-worksheet-views={worksheet||undefined} role="group" aria-label="نسخة الطباعة">
      {(lessonPlan ? teacherViews : documentViews).map((label, index) => (
        <button key={label} type="button" data-bundled-view={worksheet&&index===3||undefined} aria-pressed={view === index} onClick={() => onChange(index)}>
          {label}
        </button>
      ))}
    </div>
  );
}

export function DocumentResultToolbar({
  isFinal, approvedAt, context, busy, canPrint, clean, onFinalize, onPrint, onPreview, onDuplicate, onHistory, onToggleClean,
}: {
  isFinal: boolean;
  approvedAt?: string;
  context?: string;
  busy: boolean;
  canPrint: boolean;
  clean: boolean;
  onFinalize?: () => void;
  onPrint: () => void;
  onPreview: () => void;
  onDuplicate?: () => void;
  onHistory?: () => void;
  onToggleClean: () => void;
}) {
  return (
    <header className="document-result-toolbar">
      <div className="document-result-summary">
       <p className={`document-result-state${isFinal ? ' document-approved' : ''}`}>
        <strong>{isFinal ? 'معتمد' : 'مسودة'}</strong>
        {isFinal && approvedAt && <time dateTime={approvedAt}>{new Date(approvedAt).toLocaleString('ar')}</time>}
       </p>
       {context && <p className="document-result-context">{context}</p>}
      </div>
      <div className="document-final-actions" role="group" aria-label="إجراءات المستند">
        {!isFinal && (
          <button type="button" className="document-result-primary" disabled={busy || !onFinalize} onClick={onFinalize}>
            <CheckCircle2 aria-hidden="true" /> اعتماد نهائي
          </button>
        )}
        <button type="button" onClick={onPreview}><FileDown aria-hidden="true" /> طباعة / حفظ PDF</button>
        <button type="button" disabled={busy || !canPrint} onClick={onPrint}><Printer aria-hidden="true" /> طباعة</button>
        <button type="button" disabled={busy || !onDuplicate} onClick={onDuplicate}><Copy aria-hidden="true" /> إنشاء نسخة</button>
        {onHistory && <button type="button" onClick={onHistory}><History aria-hidden="true" /> سجل المستند</button>}
        <button type="button" aria-pressed={clean} onClick={onToggleClean}>
          <Eye aria-hidden="true" /> {clean ? 'إظهار أدوات التحرير' : 'معاينة بدون أدوات تعديل'}
        </button>
      </div>
    </header>
  );
}
