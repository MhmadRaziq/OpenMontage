import { createElement, useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Clipboard, FileText, Printer } from 'lucide-react';
import { findNode } from './Sections';
import { Source, type SourceMap } from './Source';
import { toolAccentStyle } from '../tool-identities';
import { toolCopy } from './tool-flow-copy';
import './writing-preview.css';

const forms = import.meta.glob<SourceMap>('./tool-flows.json', { eager: true, import: 'default' })['./tool-flows.json'];

const writingLabels: Record<string, string> = {
  'Parent Communication': 'التواصل مع الأهالي',
  'Report-Card Remarks': 'ملاحظات التقارير',
  'Student Feedback': 'التغذية الراجعة للطلبة',
  'Notice & Circular': 'الإعلانات والتعليمات',
  'Rewrite, Simplify & Translate': 'الصياغة والتبسيط',
  'Official Letter & Email': 'المراسلات الرسمية',
  'Subject': 'الموضوع',
  'Tone': 'النبرة',
  'Generate Output': 'إنشاء النص',
  "Class 7B parents, Ayaan's parent": 'مثال: أهالي طلبة الصف السابع',
  'Homework reminder, absence note, fee reminder': 'مثال: تذكير بنشاط العلوم والحياة',
  'Parents of Class 8, all students': 'مثال: أهالي طلبة الصف الثامن',
  'Principal, parent, education officer': 'مثال: مديرة المدرسة أو ولي الأمر',
  'Science notebook, essay, maths assignment': 'مثال: جدول رصد الظل في ساحة المدرسة',
  'Make it shorter for WhatsApp': 'مثال: اختصر تعليمات النشاط للأهالي',
  'WhatsApp, SMS, diary notes and parent emails.': 'تذكير بنشاط أو رسالة قصيرة للأهالي.',
  'PTM notices, circulars and school announcements.': 'إعلانات الأنشطة وتعليمات المدرسة.',
};

const fieldLabels: Record<string, string> = {
  document_type_select: 'الصيغة',
  language_select: 'اللغة',
  tone_select: 'النبرة',
  student_or_group: 'الطالب أو المجموعة',
  purpose: 'الغرض',
  subject: 'الموضوع',
  instructions: 'تعليمات محددة',
  source_text: 'النص المطلوب',
  provided_details: 'التفاصيل المطلوبة',
  audience: 'الجمهور',
  venue: 'المكان',
  recipient: 'المستلم',
  student_name: 'اسم الطالب',
  class_section: 'الصف والشعبة',
  next_step: 'الخطوة التالية',
  work_context: 'العمل أو النشاط',
};

const refinements = ['إعادة الصياغة', 'الاختصار', 'التوسيع', 'تهذيب النبرة', 'صياغة مهنية', 'التبسيط', 'الترجمة', 'تصحيح لغوي', 'إنشاء نسخة أخرى'];
const emptyDocument = { title: '', body: '' };

function writingCopy(value: string) {
  const text = value.trim();
  return writingLabels[text] ? value.replace(text, writingLabels[text]) : toolCopy(value);
}

export function SourceWritingPreview({ back }: { back: () => void }) {
  const [workflow, setWorkflow] = useState('home');
  const [drafts, setDrafts] = useState<Record<string, Record<string, string>>>({});
  const [documents, setDocuments] = useState<Record<string, typeof emptyDocument>>({});
  const [editorOpen, setEditorOpen] = useState(false);
  const [copyStatus, setCopyStatus] = useState('');
  const heading = useRef<HTMLHeadingElement>(null);
  const screen = editorOpen ? 'editor' : workflow;
  const previousScreen = useRef(screen);
  const form = forms['writing:' + workflow];
  const draft = drafts[workflow] ?? {};
  const documentDraft = documents[workflow] ?? emptyDocument;

  useEffect(() => {
    if (previousScreen.current === screen) return;
    previousScreen.current = screen;
    heading.current?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }, [screen]);

  function updateField(key: string, value: string) {
    setDrafts(current => ({ ...current, [workflow]: { ...current[workflow], [key]: value } }));
  }

  function updateDocument(key: keyof typeof emptyDocument, value: string) {
    setCopyStatus('');
    setDocuments(current => ({ ...current, [workflow]: { ...emptyDocument, ...current[workflow], [key]: value } }));
  }

  async function copyDocument() {
    const text = [documentDraft.title, documentDraft.body].filter(value => value.trim()).join('\n\n');
    try {
      await navigator.clipboard.writeText(text);
      setCopyStatus('تم نسخ المستند.');
    } catch {
      setCopyStatus('تعذّر النسخ إلى الحافظة.');
    }
  }

  if (editorOpen) {
    const format = draft.document_type_select ?? findNode(form, node => node.tag === 'option')?.props.value;
    const hasContent = Boolean(documentDraft.title.trim() || documentDraft.body.trim());

    return (
      <div data-source-section="tool-writing" style={toolAccentStyle("writing")} className="tool-flow tool-flow-writing" dir="rtl">
        <section className="writing-document-editor screen-only" aria-labelledby="writing-editor-title">
          <header>
            <FileText aria-hidden="true" size={24} />
            <div>
              <h1 id="writing-editor-title" ref={heading} tabIndex={-1}>محرر المستند</h1>
              {format && <p>{writingCopy(format)}</p>}
            </div>
          </header>
          <p>اكتب المستند مباشرة. تبقى المسودة في هذه الصفحة.</p>
          <div className="writing-editor-actions" role="group" aria-label="إجراءات المستند">
            <button type="button" onClick={() => { setEditorOpen(false); setCopyStatus(''); }}>العودة إلى النموذج</button>
            <button type="button" onClick={() => void copyDocument()} disabled={!hasContent}><Clipboard size={16} aria-hidden="true" /> نسخ المستند</button>
            <button type="button" onClick={() => window.print()} disabled={!hasContent}><Printer size={16} aria-hidden="true" /> طباعة / حفظ PDF</button>
          </div>
          {copyStatus && <p role="status">{copyStatus}</p>}
          <div className="writing-refinements">
            <h2>تحسين النص بالذكاء الاصطناعي</h2>
            <p>أدوات التحسين غير متاحة حاليًا.</p>
            <div className="writing-editor-actions">
              {refinements.map(label => <button key={label} type="button" disabled>{label}</button>)}
            </div>
          </div>
          <div className="writing-editor-paper">
            <label>عنوان المستند<input placeholder="مثال: نشاط رصد الظل" dir="auto" value={documentDraft.title} onChange={event => updateDocument('title', event.target.value)} /></label>
            <label>نص المستند<textarea placeholder="الأهالي الكرام، يُرجى إحضار دفتر وقلم لنشاط رصد الظل." dir="auto" rows={10} value={documentDraft.body} onChange={event => updateDocument('body', event.target.value)} /></label>
          </div>
        </section>
        {hasContent && (
          <article className="print-only print-document writing-print-document">
            {documentDraft.title.trim() && <h1 dir="auto">{documentDraft.title}</h1>}
            <p dir="auto">{documentDraft.body}</p>
          </article>
        )}
      </div>
    );
  }

  return (
    <div data-source-section="tool-writing" style={toolAccentStyle("writing")} className="tool-flow tool-flow-writing screen-only" dir="rtl">
      <p role="status" data-unavailable-reason="TOOL_NOT_IMPLEMENTED" className="mb-3 rounded-card border border-teachpad-cardBorder bg-teachpad-input px-4 py-3 text-sm text-teachpad-muted">
        معاينة نماذج الكتابة؛ الإنشاء غير متاح حاليًا. يمكنك فتح المحرر للكتابة يدويًا.
      </p>
      <Source node={form} translate={writingCopy} render={(node, children, props) => {
        const action = String(node.props['data-tool-action'] ?? '');
        const choice = String(node.props['data-tool-choice'] ?? '');
        if (action === 'back') props.onClick = back;
        if (action === 'workflow_select') props.onClick = () => setWorkflow(choice);
        if (action === 'workflow_back') props.onClick = () => setWorkflow('home');
        if (node.tag === 'h1') Object.assign(props, { ref: heading, tabIndex: -1 });
        if (node.tag === 'form') props.onSubmit = (event: FormEvent) => event.preventDefault();
        if (action === 'generate') {
          return (
            <div className="writing-form-actions" key={props.key}>
              <button className="writing-manual-action" type="button" onClick={() => setEditorOpen(true)}>فتح المحرر اليدوي</button>
              {createElement(node.tag, { ...props, disabled: true, 'data-unavailable-reason': 'TOOL_NOT_IMPLEMENTED' }, ...children())}
            </div>
          );
        }
        if (node.tag === 'option') delete props.selected;
        if (node.tag === 'select') {
          const first = findNode(node, item => item.tag === 'option');
          props['aria-label'] = fieldLabels[action];
          props.value = draft[action] ?? (action === 'language_select' ? 'ar' : first?.props.value ?? '');
          delete props.defaultValue;
          props.onChange = (event: ChangeEvent<HTMLSelectElement>) => updateField(action, event.target.value);
          if (action === 'language_select') return createElement(node.tag, props, <option value="ar">العربية</option>, <option value="en">الإنجليزية</option>);
        }
        if (node.tag === 'input' || node.tag === 'textarea') {
          const key = choice || action;
          props['aria-label'] = fieldLabels[key] ?? writingCopy(String(props.placeholder ?? key));
          if (workflow === 'parent_communication' && key === 'provided_details') {
            props.placeholder = 'مثال: رصد الظل في ساحة المدرسة يوم [اليوم]. يُرجى إحضار دفتر وقلم.';
          }
          props.value = draft[key] ?? '';
          delete props.defaultValue;
          props.onChange = (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => updateField(key, event.target.value);
        }
        return createElement(node.tag, props, ...children());
      }} />
    </div>
  );
}
