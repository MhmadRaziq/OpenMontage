import { useEffect, useState } from "react";

type Item = { id: string; label: string };
type Subject = { id: string; bookIds: string[]; status?: string; assignmentIds?: string[] };
type Term = { number: number | "unknown"; label: string; subjects: Subject[] };
type EvidenceScope = { status?: string; officialSource?: string; sourceDate?: string | null };
type Track = EvidenceScope & { id: string | null; label: string; semesters: Term[]; specializations?: (Item & EvidenceScope & { semesters: Term[] })[] };
type Grade = Item & { number: number; tracks: Track[] };
type Entry = { title: string; order: number; pageStart?: number; pageEnd?: number; printedPageStart?: number;
  printedPageEnd?: number; extraction?: string; review?: string; hasSource?: boolean; url?: string };
type Unit = Entry & { lessons: Entry[] };
type Book = {
  id: string; title: string; editionLabel?: string; grade: number; units: Unit[]; unassignedLessons?: Entry[];
  academicYearId?: string; status?: string; rights?: string; canonicalUrl?: string;
  official?: boolean; semesterScope?: unknown;
  file?: { checksum: string; pageCount: number; textStatus: string; originalFilename?: string; needsOcr: boolean };
  sources?: { id: string; type: string; url: string; from: string; status?: number }[];
};
type Catalog = { hierarchy: Grade[]; books: Record<string, Book>; subjects: Item[];
  assignments?: Record<string, { title: string; status: string; url: string; fileVerified: boolean }> };
const readable = (value: string) => value.replace(/\u0651/g, "");
const general = "general";
const statusAr: Record<string, string> = {
  discovered: "تم العثور عليه", downloaded: "تم التنزيل", validated: "ملف صالح", parsed: "تم استخراج النص",
  missing: "غير متاح", manual_review: "بحاجة إلى مراجعة", broken: "رابط معطل", complete_official: "رسمي",
  official_partial: "تغطية رسمية جزئية", index_only: "فهرس مرجعي", broken_link: "رابط معطل", conflict: "اختلاف في المصادر",
};

export function MasterCurriculum({ developer, officialMap = false }: { developer: boolean; officialMap?: boolean }) {
  const [data, setData] = useState<Catalog>();
  const [error, setError] = useState(false);
  const [selection, select] = useState<string[]>([]);
  useEffect(() => {
    const abort = new AbortController();
    const request: Promise<Catalog> = fetch(officialMap ? "/__dev/curriculum-map" : "/__dev/master-curriculum", { signal: abort.signal }).then(async (response) => {
        if (!response.ok) throw Error("Catalog unavailable");
        return response.json();
      });
    request
      .then((snapshot) => {
        if (!abort.signal.aborted) setData(snapshot);
      })
      .catch(() => { if (!abort.signal.aborted) setError(true); });
    return () => abort.abort();
  }, [developer, officialMap]);
  if (error) return <p role="alert">تعذر تحميل الفهرس.</p>;
  if (!data) return <p role="status">جار تحميل الفهرس...</p>;
  const grade = data.hierarchy.find((item) => item.id === selection[0]);
  const trackOptions = grade?.tracks.filter((item) => officialMap || item.semesters.some((term) => term.subjects.length) ||
    item.specializations?.some((scope) => scope.semesters.some((term) => term.subjects.length))) ?? [];
  const track = trackOptions.length === 1 ? trackOptions[0] : trackOptions.find((item) => (item.id ?? general) === selection[1]);
  const termIndex = developer ? 2 : 3;
  const subjectIndex = developer ? 3 : 2;
  const subjectId = selection[subjectIndex];
  const specializations = track?.specializations ?? [];
  const specialization = specializations.find((scope) => scope.id === selection[7]);
  const availableTerms = (specialization ?? track)?.semesters.filter((item) => item.subjects.length) ?? [];
  const termOptions = developer ? availableTerms : availableTerms.filter((item) => item.subjects.some((subject) => subject.id === subjectId));
  const term = termOptions.find((item) => String(item.number) === selection[termIndex]);
  const subjectOptions = developer ? term?.subjects ?? [] :
    [...new Map(availableTerms.flatMap((item) => item.subjects).map((item) => [item.id, item])).values()];
  const subject = term?.subjects.find((item) => item.id === subjectId);
  const books = subject?.bookIds.map((id) => data.books[id]).filter(Boolean) ?? [];
  const book = books.length === 1 ? books[0] : books.find((item) => item.id === selection[4]);
  const unit = book?.units.find((item) => String(item.order) === selection[5]);
  const lesson = unit?.lessons.find((item) => String(item.order) === selection[6]);

  function field(index: number, label: string, value: string | undefined, entries: Item[]) {
    return <label key={index}>{label}
      <select value={value ?? ""} disabled={!entries.length} onChange={(event) => {
        const next = selection.slice(0, index === 7 ? 2 : index);
        if (index > 1 && index < 7 && selection[7]) next[7] = selection[7];
        next[index] = event.target.value;
        select(next);
      }}>
        <option value="">اختر</option>
        {entries.map((item) => <option value={item.id} key={item.id}>{readable(item.label)}</option>)}
      </select>
    </label>;
  }
  const termField = field(termIndex, "الفصل الدراسي", term && String(term.number),
    termOptions.map((item) => ({ id: String(item.number), label: item.label })));
  const subjectField = field(subjectIndex, "المادة", subjectId, subjectOptions.map((item) =>
    data.subjects.find((entry) => entry.id === item.id) ?? { id: item.id, label: item.id }));
  const bookUnavailable = grade && !trackOptions.length;
  const selectedScope = specialization ?? track;
  return <section className="panel" aria-label="فهرس المنهاج الفلسطيني">
    <h2>فهرس المنهاج الفلسطيني</h2>
    {!developer && <p>يتوسع الفهرس مع التحقق من الكتب المتاحة من الوزارة.</p>}
    <div className="portal-filters">
      {field(0, "الصف", grade?.id, data.hierarchy)}
      {trackOptions.length > 1 && field(1, "الفرع", track ? track.id ?? general : undefined,
        trackOptions.map((item) => ({ id: item.id ?? general, label: item.label })))}
      {specializations.length > 0 && field(7, "التخصص", specialization?.id, specializations)}
      {developer ? [termField, subjectField] : [subjectField, termField]}
      {books.length > 1 && field(4, "الكتاب", book?.id, books.map((item) => ({ id: item.id, label: item.title })))}
      {book?.units.length ? field(5, "الوحدة", unit && String(unit.order), book.units.map((item) => ({ id: String(item.order), label: item.title }))) : null}
      {unit?.lessons.length ? field(6, "الدرس", lesson && String(lesson.order), unit.lessons.map((item) => ({ id: String(item.order), label: item.title }))) : null}
    </div>
    {bookUnavailable && <p>لا توجد كتب متاحة في الفهرس لهذا الصف حاليا.</p>}
    {subject && !books.length && <p>لم يتوفر كتاب لهذا الاختيار بعد.</p>}
    {developer && officialMap && selectedScope?.status && <p className="notice">
      <bdi>{selectedScope.status}</bdi>
      {selectedScope.sourceDate && <> · {selectedScope.sourceDate}</>}
      {selectedScope.officialSource && <> · <a href={selectedScope.officialSource} target="_blank" rel="noreferrer">دليل النطاق الرسمي</a></>}
    </p>}
    {developer && officialMap && subject?.assignmentIds?.length ? <ul>
      {subject.assignmentIds.map((id) => {
        const entry = data.assignments?.[id];
        return entry && <li key={id}>
          <a href={entry.url} target="_blank" rel="noreferrer">{readable(entry.title)}</a>
          {" · "}<bdi>{entry.status}</bdi>{" · "}{entry.fileVerified ? "ملف متحقق منه" : "ملف غير متحقق منه"}
        </li>;
      })}
    </ul> : null}
    {developer && subject?.status && <p>{statusAr[subject.status] ?? subject.status}</p>}
    {book && <div className="source-note">
      <div>
        <h3>{readable(book.title)}</h3>
        {!book.units.length && <p>فهرس الوحدات قيد المراجعة.</p>}
        {lesson && <p>{readable(lesson.title)}</p>}
        {developer && <>
          <p>{grade?.label} · {track?.label} · {term?.label}</p>
          <dl>
            <dt>الحالة</dt><dd>{book.official ? "مصدر رسمي · " : "فهرس مرجعي · "}{statusAr[book.status ?? ""] ?? book.status}</dd>
            <dt>الطبعة والسنة الدراسية</dt><dd>{readable(book.editionLabel ?? "غير موثقة")} · {book.academicYearId ?? "غير موثقة"}</dd>
            <dt>الملف</dt><dd>{book.file?.originalFilename ?? "لا يوجد ملف خاص"}</dd>
            <dt>عدد الصفحات</dt><dd>{book.file?.pageCount ?? "غير محدد"}</dd>
            <dt>SHA-256</dt><dd><bdi>{book.file?.checksum ?? "—"}</bdi></dd>
            <dt>استخراج النص</dt><dd>{book.file?.textStatus ?? "—"}</dd>
            <dt>الوحدات والدروس</dt><dd>{book.units.length} · {book.units.reduce((sum, item) => sum + item.lessons.length, book.unassignedLessons?.length ?? 0)}</dd>
            <dt>حقوق الاستخدام</dt><dd>{book.rights ?? "—"}</dd>
          </dl>
          {book.canonicalUrl && <a href={book.canonicalUrl} target="_blank" rel="noreferrer">المصدر الرسمي</a>}
          {book.sources?.length ? <ul>{book.sources.map((source) => (
            <li key={source.id}><a href={source.url} target="_blank" rel="noreferrer">{source.type}</a> {source.status}</li>
          ))}</ul> : null}
          {book.unassignedLessons?.length ? <details>
            <summary>دروس لم تحدد وحداتها</summary>
            <ul>{book.unassignedLessons.map((item) => <li key={item.order}>{readable(item.title)} · {item.printedPageStart ?? "—"}</li>)}</ul>
          </details> : null}
          {lesson && <p>صفحات الملف {lesson.pageStart ?? "—"}–{lesson.pageEnd ?? "—"} · صفحات الفهرس {lesson.printedPageStart ?? "—"}–{lesson.printedPageEnd ?? "—"} · {lesson.review}</p>}
        </>}
      </div>
    </div>}
  </section>;
}
