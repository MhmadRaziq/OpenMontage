import {Source} from "./extracted-app/Source";
import {SourceBooks,sourceBookCard,sourceBookGrid} from "./extracted-app/Books";
import {SectionFrame,SectionHeader,nodes} from "./extracted-app/Sections";
import { createElement, useEffect, useRef, useState, type CSSProperties } from "react";
import { Search } from "lucide-react";
import {BookSourceProvider,SourceReaderModal} from "./extracted-app/BookSourceRuntime";
import {bookChapters,bookTool,type BookDetailsData} from "./extracted-app/book-flow";
import {OriginalBookDetails,OriginalBookReader} from "./extracted-app/original-books.js";
import "./extracted-app/books-localization.css";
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

function AuthorizedImage({ url, alt, style, className, cover = false, thumbnail = false }: { url: string; alt: string; style?: CSSProperties; className?:string; cover?: boolean; thumbnail?:boolean }) {
  const session = useCurriculumSession();
  const [image, setImage] = useState<{ url: string; source?: string; failed?: boolean; missing?:boolean }>();
  const [retry, setRetry] = useState(0);
  const [near, setNear] = useState(!cover&&!thumbnail);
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
      if (!response.ok) {
        if(!controller.signal.aborted)setImage({url,failed:true,missing:response.status===404||response.status===403});
        return;
      }
      const blob = await response.blob();
      if(!blob.type.startsWith('image/'))throw Error('Invalid image response');
      if (!controller.signal.aborted) {
        source = URL.createObjectURL(blob);
        setImage({ url, source });
      }
    }).catch(() => { if (!controller.signal.aborted) setImage({ url, failed: true }); });
    return () => { controller.abort(); if (source) URL.revokeObjectURL(source); };
  }, [session, url, retry, near]);
  const current = image?.url === url ? image : undefined;
  if(thumbnail)return <span ref={target} className="library-book-preview" data-preview-state={current?.failed?'unavailable':current?.source?'ready':'loading'}>
    {current?.source&&!current.failed?<img alt={alt} src={current.source} className={className} onError={()=>setImage(value=>value?.url===url?{...value,failed:true}:value)}/>:<span className="library-book-preview-state" role="status"><Icon name="book"/><span>{current?.failed?'الغلاف غير متوفر':'جار تحميل الغلاف…'}</span>{current?.failed&&!current.missing&&<button type="button" onClick={event=>{event.stopPropagation();setRetry(value=>value+1);}} onKeyDown={event=>event.stopPropagation()}>إعادة المحاولة</button>}</span>}
  </span>;
  if (cover) return <span ref={target} className="library-cover">
    {current?.source ? <img alt="" src={current.source} /> : <Icon name="book" />}
  </span>;
  if (current?.failed) return <p dir="rtl" role="alert">تعذر عرض الصفحة. <button onClick={() => setRetry((value) => value + 1)}>حاول مرة أخرى</button></p>;
  return current?.source ? <img alt={alt} src={current.source} style={style} className={className} onError={()=>setImage(value=>value?.url===url?{...value,failed:true}:value)}/> : <p role="status">جار تحميل الصفحة...</p>;
}

type Details=BookDetailsData;
type Start = (scope: TeachingContext, task: Task) => void;
function BookDetails({ id, scope, start }: {
  id: string; scope: CurriculumCoordinates; start: Start;
}) {
  const session = useCurriculumSession();
  const { repository, error } = useTeacherCurriculum();
  const book = repository?.getTeacherBook(id, scope);
  const [metadata, setMetadata] = useState<Details | null>();
  const [number, setNumber] = useState(() => Number(new URLSearchParams(location.search).get("page")) || 0);
  const [message, setMessage] = useState("");
  const [expanded,setExpanded]=useState<string|null>(null);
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

  }

  if (!repository && !error) return <ShelfLoading />;
  if (!book) return <section className="shelf-empty panel"><h1>{unavailable}</h1><a href="/app/books">العودة إلى الكتب</a></section>;
  const chapters=bookChapters(metadata);
  function tool(path:string,lessonId:string|null){
    const chapter=chapters.find(item=>item.id===lessonId);
    const task=bookTool(path);
    if(!task){setMessage('هذه الأداة غير متاحة حاليًا.');return;}
    if(!chapter){setMessage('اختر الدرس أولًا لإنشاء المورد.');return;}
    if(!chapter.groundingReady){setMessage(pendingGrounding);return;}
    start({...book!.coordinates,teacherScopeId:encodeTeachingPath(book!.coordinates),assignmentId:id,bookEditionId:book!.book.id,unitId:chapter.unitId,lessonId:chapter.id},task);
  }
  function BookReader({sourceId,onClose}:{sourceId:string;onClose:()=>void}){
    return <OriginalBookReader sourceId={sourceId} initialPage={sourceId==='__book__'?number:0} bookTitle={book!.book.title} onClose={()=>{open(0);onClose();}} isExpanded/>;
  }
  return <SectionFrame name="books"><div className="source-book-details" dir="rtl">
    <BookSourceProvider value={{bookId:id,title:book.book.title,subject:book.subject.label,grade:caption(book),chapters,pageCount:metadata?.pageCount??0,image:AuthorizedImage,tool,reader:BookReader}}>
      <OriginalBookDetails book={{title:book.book.title,subject:book.subject.label,cover_image_url:api(id,'cover')}} board={{name:'المنهاج الفلسطيني'}} classItem={{name:caption(book)}} chapters={chapters} loadingChapters={metadata===undefined} expandedChapterId={expanded} onToggleChapter={next=>{setExpanded(current=>current===next?null:next);setMessage('');}} onBack={()=>location.assign('/app/books')}/>
      {number>0&&metadata&&<SourceReaderModal sourceId="__book__" onClose={()=>open(0)}/>}
    </BookSourceProvider>
    {metadata===null&&<p role="status">{unavailable}</p>}
    {message&&<p role="status">{message}</p>}
  </div></SectionFrame>;
}

/** Authenticated PDF outlet for the source workspace's textbook tab. */
export function BookPreviewPane({id,lessonId,expanded,toggleExpand,close}:{id:string;lessonId?:string;expanded:boolean;toggleExpand:()=>void;close:()=>void}){
 const session=useCurriculumSession(),{repository,error}=useTeacherCurriculum();
 const [details,setDetails]=useState<Details|null>();
 useEffect(()=>{if(!session)return;const controller=new AbortController();setDetails(undefined);void session.request(api(id,'details'),{signal:controller.signal}).then(async response=>{const value=response.ok?await response.json() as Details:null;if(!controller.signal.aborted)setDetails(value);}).catch(()=>{if(!controller.signal.aborted)setDetails(null);});return()=>controller.abort();},[id,session]);
 const book=repository?.getTeacherBook(id),chapters=bookChapters(details);
 if(error||details===null||repository&&!book)return <p role="status">معاينة الكتاب غير متوفرة لهذا المستند.</p>;
 if(!book||!details)return <p role="status">جار تحميل الكتاب…</p>;
 const sourceId=chapters.some(c=>c.id===lessonId)?lessonId!:'__book__';
 function ExpandedReader({sourceId}:{sourceId:string}){return <OriginalBookReader sourceId={sourceId} isExpanded onClose={toggleExpand} onToggleExpand={toggleExpand}/>;}
 return <BookSourceProvider value={{bookId:id,title:book.book.title,subject:book.subject.label,grade:caption(book),chapters,pageCount:details.pageCount,image:AuthorizedImage,tool:()=>{},reader:ExpandedReader}}>
 {expanded?<SourceReaderModal sourceId={sourceId} onClose={toggleExpand}/>:<div className="source-book-reader"><OriginalBookReader sourceId={sourceId} inWorkspace onClose={close}/></div>}
 </BookSourceProvider>;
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
function ShelfHeading(){return <SectionHeader name="books"/>;}
function ShelfLoading() {
  return <SectionFrame name="books"><ShelfHeading/><p role="status">جار تحميل كتبي...</p></SectionFrame>;
}
function booksFor(repository: CurriculumRepository, paths: Path[]) {
  return [...new Map(paths.flatMap(({ coordinates }) => repository.listTeacherBooks(coordinates)).map((book) => [book.id, book])).values()];
}
function BookCards({ books }: { books: Book[] }) {
 const card=sourceBookCard,cover=nodes(card)[0],captionNode=nodes(card)[1],top=nodes(cover)[1],bottom=nodes(cover)[2];
 return <Source node={sourceBookGrid} render={(n,children,p)=>n===sourceBookGrid?createElement(n.tag,{...p,className:p.className+" library-grid"},...books.map(item=><Source key={item.id} node={card} render={(node,parts,r)=>{
  if(node===card){r.role="link";r.tabIndex=0;r.className+=" library-card";r["aria-label"]=item.book.title;r.onClick=()=>location.assign("/app/books/"+encodeURIComponent(item.id)+queryFor(item.coordinates));r.onKeyDown=(e:React.KeyboardEvent)=>{if(e.target===e.currentTarget&&(e.key==="Enter"||e.key===' ')){e.preventDefault();r.onClick();}};}
  if(node.tag==="img")return <AuthorizedImage url={api(item.id,"cover")} alt={`غلاف ${item.book.title}`} className={r.className} thumbnail/>;
  if(node===nodes(top)[0])return createElement(node.tag,r,periodLabel(item));
  if(node===nodes(top)[1])return createElement(node.tag,r,"كتاب المنهاج");
  if(node.tag==="span"&&node===nodes(bottom)[0])return createElement(node.tag,r,item.subject.label);
  if(node===nodes(captionNode)[0])return createElement(node.tag,r,item.book.title);
  if(node===nodes(captionNode)[1])return createElement(node.tag,r,caption(item));
  return createElement(node.tag,r,...parts());
 }}/>)):createElement(n.tag,p,...children())}/>;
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
  return <SourceBooks query={query} setQuery={value=>{setQuery(value);setPeriod("");}} groups={groups} active={active}
    setScope={async next=>{setScopeError(false);chooseScope(next);chooseSubject("");setQuery("");setPeriod("");if(!session?.saveActiveScope)localStorage.setItem(storageKey,next);else{setSavingScope(true);try{await session.saveActiveScope(next);}catch{chooseScope(remembered??"");setScopeError(true);}finally{setSavingScope(false);}}}}
    subjects={subjects} subject={subject} setSubject={value=>{chooseSubject(value);setPeriod("");}} periods={periods} period={visiblePeriod} setPeriod={setPeriod} count={matches.length} busy={savingScope}>
    {scopeError&&<p role="alert">تعذر حفظ الصف النشط.</p>}
    {!paths.length?<div className="text-center text-teachpad-muted"><h2>اختر الصفوف والمواد التي تدرسها</h2><button onClick={settings}>إعداد موادي</button></div>:matches.length?<BookCards books={matches}/>:<div role="status" className="text-center text-teachpad-muted"><Search aria-hidden="true" size={23}/><h2>{search?"لا توجد نتائج مطابقة.":"لا توجد كتب متاحة لموادك حاليا."}</h2></div>}
  </SourceBooks>;
}
