import { BookCover } from "./BookCover";
import type { IconName } from "../icons";
import { useState } from "react";
import { catalog, curriculum, lessonPageReferences } from "../data/curriculum";
import { curriculumFixtureMode } from "../data/current-curriculum";
import { useTeacherCurriculum } from "../data/use-teacher-curriculum";
import { BooksLibrary } from "./BooksLibrary";
import type { CurriculumCoordinates } from "../data/teacher-curriculum";
import { Icon } from "../components";
import type { Selection, Task } from "../types";
import { cards } from "./Shell";
import type { FutureTool } from "./Shell";

export function Books({ start, selection, startGrounded, settings }: { start: (selection: Selection, task: Task) => void;
  startGrounded: (selection: CurriculumCoordinates, task: Task) => void;
  selection: CurriculumCoordinates; settings: () => void }) {
  if (curriculumFixtureMode) return <DemoBooks start={start} />;
  return <BooksLibrary selection={selection} start={startGrounded} settings={settings} />;
}

function DemoBooks({
  start,
}: {
  start: (selection: Selection, task: Task) => void;
}) {
  const [gradeId, setGrade] = useState("");
  const [subjectId, setSubject] = useState("");
  const [semesterId, setSemester] = useState("");
  const [bookId, setBook] = useState("");
  const [unitId, setUnit] = useState("");
  const [lessonId, setLesson] = useState("");
  const grade = curriculum.find((item) => item.id === gradeId);
  const subject = grade?.subjects.find((item) => item.id === subjectId);
  const semester = subject?.semesters.find((item) => item.id === semesterId);
  const book = semester?.books.find((entry) => entry.id === bookId);
  const units = semester?.units.filter((item) => item.bookEditionId === bookId);
  const unit = units?.find((item) => item.id === unitId);
  const lesson = unit?.lessons.find((item) => item.id === lessonId);
  const pageReferences = lesson ? lessonPageReferences(lesson.id) : [];
  return (
    <>
      <PageIntro
        icon="book"
        title="الكتب والمناهج"
        description="استعرض الكتب التجريبية وانتقل من درس إلى أداة مباشرة."
      />
      <div className="panel portal-filters">
        <label>
          الصف
          <select
            value={gradeId}
            onChange={(e) => {
              setGrade(e.target.value);
              setSubject("");
              setSemester("");
              setBook("");
              setUnit("");
              setLesson("");
            }}
          >
            <option value="">اختر الصف</option>
            {curriculum.map((g) => (
              <option value={g.id} key={g.id}>
                {g.label}
              </option>
            ))}
          </select>
        </label>
        <label>
          المادة
          <select
            disabled={!grade}
            value={subjectId}
            onChange={(e) => {
              setSubject(e.target.value);
              setSemester("");
              setBook("");
              setUnit("");
              setLesson("");
            }}
          >
            <option value="">اختر المادة</option>
            {grade?.subjects.map((s) => (
              <option value={s.id} key={s.id}>
                {s.label}
              </option>
            ))}
          </select>
        </label>
        <label>
          الفصل الدراسي
          <select
            disabled={!subject}
            value={semesterId}
            onChange={(e) => {
              setSemester(e.target.value);
              setBook("");
              setUnit("");
              setLesson("");
            }}
          >
            <option value="">اختر الفصل</option>
            {subject?.semesters.map((s) => (
              <option value={s.id} key={s.id}>
                {s.label}
              </option>
            ))}
          </select>
        </label>
      </div>
      {!semester && (
        <div className="panel empty">
          <span className="empty-glyph"><Icon name="book" /></span>
          <h2>اختر الصف والمادة والفصل</h2>
          <p>ستظهر الكتب المتاحة لهذا الاختيار هنا.</p>
        </div>
      )}
      {semester?.books.map((edition) => (
        <button
          key={edition.id}
          className={`book-card cover-${subjectId}`}
          onClick={() => {
            setBook(bookId === edition.id ? "" : edition.id);
            setUnit("");
            setLesson("");
          }}
          aria-expanded={bookId === edition.id}
        >
          <BookCover subject={subjectId} label={subject?.label ?? ""} grade={catalog.grades.find((entry) => entry.id === gradeId)?.number} />
          <span>
            <strong>{edition.titleAr}</strong>
            <small>
              {grade?.label} · {semester.label}
            </small>
            <small>{edition.editionLabel}{edition.synthetic ? " · محتوى تجريبي" : ""}</small>
            <small>{semester.units.filter((unit) => unit.bookEditionId === edition.id).length} وحدات</small>
          </span>
          <span className="book-caret"><Icon name="chevron" /></span>
        </button>
      ))}
      {book && (
        <section className="panel">
          <h2>وحدات {book.titleAr}</h2>
          <div className="choices">
            {units?.map((u) => (
              <button
                key={u.id}
                aria-pressed={unitId === u.id}
                className={unitId === u.id ? "selected" : ""}
                onClick={() => {
                  setUnit(u.id);
                  setLesson("");
                }}
              >
                {u.label}
              </button>
            ))}
          </div>
          {unit && (
            <>
              <h3>دروس الوحدة</h3>
              <div className="book-lessons">
                {unit.lessons.map((l, index) => (
                  <button
                    key={l.id}
                    className={l.id === lessonId ? "selected" : ""}
                    aria-pressed={l.id === lessonId}
                    onClick={() => setLesson(l.id)}
                  >
                    <span className="lesson-number" aria-hidden="true">{String(index + 1).padStart(2, "0")}</span>
                    <span>{l.label}</span>
                    <Icon name={l.id === lessonId ? "check" : "arrow"} />
                  </button>
                ))}
              </div>
            </>
          )}
          {lesson && (
            <div className="source-note library-source">
              <div>
                <strong>{lesson.label}</strong>
                <p>
                  {lesson.sourceLabel} · {lesson.bookEdition}
                </p>
                <small>
                  {pageReferences.length ? pageReferences.join(" · ") : "يتوفر عنوان الدرس في الفهرس."}
                </small>
                <div className="actions">
                  {(["worksheet", "exam", "lesson_plan"] as const).map((t) => (
                    <button
                      key={t}
                      className={t === "worksheet" ? "primary" : ""}
                      onClick={() =>
                        start(
                          { gradeId, subjectId, semesterId, unitId, lessonId },
                          t,
                        )
                      }
                    >
                      {t === "lesson_plan"
                        ? "تحضير الدرس"
                        : `إنشاء ${cards[t].title}`}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </section>
      )}

    </>
  );
}

export function PageIntro({
  icon,
  title,
  description,
}: {
  icon: IconName;
  title: string;
  description: string;
}) {
  return (
    <div className="portal-heading">
      <span className="page-symbol">
        <Icon name={icon} />
      </span>
      <div>
        <h1>{title}</h1>
        <p className="muted">{description}</p>
      </div>
    </div>
  );
}
const lessons = !curriculumFixtureMode ? [] : curriculum.flatMap((g) =>
  g.subjects.flatMap((s) =>
    s.semesters.flatMap((term) =>
      term.units.flatMap((u) =>
        u.lessons.map((lesson) => ({
          ...lesson,
          context: g.label + " · " + s.label,
        })),
      ),
    ),
  ),
);
function ContextPicker() {
  const { repository } = useTeacherCurriculum(!curriculumFixtureMode);
  const options = curriculumFixtureMode ? lessons : repository?.lessonOptions() ?? [];
  return (
    <label>
      اختيار درس من المنهاج
      <select defaultValue="">
        <option value="">اختر الدرس</option>
        {options.map((l) => (
          <option key={l.id} value={l.id}>
            {l.context} · {l.label}
          </option>
        ))}
      </select>
    </label>
  );
}
export function Assistant() {
  const [prompt, setPrompt] = useState("");
  const [reply, setReply] = useState(false);
  return (
    <section className="assistant panel">
      <span className="page-symbol">
        <Icon name="spark" />
      </span>
      <h1>كيف أستطيع مساعدتك؟</h1>
      <p className="muted">المساعد الذكي · معاينة تجريبية</p>
      <div className="choices">
        {["شرح مفهوم", "أفكار للدرس", "تبسيط موضوع", "اقتراح نشاط"].map(
          (text) => (
            <button
              key={text}
              onClick={() => {
                setPrompt(text);
                setReply(false);
              }}
            >
              {text}
            </button>
          ),
        )}
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          setReply(true);
        }}
      >
        <ContextPicker />
        <label>
          سؤالك
          <textarea
            value={prompt}
            onChange={(e) => {
              setPrompt(e.target.value);
              setReply(false);
            }}
            placeholder="اكتب ما تحتاجه للتحضير"
          />
        </label>
        <button className="primary" disabled={!prompt.trim()}>
          إرسال
        </button>
      </form>
      {reply && (
        <p className="notice" role="status">
          المساعد الذكي سيكون متاحاً في المرحلة القادمة.
        </p>
      )}
    </section>
  );
}
export function FutureToolPage({
  tool,
  back,
}: {
  tool: FutureTool;
  back: () => void;
}) {
  const [writing, setWriting] = useState("رسالة لولي الأمر");
  return (
    <>
      <button className="back" onClick={back}>
        العودة إلى أدوات المعلم
      </button>
      <PageIntro
        title={cards[tool].title}
        description={cards[tool].desc}
        icon={cards[tool].icon}
      />
      <section className="panel fixture-form">
        {tool === "writing" ? (
          <>
            <h2>نوع النص</h2>
            <div className="choices">
              {[
                "رسالة لولي الأمر",
                "إعلان",
                "ملاحظة للطالب",
                "رسالة رسمية",
              ].map((item) => (
                <button
                  key={item}
                  aria-pressed={item === writing}
                  className={item === writing ? "selected" : ""}
                  onClick={() => setWriting(item)}
                >
                  {item}
                </button>
              ))}
            </div>
            <label>
              ملاحظات للكتابة
              <textarea placeholder="موضوع الرسالة أو الهدف منها" />
            </label>
          </>
        ) : (
          <ContextPicker />
        )}
        {tool === "presentation" && (
          <>
            <label>
              عدد الشرائح
              <input type="number" defaultValue={8} min={3} max={24} />
            </label>
            <label>
              نوع العرض
              <select>
                <option>شرح درس</option>
                <option>مراجعة</option>
                <option>مناقشة صفية</option>
              </select>
            </label>
          </>
        )}
        {tool === "notes" && (
          <label>
            مستوى التفصيل
            <select>
              <option>متوسط</option>
              <option>قصير</option>
              <option>مفصل</option>
            </select>
          </label>
        )}
        {tool === "activity" && (
          <>
            <label>
              مدة النشاط بالدقائق
              <input type="number" defaultValue={15} min={5} max={60} />
            </label>
            <label>
              طريقة العمل
              <select>
                <option>مجموعات</option>
                <option>فردي</option>
              </select>
            </label>
          </>
        )}
        <p className="notice">
          هذه معاينة للإعدادات. الإنشاء سيكون متاحاً قريباً.
        </p>
        <button className="primary" disabled>
          الإنشاء سيكون متاحاً قريباً
        </button>
      </section>
    </>
  );
}
export function Billing({
  remaining,
  subscribe,
}: {
  remaining: number;
  subscribe: () => void;
}) {
  return (
    <>
      <PageIntro
        title="الاشتراك"
        description="راجع رصيد التجربة والخطة المقترحة للمعلمين."
        icon="card"
      />
      <div className="plans-grid">
        <section className="panel">
          <h2>التجربة المجانية</h2>
          <div className="price">
            0 <small>₪</small>
          </div>
          <p>متبقي {remaining} عمليات</p>
          <progress value={remaining} max="10" aria-label="رصيد التجربة" />
          <ul>
            <li>10 عمليات إنشاء للتجربة</li>
            <li>الوصول إلى المناهج</li>
            <li>حفظ الأعمال السابقة</li>
          </ul>
        </section>
        <section className="panel plan-highlight">
          <span className="demo-badge">سعر تجريبي</span>
          <h2>خطة المعلم</h2>
          <div className="price">
            15 <small>₪ / شهر</small>
          </div>
          <ul>
            <li>عمليات إنشاء شهرية</li>
            <li>أدوات المعلم الأساسية</li>
            <li>حفظ الأعمال والطباعة بصيغة PDF</li>
          </ul>
          <button className="primary" onClick={subscribe}>
            الاشتراك
          </button>
        </section>
      </div>
    </>
  );
}
