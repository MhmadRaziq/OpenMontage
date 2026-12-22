import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Bookmark, ChevronLeft, ChevronRight, FileDown, Pencil, Play, Share2 } from 'lucide-react';
import { toolAccentStyle } from '../tool-identities';
import { Modal } from '../../components';
import './presentation-result-preview.css';

const deckTitle = 'مقارنة الكسور';
const sampleSlides = [
  { title: 'مقارنة الكسور', text: 'في مثال تدريبي، ملأنا صندوقًا من صندوقَي زيتون متساويين.\nما الكسر الذي يمثّل الصناديق الممتلئة؟', note: 'مثّل الصندوقين ببطاقتين متساويتين، وظلّل بطاقة واحدة.', parts: 2, shaded: 1 },
  { title: 'قراءة الكسر', text: 'امتلأت ثلاثة صناديق زيتون من أربعة.\nالمقام عدد الصناديق، والبسط عدد الممتلئة.', note: 'أشر إلى خانات الصناديق الممتلئة، ثم اطلب قراءة الكسر.', parts: 4, shaded: 3 },
  { title: 'مقامات متساوية', text: 'امتلأ صندوق واحد من أربعة في مجموعة أخرى.\nأي المجموعتين ملأت حصة أكبر من صناديقها؟', note: 'قارن التمثيل مع الشريحة السابقة، واطلب تفسير الفرق.', parts: 4, shaded: 1 },
  { title: 'أشكال مختلفة وقيمة واحدة', text: 'امتلأ صندوقان من أربعة.\nالصندوقان يمثّلان نصف الصناديق.', note: 'قارن نصف الصناديق في هذه الشريحة بالنصف في الشريحة الأولى.', parts: 4, shaded: 2 },
  { title: 'نشاط صفي', text: 'مثّل ستة صناديق زيتون متساوية.\nظلّل أربعة صناديق ثم اكتب الكسر.', note: 'اطلب تفسير اختيار البسط والمقام قبل مقارنة الإجابات.', parts: 6, shaded: 4 },
  { title: 'تحقق من فهمك', text: 'أيهما أكبر، صندوق من ثلاثة أم صندوقان من ثلاثة؟\nاشرح إجابتك بالرسم.', note: 'استخدم الإجابة كتذكرة خروج قصيرة.', parts: 3, shaded: 2 },
];

function FractionStrip({ parts, shaded }: { parts: number; shaded: number }) {
  return (
    <span className="presentation-fraction" aria-hidden="true">
      {Array.from({ length: parts }, (_, index) => <span key={index} data-filled={index < shaded || undefined} />)}
    </span>
  );
}

export function PresentationResultPreview({ back }: { back: () => void }) {
  const [slides, setSlides] = useState(sampleSlides);
  const [selected, setSelected] = useState(0);
  const [editing, setEditing] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const slide = slides[selected];

  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }, []);

  function update(field: 'title' | 'text' | 'note', value: string) {
    setSlides(current => current.map((item, index) => index === selected ? { ...item, [field]: value } : item));
  }

  return (
    <section className="presentation-result-preview" style={toolAccentStyle("presentation")} dir="rtl" aria-labelledby="presentation-preview-title">
      <header className="presentation-preview-header">
        <div>
          <button type="button" className="presentation-preview-back" onClick={back}><ArrowLeft size={16} aria-hidden="true" /> عودة إلى الإعدادات</button>
          <h1 id="presentation-preview-title" ref={heading} tabIndex={-1}>{deckTitle}</h1>
          <p>عرض تدريبي ببيانات افتراضية. التعديلات مؤقتة، والإنشاء والحفظ والتصدير غير متاحة.</p>
        </div>
        <div className="presentation-preview-actions" role="group" aria-label="إجراءات العرض">
          <button type="button" disabled><Bookmark size={16} aria-hidden="true" /> حفظ</button>
          <button type="button" onClick={() => setShareOpen(true)}><Share2 size={16} aria-hidden="true" /> مشاركة ونشر</button>
          <button type="button" disabled><Play size={16} aria-hidden="true" /> تقديم</button>
          <button type="button" disabled><FileDown size={16} aria-hidden="true" /> PowerPoint</button>
          <button type="button" disabled><FileDown size={16} aria-hidden="true" /> PDF</button>
        </div>
      </header>

      <div className="presentation-preview-layout">
        <div className="presentation-preview-viewer">
          <article className="presentation-preview-slide" aria-label={`الشريحة ${selected + 1} من ${slides.length}`}>
            <div className="presentation-slide-copy">
              {editing ? (
                <>
                  <label>عنوان الشريحة<textarea rows={2} value={slide.title} onChange={event => update('title', event.target.value)} /></label>
                  <label>محتوى الشريحة<textarea rows={4} value={slide.text} onChange={event => update('text', event.target.value)} /></label>
                </>
              ) : (
                <>
                  <h2>{slide.title.trim() || `الشريحة ${selected + 1}`}</h2>
                  <ul>{slide.text.split('\n').map((line, index) => line.trim() && <li key={index}>{line}</li>)}</ul>
                </>
              )}
            </div>
            <div className="presentation-slide-illustration">
              <strong dir="ltr">{slide.shaded} / {slide.parts}</strong>
              <FractionStrip parts={slide.parts} shaded={slide.shaded} />
            </div>
          </article>

          <div className="presentation-slide-controls" role="group" aria-label="التنقل والتحرير">
            <button type="button" aria-label="الشريحة السابقة" disabled={selected === 0} onClick={() => setSelected(selected - 1)}><ChevronRight size={18} aria-hidden="true" /></button>
            <span role="status" aria-live="polite">{selected + 1} من {slides.length}</span>
            <button type="button" aria-label="الشريحة التالية" disabled={selected === slides.length - 1} onClick={() => setSelected(selected + 1)}><ChevronLeft size={18} aria-hidden="true" /></button>
            <button type="button" aria-pressed={editing} onClick={() => setEditing(!editing)}><Pencil size={16} aria-hidden="true" /> {editing ? 'إنهاء التحرير' : 'تعديل الشريحة'}</button>
          </div>

          <section className="presentation-speaker-notes" aria-labelledby="presentation-notes-title">
            <h2 id="presentation-notes-title">ملاحظات المعلم</h2>
            {editing ? (
              <textarea aria-labelledby="presentation-notes-title" rows={3} value={slide.note} onChange={event => update('note', event.target.value)} />
            ) : <p>{slide.note}</p>}
            <details>
              <summary>إرشادات للعرض</summary>
              <p>تمثّل كل خانة صندوقًا. اطلب تبرير المقارنة بالرسم قبل كتابة العلاقة بين الكسرين.</p>
            </details>
          </section>
        </div>

        <nav className="presentation-preview-slides" aria-label="شرائح العرض">
          <h2>الشرائح <span>{slides.length}</span></h2>
          <ol>
            {slides.map((item, index) => (
              <li key={index}>
                <button type="button" aria-current={selected === index ? 'true' : undefined} onClick={() => setSelected(index)}>
                  <FractionStrip parts={item.parts} shaded={item.shaded} />
                  <span><strong>{index + 1}. {item.title.trim() || 'شريحة بلا عنوان'}</strong><small>{item.text.split('\n')[0]}</small></span>
                </button>
              </li>
            ))}
          </ol>
        </nav>
      </div>

      {shareOpen && (
        <Modal className="presentation-preview-dialog" close={() => setShareOpen(false)} closeLabel="إغلاق">
          <h2 id="dialog-title">مشاركة العرض ونشره</h2>
          <p>{deckTitle}</p>
          <p>النشر وإنشاء رابط مشاركة غير متاحَين في المعاينة.</p>
          <button type="button" disabled>نشر العرض وإنشاء رابط</button>
        </Modal>
      )}
    </section>
  );
}
