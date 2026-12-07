import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Search } from "lucide-react";
import { WorkspaceSearch } from "../components";
import { Icon } from "../components";
import { encodeTeachingPath, type CurriculumCoordinates, type CurriculumRepository } from "../data/teacher-curriculum";
import { useTeacherCurriculum } from "../data/use-teacher-curriculum";
import { useCurriculumSession } from "./auth/CurriculumSession";
import type { TeachingContext } from "../data/teaching-context";
import type { Task } from "../types";
import "./books-library.css";

const title = "كتبي";
const unavailable = "الكتاب غير متوفر حاليا";
const pendingGrounding = "أداة الإنشاء لهذا الدرس قيد التجهيز.";
const api = (id: string, action: string) => `/api/curriculum/books/${encodeURIComponent(id)}/${action}`;

export function queryFor(scope: CurriculumCoordinates) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries({
    grade: scope.gradeId, branch: scope.branchId, specialization: scope.specializationId,
    semester: scope.semester, subject: scope.subjectId, assignment: scope.assignmentId, unit: scope.unitId, lesson: scope.lessonId,
  })) if (value !== undefined && value !== "") params.set(key, String(value));
  const query = params.toString();
  return query ? "?" + query : "";
}

function AuthorizedImage({ url, alt, style, cover = false }: { url: string; alt: string; style?: CSSProperties; cover?: boolean }) {
  const session = useCurriculumSession();
  const [image, setImage] = useState<{ url: string; source?: string; failed?: boolean }>();
  const [retry, setRetry] = useState(0);
  const [near, setNear] = useState(!cover);
  const target = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (near || !target.current) return;
    const observer = new IntersectionObserver(([entry]) => { if (entry.isIntersecting) setNear(true); }, { rootMargin: "160px" });
    observer.observe(target.current);
    return () => observer.disconnect();
  }, [near]);
  useEffect(() => {
    if (!session || !near) return;
    const controller = new AbortController();
    let source: string | undefined;
    setImage(undefined);
    void session.request(url, { signal: controller.signal }).then(async (response) => {
      if (!response.ok) throw Error("Image unavailable");
      const blob = await response.blob();
      if (!controller.signal.aborted) {
        source = URL.createObjectURL(blob);
        setImage({ url, source });
      }
    }).catch(() => { if (!controller.signal.aborted) setImage({ url, failed: true }); });
    return () => { controller.abort(); if (source) URL.revokeObjectURL(source); };
  }, [session, url, retry, near]);
  const current = image?.url === url ? image : undefined;
  if (cover) return <span ref={target} className="library-cover">
    {current?.source ? <img alt="" src={current.source} /> : <Icon name="book" />}
  </span>;
  if (current?.failed) return <p dir="rtl" role="alert">تعذر عرض الصفحة. <button onClick={() => setRetry((value) => value + 1)}>حاول مرة أخرى</button></p>;
  return current?.source ? <img alt={alt} src={current.source} style={style} /> : <p role="status">جار تحميل الصفحة...</p>;
}

const Cover = ({ id }: { id: string }) => <AuthorizedImage url={api(id, "cover")} alt="" cover />;
type Details = {
  pageCount: number;
  units: { id: string; title: string; lessons: { id: string; title: string; page?: number; groundingReady: boolean }[] }[];
};
type Start = (scope: TeachingContext, task: Task) => void;
const createActions = [
  ["worksheet", "إنشاء ورقة عمل", "worksheet"],
  ["exam", "إنشاء اختبار", "checklist"],
  ["lesson_plan", "تحضير درس", "plan"],
] as const;

function Reader({ id, pageCount, number, change }: {
  id: string; pageCount: number; number: number; change: (page: number) => void;
}) {
  const [zoom, setZoom] = useState(100);
  const [pageInput, setPageInput] = useState(String(number));
  useEffect(() => { setPageInput(String(number)); }, [number]);
  return <section className="panel library-reader" aria-label="قارئ الكتاب">
    <div className="library-reader-toolbar">
      <button type="button" disabled={number <= 1} onClick={() => change(number - 1)}>الصفحة السابقة</button>
      <form onSubmit={(event) => {
        event.preventDefault();
        const value = Number(pageInput);
        if (Number.isInteger(value) && value >= 1 && value <= pageCount) change(value);
        else setPageInput(String(number));
      }}>
        <label>الصفحة <input type="number" min="1" max={pageCount} value={pageInput} dir="ltr"
          onChange={(event) => setPageInput(event.target.value)} /></label>
        <span> / {pageCount} </span><button type="submit">انتقال</button>
      </form>
      <button type="button" disabled={number >= pageCount} onClick={() => change(number + 1)}>الصفحة التالية</button>
      <button type="button" aria-label="تصغير" disabled={zoom <= 60} onClick={() => setZoom(zoom - 20)}>−</button>
      <button type="button" onClick={() => setZoom(100)}>ملاءمة العرض</button>
      <button type="button" aria-label="تكبير" disabled={zoom >= 200} onClick={() => setZoom(zoom + 20)}>+</button>
    </div>
    <div className="library-document" dir="ltr">
      <AuthorizedImage key={number} url={api(id, `page?number=${number}`)} alt={`صفحة الكتاب ${number}`}
        style={{ width: `${zoom}%` }} />
    </div>
  </section>;
}

function BookDetails({ id, scope, start }: {
  id: string; scope: CurriculumCoordinates; start: Start;
}) {
  const session = useCurriculumSession();
  const { repository, error } = useTeacherCurriculum();
  const book = repository?.getTeacherBook(id, scope);
  const [metadata, setMetadata] = useState<Details | null>();
  const [number, setNumber] = useState(() => Number(new URLSearchParams(location.search).get("page")) || 0);
  const [message, setMessage] = useState("");
  const reader = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!book || !session) return;
    const controller = new AbortController();
    void session.request(api(id, "details"), { signal: controller.signal }).then(async (response) => {
      const value = response.ok ? await response.json() as Details : null;
      if (!controller.signal.aborted) setMetadata(value);
    }).catch(() => {
        if (!controller.signal.aborted) setMetadata(null);
      });
    return () => controller.abort();
  }, [id, book?.id, session]);
  function open(page: number) {
    setNumber(page);
    const url = new URL(location.href);
    if (page) url.searchParams.set("page", String(page));
    else url.searchParams.delete("page");
    history.replaceState(null, "", url.pathname + url.search);
    if (page) requestAnimationFrame(() => reader.current?.scrollIntoView({ block: "start" }));
  }

  if (!repository && !error) return <ShelfLoading />;
  if (!book) return <section className="shelf-empty panel"><h1>{unavailable}</h1><a href="/app/books">العودة إلى الكتب</a></section>;
  const page = metadata && Number.isInteger(number) && number > 0 ? Math.min(number, metadata.pageCount) : 0;
  return <div className="library library-book-page">
    {repository?.localDemo && <p className="muted">{repository.localDemo.notice}</p>}
    <nav className="shelf-breadcrumb" aria-label="مسار الكتاب">
      <a href="/app/books">{title}</a><Icon name="arrow" /><span aria-current="page">{book.book.title}</span>
    </nav>
    <section className="library-details">
      <Cover id={id} />
      <div className="shelf-book-summary">
        <span className="shelf-period">{periodLabel(book)}</span>
        <h1>{book.book.title}</h1>
        <p className="muted">{caption(book)}{metadata && <> · {metadata.pageCount} صفحة</>}</p>
        {metadata === undefined && <p role="status">جار تحميل بيانات الكتاب...</p>}
        {metadata === null && <p role="status">{unavailable}</p>}
        {metadata && <button type="button" className="shelf-action shelf-action-reading" onClick={() => open(page ? 0 : 1)}>
          <Icon name="book" />{page ? "إغلاق القارئ" : "فتح الكتاب"}
        </button>}
      </div>
      <ShelfArtwork />
    </section>
    {page > 0 && metadata && <div ref={reader}><Reader id={id} pageCount={metadata.pageCount} number={page} change={open} /></div>}
    {!!metadata?.units.length && <section className="library-outline" aria-labelledby="shelf-outline-title">
      <header className="shelf-outline-heading"><h2 id="shelf-outline-title">الوحدات والدروس</h2><span>{metadata.units.length} وحدات</span></header>
      {metadata.units.map((unit, index) => <details className="library-unit" name="book-units" key={unit.id} open={index === 0 ? true : undefined}>
        <summary><span className="shelf-unit-number" aria-hidden="true">{index + 1}</span><strong>{unit.title}</strong>
          <small>{unit.lessons.length} دروس</small><Icon name="chevron" /></summary>
        <ol>{unit.lessons.map((lesson, lessonIndex) => <li key={lesson.id}>
          <div className="library-lesson">
            <span className="shelf-lesson-title"><span aria-hidden="true">{lessonIndex + 1}</span>{lesson.title}</span>
            {lesson.page && <button type="button" className="shelf-action shelf-action-outline shelf-read-lesson" onClick={() => open(lesson.page!)}>
              <Icon name="book" /> فتح في الكتاب
            </button>}
          </div>
          <details className="library-create" name="lesson-actions">
            <summary><Icon name="spark" /> إنشاء <Icon name="chevron" /></summary>
            <div className="shelf-create-actions">{createActions.map(([task, label, icon]) => <button type="button" key={task}
              className="shelf-action shelf-action-tool" data-task={task} onClick={() => {
              if (!lesson.groundingReady) { setMessage(lesson.id); return; }
              start({ ...book.coordinates, teacherScopeId: encodeTeachingPath(book.coordinates), assignmentId: id,
                bookEditionId: book.book.id, unitId: unit.id, lessonId: lesson.id }, task);
            }}><span className="shelf-tool-icon"><Icon name={icon} /></span>{label}</button>)}</div>
            {message === lesson.id && <p role="status">{pendingGrounding}</p>}
          </details>
        </li>)}</ol>
      </details>)}
    </section>}
  </div>;
}

type Book = ReturnType<CurriculumRepository["listTeacherBooks"]>[number];
type Path = NonNullable<ReturnType<CurriculumRepository["teachingPath"]>>;
function scopeId(path: Path) {
  return JSON.stringify([path.coordinates.gradeId, path.coordinates.branchId, path.coordinates.specializationId]);
}
function periodLabel(book: Book) {
  return book.annual ? "سنوي" : book.path.at(-2) ?? "";
}
function caption(book: Book) {
  return book.path.slice(0, -2).join(" · ");
}
function termKey(book: Book) { return book.annual ? "annual" : String(book.coordinates.semester); }
function ShelfArtwork() {
  return <span className="shelf-illustration" aria-hidden="true">
    <span className="shelf-folio-paper" />
    <span className="shelf-folio-notebook"><Icon name="book" /></span>
    <span className="shelf-folio-pencil" />
  </span>;
}
function ShelfHeading() {
  return <header className="shelf-heading">
    <h1 aria-label={title}>الكتب<span>والمناهج</span></h1>
    <ShelfArtwork />
  </header>;
}
function ShelfLoading() {
  return <section className="library" aria-busy="true"><ShelfHeading /><p role="status" className="muted">جار تحميل كتبي...</p>
    <div className="library-grid" aria-hidden="true"><div className="shelf-placeholder" /><div className="shelf-placeholder" /></div>
  </section>;
}
function booksFor(repository: CurriculumRepository, paths: Path[]) {
  return [...new Map(paths.flatMap(({ coordinates }) => repository.listTeacherBooks(coordinates)).map((book) => [book.id, book])).values()];
}
function BookCards({ books }: { books: Book[] }) {
  return <ul className="library-grid">{books.map((item) => <li key={item.id}>
    <a className="library-card" href={"/app/books/" + encodeURIComponent(item.id) + queryFor(item.coordinates)}>
      <Cover id={item.id} />
      <div className="shelf-card-caption">
        <span className="shelf-period">{periodLabel(item)}</span>
        <strong>{item.book.title}</strong>
        <small>{caption(item)}</small>
        <span className="library-card-action" aria-hidden="true"><Icon name="arrow" /></span>
      </div>
    </a>
  </li>)}</ul>;
}

export function MyBooksHome({ open }: { open: () => void }) {
  const { repository, paths } = useTeacherCurriculum();
  const books = repository && paths ? booksFor(repository, paths).slice(0, 4) : [];
  return <section className="library-home" aria-label={title}>
    <div className="section-heading"><h2>{title}</h2><button className="text-button" onClick={open}>عرض كل كتبي</button></div>
    {books.length > 0 ? <BookCards books={books} /> : <p className="muted">تظهر هنا الكتب المرتبطة بموادك الدراسية.</p>}
  </section>;
}

export function BooksLibrary({ selection, start, settings }: {
  selection: CurriculumCoordinates; start: Start; settings: () => void;
}) {
  const session = useCurriculumSession();
  const { repository, error, paths } = useTeacherCurriculum();
  const [scope, chooseScope] = useState("");
  const [savingScope, setSavingScope] = useState(false);
  const [scopeError, setScopeError] = useState(false);
  const [subject, chooseSubject] = useState("");
  const [query, setQuery] = useState("");
  const [period, setPeriod] = useState("");
  const id = /^\/(?:app\/)?books\/([a-zA-Z0-9-]+)\/?$/.exec(location.pathname)?.[1];
  if (id) return <BookDetails key={id} id={id} scope={selection} start={start} />;
  if (error) return <p role="alert">تعذر تحميل كتبي.</p>;
  if (!repository || !paths) return <ShelfLoading />;

  const groups = [...new Map(paths.map((path) => {
    const { grade, branch, specialization } = repository.resolve(path.coordinates);
    const label = [grade?.labelAr, branch?.key === "general" ? undefined : branch?.labelAr, specialization?.labelAr].filter(Boolean).join(" · ");
    return [scopeId(path), label] as const;
  })).entries()];
  const storageKey = "teacher-last-books-scope:" + session?.teacherId;
  const remembered = session?.saveActiveScope ? session.activeScope : localStorage.getItem(storageKey);
  const active = groups.some(([key]) => key === scope) ? scope : groups.find(([key]) => key === remembered)?.[0] ?? groups[0]?.[0];
  const currentPaths = paths.filter((path) => scopeId(path) === active);
  const subjects = currentPaths.flatMap(({ coordinates }) => {
    const subject = repository.getTeachingSubjects(coordinates.gradeId, coordinates.branchId, coordinates.specializationId)
      .find((item) => item.id === coordinates.subjectId);
    return subject ? [subject] : [];
  });
  // Filter resolved teacher books: the repository can expand a semester-free path to all subjects.
  const books = booksFor(repository, currentPaths).filter((book) => !subject || book.coordinates.subjectId === subject);
  const search = query.trim() ? repository.searchTeacherBooks(query) : null;
  const availableBooks = search ?? books;
  const periods = [...new Map(availableBooks.map((book) => [termKey(book), periodLabel(book)] as const))];
  const visiblePeriod = periods.some(([key]) => key === period) ? period : "";
  const matches = availableBooks.filter((book) => !visiblePeriod || termKey(book) === visiblePeriod)
    .sort((first, second) => termKey(first).localeCompare(termKey(second)));
  return <section className="library" aria-label={title}>
    <ShelfHeading />
    {paths.length === 0 ? <div className="shelf-empty panel">
      <span className="shelf-empty-icon"><Icon name="book" /></span><h2>لنجهز كتبك أولا</h2>
      <p>حدد الصفوف والمواد التي تدرسها لعرض كتبك مباشرة.</p>
      <button className="shelf-action shelf-action-reading" onClick={settings}>إعداد موادي</button>
    </div> : <>
      <div className="shelf-controls">
        <WorkspaceSearch label="البحث في كتبي" placeholder="ابحث بعنوان الكتاب أو المادة" value={query}
          change={(value) => { setQuery(value); setPeriod(""); }} />
        <div className="shelf-filter-row">
          {groups.length > 1 && <label className="shelf-scope"><span className="sr-only">صفوفي</span>
            <select value={active} disabled={savingScope} onChange={async (event) => {
              const next = event.target.value;
              setScopeError(false);
              chooseScope(next); chooseSubject(""); setQuery(""); setPeriod("");
              if (!session?.saveActiveScope) localStorage.setItem(storageKey, next);
              else {
                setSavingScope(true);
                try { await session.saveActiveScope(next); }
                catch { chooseScope(remembered ?? ""); setScopeError(true); }
                finally { setSavingScope(false); }
              }
            }}>{groups.map(([key, label]) => <option value={key} key={key}>{label}</option>)}</select>
          </label>}
          {!search && subjects.length > 1 && <div className="shelf-chips" role="group" aria-label="موادي">
            {[{ id: "", label: "كل المواد" }, ...subjects].map((item) =>
              <button type="button" key={item.id} aria-pressed={subject === item.id} onClick={() => {
                chooseSubject(item.id); setPeriod("");
              }}>{item.label}</button>)}
          </div>}
          {periods.length > 1 && <div className="shelf-chips" role="group" aria-label="الفصل الدراسي">
            {[["", "كل الفصول"], ...periods].map(([key, label]) =>
              <button type="button" key={key} aria-pressed={visiblePeriod === key} onClick={() => setPeriod(key)}>{label}</button>)}
          </div>}
          <span className="shelf-count" aria-live="polite">{matches.length} {matches.length === 1 ? "كتاب" : "كتب"}</span>
        </div>
        {scopeError && <p role="alert">تعذر حفظ الصف النشط.</p>}
      </div>
      {matches.length ? <BookCards books={matches} /> : <div className="shelf-empty panel" role="status">
        <span className="shelf-empty-icon"><Search aria-hidden="true" size={23} /></span>
        <h2>{search ? "لا توجد نتائج مطابقة." : "لا توجد كتب متاحة لموادك حاليا."}</h2>
      </div>}
    </>}
  </section>;
}
