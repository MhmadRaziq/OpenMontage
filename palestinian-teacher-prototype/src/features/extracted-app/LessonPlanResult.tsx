import { type ReactNode, useState, useCallback } from 'react';
import { Copy, FileDown, Share2, Bookmark, Printer, Eye, History } from 'lucide-react';
import { toolCopy } from './tool-flow-copy';
import './original-scoped.css';
import './arabic-adapter.css';

interface LessonPlanSection {
  id: string;
  number: number;
  title: string;
  text: string;
  minutes?: number;
}

interface LessonPlanResultProps {
  /** Lesson plan title */
  title: string;
  /** Context: grade, subject, chapter, duration */
  context: {
    grade: string;
    subject: string;
    chapter: string;
    duration: string;
  };
  /** Lesson plan sections */
  sections: LessonPlanSection[];
  /** Whether the document is in edit mode */
  isEditing?: boolean;
  /** Callback when edit mode is toggled */
  onToggleEdit?: (editing: boolean) => void;
  /** Callback for copy action */
  onCopy?: () => void;
  /** Callback for PDF action */
  onPdf?: () => void;
  /** Callback for share action */
  onShare?: () => void;
  /** Callback for save action */
  onSave?: () => void;
  /** Callback for print action */
  onPrint?: () => void;
  /** Callback for duplicate action */
  onDuplicate?: () => void;
  /** Callback for history action */
  onHistory?: () => void;
  /** Whether an action is in progress */
  busy?: boolean;
  /** Whether the document is saved */
  isSaved?: boolean;
  /** Whether the document is final/approved */
  isFinal?: boolean;
  /** Approval timestamp */
  approvedAt?: string;
  /** Additional children */
  children?: ReactNode;
}

/** Lesson Plan Result/Viewer — matches TeachPad fresh-account evidence exactly.
 *
 * Evidence (09-result):
 * - Toolbar with: Copy, PDF, Share & Publish, Save (4 buttons)
 * - Document header: editable title, metadata badges (Class, Subject, Chapter, Duration)
 * - Sections: numbered (01., 02., etc.), editable title and text
 * - Each section shows minutes if present
 * - Print-ready layout: max-w-[760px], rounded-2xl, border, shadow
 * - Edit mode toggle: "إظهار أدوات التحرير" / "معاينة بدون أدوات تعديل"
 * - Arabic RTL, blue accent
 * - Contenteditable on section titles and text when editing
 */
export function LessonPlanResult({
  title,
  context,
  sections,
  isEditing = false,
  onToggleEdit,
  onCopy,
  onPdf,
  onShare,
  onSave,
  onPrint,
  onDuplicate,
  onHistory,
  busy = false,
  isSaved = false,
  isFinal = false,
  approvedAt,
  children,
}: LessonPlanResultProps) {
  const [clean, setClean] = useState(!isEditing);

  const handleToggleClean = useCallback(() => {
    const nextClean = !clean;
    setClean(nextClean);
    onToggleEdit?.(!nextClean);
  }, [clean, onToggleEdit]);

  const formatDate = (dateStr: string) => {
    try {
      return new Date(dateStr).toLocaleString('ar-SA', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return dateStr;
    }
  };

  return (
    <div className="tool-flow tool-flow-lesson-plan-result" data-source-section="tool-lesson-plan-result" dir="rtl">
      {/* Toolbar - matches TeachPad: Copy, PDF, Share & Publish, Save */}
      <header className="document-result-toolbar mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="document-result-summary">
          <p className={`document-result-state ${isFinal ? 'document-approved' : ''}`}>
            <strong>{isFinal ? toolCopy('معتمد') : toolCopy('مسودة')}</strong>
            {isFinal && approvedAt && (
              <time dateTime={approvedAt} className="ml-2 text-sm text-teachpad-muted">
                {formatDate(approvedAt)}
              </time>
            )}
          </p>
        </div>

        <div className="document-final-actions flex flex-wrap items-center gap-2" role="group" aria-label="إجراءات المستند">
          {/* Copy */}
          <button
            type="button"
            className="relative inline-flex items-center justify-center gap-2 overflow-hidden rounded-control font-bold transition-all duration-200 active:scale-95 max-sm:min-h-11 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 h-9 px-3 text-micro border border-teachpad-cardBorder bg-white text-teachpad-ink shadow-e1 hover:border-blue-200 hover:text-brand-text hover:shadow-e2"
            onClick={onCopy}
            disabled={busy}
            aria-label="نسخ المحتوى"
          >
            <Copy aria-hidden="true" className="h-4 w-4" />
            <span>{toolCopy('نسخ')}</span>
          </button>

          {/* PDF */}
          <button
            type="button"
            className="relative inline-flex items-center justify-center gap-2 overflow-hidden rounded-control font-bold transition-all duration-200 active:scale-95 max-sm:min-h-11 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 h-9 px-3 text-micro border border-teachpad-cardBorder bg-white text-teachpad-ink shadow-e1 hover:border-blue-200 hover:text-brand-text hover:shadow-e2"
            onClick={onPdf}
            disabled={busy}
            aria-label="تنزيل PDF"
          >
            <FileDown aria-hidden="true" className="h-4 w-4" />
            <span>{toolCopy('PDF')}</span>
          </button>

          {/* Share & Publish */}
          <button
            type="button"
            className="relative inline-flex items-center justify-center gap-2 overflow-hidden rounded-control font-bold transition-all duration-200 active:scale-95 max-sm:min-h-11 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 h-9 px-3 text-micro border border-teachpad-cardBorder bg-white text-teachpad-ink shadow-e1 hover:border-blue-200 hover:text-brand-text hover:shadow-e2"
            onClick={onShare}
            disabled={busy}
            aria-label="مشاركة ونشر"
          >
            <Share2 aria-hidden="true" className="h-4 w-4" />
            <span>{toolCopy('مشاركة ونشر')}</span>
          </button>

          {/* Save */}
          <button
            type="button"
            className={`relative inline-flex items-center justify-center gap-2 overflow-hidden rounded-control font-bold transition-all duration-200 active:scale-95 max-sm:min-h-11 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 h-9 px-3 text-micro border border-teachpad-cardBorder bg-white text-teachpad-ink shadow-e1 hover:border-blue-200 hover:text-brand-text hover:shadow-e2 ${isSaved ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : ''}`}
            onClick={onSave}
            disabled={busy}
            aria-label={isSaved ? 'محفوظ' : 'حفظ'}
            aria-pressed={isSaved}
          >
            <Bookmark aria-hidden="true" className="h-4 w-4" />
            <span>{isSaved ? toolCopy('محفوظ') : toolCopy('حفظ')}</span>
          </button>

          {/* Print */}
          <button
            type="button"
            className="relative inline-flex items-center justify-center gap-2 overflow-hidden rounded-control font-bold transition-all duration-200 active:scale-95 max-sm:min-h-11 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 h-9 px-3 text-micro border border-teachpad-cardBorder bg-white text-teachpad-ink shadow-e1 hover:border-blue-200 hover:text-brand-text hover:shadow-e2"
            onClick={onPrint}
            disabled={busy}
            aria-label="طباعة"
          >
            <Printer aria-hidden="true" className="h-4 w-4" />
            <span>{toolCopy('طباعة')}</span>
          </button>

          {/* Duplicate */}
          {onDuplicate && (
            <button
              type="button"
              className="relative inline-flex items-center justify-center gap-2 overflow-hidden rounded-control font-bold transition-all duration-200 active:scale-95 max-sm:min-h-11 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 h-9 px-3 text-micro border border-teachpad-cardBorder bg-white text-teachpad-ink shadow-e1 hover:border-blue-200 hover:text-brand-text hover:shadow-e2"
              onClick={onDuplicate}
              disabled={busy}
              aria-label="إنشاء نسخة"
            >
              <Copy aria-hidden="true" className="h-4 w-4" />
              <span>{toolCopy('إنشاء نسخة')}</span>
            </button>
          )}

          {/* History */}
          {onHistory && (
            <button
              type="button"
              className="relative inline-flex items-center justify-center gap-2 overflow-hidden rounded-control font-bold transition-all duration-200 active:scale-95 max-sm:min-h-11 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 h-9 px-3 text-micro border border-teachpad-cardBorder bg-white text-teachpad-ink shadow-e1 hover:border-blue-200 hover:text-brand-text hover:shadow-e2"
              onClick={onHistory}
              disabled={busy}
              aria-label="سجل المستند"
            >
              <History aria-hidden="true" className="h-4 w-4" />
              <span>{toolCopy('سجل المستند')}</span>
            </button>
          )}

          {/* Clean/Edit toggle */}
          <button
            type="button"
            className="relative inline-flex items-center justify-center gap-2 overflow-hidden rounded-control font-bold transition-all duration-200 active:scale-95 max-sm:min-h-11 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 h-9 px-3 text-micro border border-teachpad-cardBorder bg-white text-teachpad-ink shadow-e1 hover:border-blue-200 hover:text-brand-text hover:shadow-e2"
            onClick={handleToggleClean}
            aria-pressed={clean}
            aria-label={clean ? toolCopy('إظهار أدوات التحرير') : toolCopy('معاينة بدون أدوات تعديل')}
          >
            <Eye aria-hidden="true" className="h-4 w-4" />
            <span>{clean ? toolCopy('إظهار أدوات التحرير') : toolCopy('معاينة بدون أدوات تعديل')}</span>
          </button>
        </div>
      </header>

      {/* Document Content - Print-ready layout */}
      <article className="lesson-plan-print-page min-w-0 bg-white font-sans text-sm leading-relaxed text-slate-800 mx-auto w-full max-w-[760px] rounded-2xl border border-slate-200/80 p-6 sm:p-10 shadow-sm">
        {/* Print styles */}
        <style dangerouslySetInnerHTML={{ __html: `
          @page { size: A4; margin: 12mm; }
          @media print {
            body { background: white !important; }
            .document-result-toolbar { display: none !important; }
            .lesson-plan-print-page { box-shadow: none !important; border: 0 !important; width: 100% !important; max-width: none !important; padding: 0 !important; }
          }
          .lesson-plan-print-page [contenteditable],
          .lesson-plan-print-page [contenteditable]:focus,
          .lesson-plan-print-page [contenteditable]:focus-visible,
          .lesson-plan-print-page [contenteditable]:active,
          .lesson-plan-print-page [role="textbox"]:focus,
          .lesson-plan-print-page [role="textbox"]:focus-visible,
          .lesson-plan-print-page [role="textbox"]:active {
            outline: none !important;
            box-shadow: none !important;
          }
        `}} />

        {/* Document Header */}
        <header className="mb-7 border-b border-slate-100 pb-5 font-sans">
          <h1
            contentEditable={!clean}
            data-tool-action="document_text_edit"
            data-tool-surface="output"
            role="textbox"
            aria-label="عنوان المستند"
            className="min-w-0 rounded-[6px] outline-none focus:outline-none focus:ring-0 focus-visible:outline-none focus-visible:ring-0 transition break-words text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl leading-tight"
            suppressContentEditableWarning
          >
            {title}
          </h1>
          <div className="mt-2.5 flex flex-wrap items-center gap-2 text-xs font-medium text-slate-500">
            <span className="inline-flex items-center rounded bg-slate-100 px-1.5 py-0.5 text-slate-600 font-medium">
              {context.grade}
            </span>
            <span className="text-slate-300 select-none">·</span>
            <span className="text-slate-600 font-medium">{context.subject}</span>
            <span className="text-slate-300 select-none">·</span>
            <span className="text-slate-500">{context.chapter}</span>
            <span className="text-slate-300 select-none">·</span>
            <span className="inline-flex items-center gap-1 text-slate-500">
              <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-clock h-3 w-3 text-slate-400">
                <circle cx="12" cy="12" r="10" />
                <polyline points="12 6 12 12 16 14" />
              </svg>
              {context.duration}
            </span>
          </div>
        </header>

        {/* Lesson Plan Sections */}
        <div className="grid gap-0">
          {sections.map((section, index) => (
            <section
              key={section.id}
              id={`lesson-${section.id}`}
              data-lesson-section={section.id}
              className="relative min-w-0 border-b border-slate-100/90 py-5 last:border-b-0 break-inside-avoid"
            >
              <div className="min-w-0">
                <div className="flex items-baseline justify-between gap-2">
                  <div className="flex items-baseline gap-2">
                    <span className="font-mono text-xs font-semibold tracking-wider text-brand/70 select-none">
                      {String(index + 1).padStart(2, '0')}.
                    </span>
                    <h3
                      contentEditable={!clean}
                      data-tool-action="document_text_edit"
                      data-tool-surface="output"
                      role="textbox"
                      aria-label={`عنوان القسم ${index + 1}`}
                      className="min-w-0 rounded-[6px] outline-none focus:outline-none focus:ring-0 focus-visible:outline-none focus-visible:ring-0 transition text-lg font-bold text-slate-900"
                      suppressContentEditableWarning
                    >
                      {section.title}
                    </h3>
                    {section.minutes && (
                      <span className="text-sm font-medium text-slate-500">
                        — {section.minutes} {toolCopy('دقيقة')}
                      </span>
                    )}
                  </div>
                </div>
                <p
                  contentEditable={!clean}
                  data-tool-action="document_text_edit"
                  data-tool-surface="output"
                  role="textbox"
                  aria-label={`نص القسم ${index + 1}`}
                  className="mt-3 text-base leading-relaxed text-slate-700 whitespace-pre-wrap"
                  suppressContentEditableWarning
                >
                  {section.text}
                </p>
              </div>
            </section>
          ))}
        </div>
      </article>

      {children}
    </div>
  );
}