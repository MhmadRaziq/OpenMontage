import { MasterCurriculum } from "./MasterCurriculum";
import { useEffect, useRef, useState } from "react";
import { cascade, curriculum, initialSelection, resolve } from "../data/curriculum.ts";
import type { BookEdition, LessonSource } from "../data/curriculum-model.ts";
import type { Selection, Task } from "../types.ts";
import type { buildGenerationContext, estimateContext } from "../../server/curriculum/context.ts";

type Inspector = {
  lessonId: string;
  titleAr: string;
  bookEditionId: string;
  book: BookEdition;
  sources: LessonSource[];
};
type Preview = {
  context: ReturnType<typeof buildGenerationContext>;
  estimate: ReturnType<typeof estimateContext>;
  mockResult: { id: string; title: string; questionCount: number; sectionCount: number };
};

type StoredBook = {
  id: string; grade: number; branch: string; title: string; semesterScope: string; workingCopyStatus: string;
  officialSourceVerified: boolean; currentApplicability: string; teacherSelectable: boolean;
  temporaryWorkingCopy: boolean; replacementNeeded: boolean; pageCount: number | null;
  expectedPageCount: number | null; actualPageCount: number | null; sourceUrl: string | null;
  officialUrl: string | null; availabilityStatus: string;
  sha256?: string; bookEditionId?: string; physicalFile?: string; extractionStatus?: string;
  teacherBookVisible: boolean; groundingReady: boolean; reviewProgress?: { ready: number; total: number };
};

function WorkingCopyInspector() {
  const [data, setData] = useState<{ rows: StoredBook[]; allowRecovered: boolean }>();
  const [failed, setFailed] = useState(false);
  const [id, setId] = useState("");
  const [grade, setGrade] = useState(12);
  const [page, setPage] = useState(1);
  const [preview, setPreview] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    void fetch("/__dev/curriculum-storage", { signal: controller.signal }).then(async (res) => {
      if (!res.ok) throw Error("Storage unavailable");
      setData(await res.json());
    }).catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, []);
  const books = data?.rows.filter((row) => row.grade === grade) ?? [];
  const book = books.find((row) => row.id === id);
  useEffect(() => {
    if (!data?.allowRecovered || !book?.temporaryWorkingCopy) return;
    const controller = new AbortController();
    const params = new URLSearchParams({ id: book.id, page: String(page) });
    void fetch(`/__dev/curriculum-storage?${params}`, { signal: controller.signal }).then(async (res) => {
      if (!res.ok) throw Error("Page unavailable");
      const value = await res.json() as { text: string };
      if (!controller.signal.aborted) setPreview(value.text || "No text on this page.");
    }).catch(() => { if (!controller.signal.aborted) setPreview("Page unavailable."); });
    return () => controller.abort();
  }, [book, data?.allowRecovered, page]);
  return <section className="panel" aria-label="Working textbook copies">
    <h2>Working textbook copies</h2>
    {failed && <p role="status">The local storage migration is unavailable.</p>}
    {data && <>
      <div className="portal-filters">
        <label>Storage grade
          <select value={grade} onChange={(event) => {
            setGrade(Number(event.target.value)); setId(""); setPage(1); setPreview("");
          }}>
            {[...new Set(data.rows.map((row) => row.grade))].sort((a, b) => a - b)
              .map((value) => <option key={value} value={value}>{value}</option>)}
          </select>
        </label>
        <label>Storage assignment
          <select value={id} onChange={(event) => { setId(event.target.value); setPage(1); setPreview(""); }}>
            <option value="">Choose</option>
            {books.map((row) => <option key={row.id} value={row.id}>{row.title} · {row.branch} · {row.semesterScope}</option>)}
          </select>
        </label>
      </div>
      {book && <>
        <dl>
          <dt>Assignment</dt><dd>{book.id}</dd>
          <dt>Edition</dt><dd>{book.bookEditionId ?? "—"}</dd>
          <dt>File</dt><dd style={{ overflowWrap: "anywhere" }}>{book.physicalFile ?? "—"}</dd>
          <dt>Checksum</dt><dd style={{ overflowWrap: "anywhere" }}>{book.sha256 ?? "—"}</dd>
          <dt>Teacher PDF access</dt><dd>{book.teacherBookVisible ? "Yes" : "No"}</dd>
          <dt>Grounding</dt><dd>{book.groundingReady ? "Ready" : "Unavailable"} · {book.extractionStatus ?? "—"}
            {book.reviewProgress && <> · {book.reviewProgress.ready}/{book.reviewProgress.total} active lessons</>}</dd>
          <dt>Working copy</dt><dd>{book.workingCopyStatus} · {book.availabilityStatus}</dd>
          <dt>Official source verified</dt><dd>{book.officialSourceVerified ? "Yes" : "No"}</dd>
          <dt>Pages</dt><dd>{book.actualPageCount ?? "—"} · expected {book.expectedPageCount ?? "—"}</dd>
          <dt>Current applicability</dt><dd>{book.currentApplicability}</dd>
          <dt>Teacher selectable</dt><dd>{book.teacherSelectable ? "Yes" : "No"}</dd>
          <dt>Temporary copy</dt><dd>{book.temporaryWorkingCopy ? "Yes" : "No"}</dd>
          <dt>Replacement needed</dt><dd>{book.replacementNeeded ? "Yes" : "No"}</dd>
          <dt>Source</dt><dd style={{ overflowWrap: "anywhere" }}>{book.sourceUrl ?? "—"}</dd>
          <dt>Official endpoint</dt><dd style={{ overflowWrap: "anywhere" }}>{book.officialUrl ?? "—"}</dd>
        </dl>
        {book.temporaryWorkingCopy && (data.allowRecovered ? <>
          <label>Recovered page
            <select value={page} onChange={(event) => { setPage(Number(event.target.value)); setPreview(""); }}>
              {Array.from({ length: book.pageCount ?? 0 }, (_, index) => index + 1)
                .map((number) => <option key={number} value={number}>{number}</option>)}
            </select>
          </label>
          <pre dir="rtl" style={{ whiteSpace: "pre-wrap", unicodeBidi: "plaintext" }}>{preview}</pre>
        </> : <p>Recovered page preview is disabled. Set <code>ALLOW_RECOVERED_CURRICULUM=true</code> locally to enable it.</p>)}
      </>}
    </>}
  </section>;
}

function CurriculumStatus() {
  const [stats, setStats] = useState<Record<string, unknown>>();
  useEffect(() => {
    const controller = new AbortController();
    void fetch("/__dev/curriculum-status", { signal: controller.signal }).then(async (response) => {
      if (response.ok) setStats(await response.json());
    }).catch(() => undefined);
    return () => controller.abort();
  }, []);
  const labels = { visible: "Teacher-selectable assignments", books: "Published books", grades: "Grades", paths: "Paths",
    specializations: "Audit specialization scopes", parsed: "Parsed lessons in published books", reviewed: "Human-reviewed lessons",
    broken: "Broken sources", hidden: "Hidden assignments" };
  const statusLabels: Record<string, string> = { CURRENT_CONFIRMED: "Current confirmed", CURRENT_PROBABLE: "Needs Ministry confirmation",
    CURRENT_UNCONFIRMED: "Current unconfirmed", HISTORICAL_CONFIRMED: "Historical", BROKEN: "Broken", UNKNOWN: "Missing / review" };
  return stats && <section aria-label="Production curriculum status">
    <h2>Production curriculum status</h2>
    <p>{Object.entries(labels).map(([key, label]) => <span className="demo-badge" key={key}>{label} {String(stats[key])} </span>)}</p>
    <p>{Object.entries(stats.statuses as Record<string, number>).map(([key, count]) =>
      <span className="demo-badge" key={key}>{statusLabels[key] ?? key} {count} </span>)}</p>
  </section>;
}

export function CurriculumDev({ preview }: { preview: boolean }) {
  const [master, setMaster] = useState<"catalog" | "official-map" | null>(null);
  const [selection, setSelection] = useState(initialSelection);
  const context = resolve(selection);
  const [bookId, setBookId] = useState(context.unit?.bookEditionId ?? "");
  const [task, setTask] = useState<Task>("worksheet");
  const [additionalLessons, setAdditionalLessons] = useState<string[]>([]);
  const [instructions, setInstructions] = useState("");
  const [result, setResult] = useState<Inspector | Preview>();
  const [status, setStatus] = useState("");
  const pending = useRef<AbortController | undefined>(undefined);
  const units = context.semester?.units.filter((unit) => unit.bookEditionId === bookId) ?? [];
  const bookLessons = units.flatMap((unit) => unit.lessons);

  function clearResult() {
    pending.current?.abort();
    setResult(undefined);
    setStatus("");
  }
  function choose(field: keyof Selection, value: string) {
    const next = cascade(selection, field, value);
    if (field === "gradeId" || field === "subjectId" || field === "semesterId") {
      const books = resolve(next).semester?.books ?? [];
      const nextBook = books.length === 1 ? books[0].id : "";
      setBookId(nextBook);
      if (resolve(next).unit?.bookEditionId !== nextBook) {
        next.unitId = "";
        next.lessonId = "";
      }
    }
    setSelection(next);
    setAdditionalLessons([]);
    clearResult();
  }
  async function inspect() {
    pending.current?.abort();
    const request = new AbortController();
    pending.current = request;
    setResult(undefined);
    setStatus("Loading…");
    const params = new URLSearchParams(selection);
    if (preview) {
      params.set("task", task);
      params.set("instructions", instructions);
      for (const lessonId of [selection.lessonId, ...(task === "exam" ? additionalLessons : [])])
        params.append("lesson", lessonId);
    }
    try {
      const endpoint = preview ? "generation-preview" : "curriculum";
      const response = await fetch(`/__dev/${endpoint}?${params}`, { signal: request.signal });
      const data = await response.json();
      if (request.signal.aborted) return;
      if (!response.ok) {
        setStatus(data.error ?? "Preview unavailable");
        return;
      }
      setStatus("");
      setResult(data);
    } catch {
      if (!request.signal.aborted) setStatus("Unable to load the local curriculum.");
    }
  }

  const fields = [
    ["gradeId", "Grade", curriculum],
    ["subjectId", "Subject", context.grade?.subjects ?? []],
    ["semesterId", "Semester", context.subject?.semesters ?? []],
    ["book", "Book edition", (context.semester?.books ?? []).map((book) => ({ id: book.id, label: `${book.titleAr} · ${book.editionLabel}` }))],
    ["unitId", "Unit", units],
    ["lessonId", "Lesson", context.unit?.lessons ?? []],
  ] as const;
  const block = (value: unknown) => (
    <pre dir="ltr" style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>
      {typeof value === "string" ? value : JSON.stringify(value, null, 2)}
    </pre>
  );
  if (master && !preview) return <main className="main">
    <button type="button" onClick={() => setMaster(null)}>العودة إلى فهرس التجربة</button>
    <MasterCurriculum key={master} developer officialMap={master === "official-map"} />
  </main>;

  return (
    <main dir="ltr" className="panel">
      {!preview && <>
        <CurriculumStatus />
        <WorkingCopyInspector />
        <button type="button" onClick={() => setMaster("catalog")}>عرض الفهرس الرئيسي</button>
        <button type="button" onClick={() => setMaster("official-map")}>خريطة المنهاج الرسمية</button>
      </>}

      <header>
        <h1>{preview ? "Generation Preview" : "Curriculum Inspector"}</h1>
        <p>Local development · Read-only · Mock generation</p>
        <a href={preview ? "/dev/curriculum" : "/dev/generation-preview"}>
          {preview ? "Inspect curriculum" : "Preview generation"}
        </a>
      </header>
      <form onSubmit={(event) => { event.preventDefault(); void inspect(); }}>
        <div className="portal-filters">
          {fields.map(([field, label, options]) => (
            <label key={field}>{label}
              <select value={field === "book" ? bookId : selection[field]} disabled={!options.length}
                onChange={(event) => {
                  const value = event.target.value;
                  if (field !== "book") choose(field, value);
                  else {
                    setBookId(value);
                    setSelection({ ...selection, unitId: "", lessonId: "" });
                    setAdditionalLessons([]);
                    clearResult();
                  }
                }}>
                <option value="">Choose</option>
                {options.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
              </select>
            </label>
          ))}
        </div>
        {preview && <>
          <label>Task
            <select value={task} onChange={(event) => {
              setTask(event.target.value as Task);
              setAdditionalLessons([]);
              clearResult();
            }}>
              <option value="worksheet">Worksheet</option>
              <option value="exam">Exam</option>
              <option value="lesson_plan">Lesson Preparation</option>
            </select>
          </label>
          {task === "exam" && <fieldset>
            <legend>Additional exam lessons</legend>
            {bookLessons.filter((lesson) => lesson.id !== selection.lessonId).map((lesson) =>
              <label key={lesson.id} style={{ display: "block" }}>
                <input type="checkbox" checked={additionalLessons.includes(lesson.id)}
                  disabled={!additionalLessons.includes(lesson.id) && additionalLessons.length >= 3}
                  onChange={(event) => {
                    setAdditionalLessons(event.target.checked ? [...additionalLessons, lesson.id] :
                      additionalLessons.filter((id) => id !== lesson.id));
                    clearResult();
                  }} /> {lesson.label}
              </label>)}
          </fieldset>}
          <label>Teacher instructions
            <textarea maxLength={2000} value={instructions} onChange={(event) => {
              setInstructions(event.target.value);
              clearResult();
            }} />
          </label>
          <p>Uses the current default tool settings. No model request is sent.</p>
        </>}
        <button className="primary" disabled={!context.lesson || status === "Loading…"}>
          {preview ? "Build preview" : "Inspect source"}
        </button>
      </form>
      <p role="status">{status}</p>
      {result && "sources" in result && <section className="panel">
        <h2>{result.titleAr}</h2>
        <p>Lesson ID <code>{result.lessonId}</code> · Book edition <code>{result.bookEditionId}</code> · {result.book.status}</p>
        {result.sources.map((source) => (
          <article key={source.id}>
            <h3>{source.provenance.sourceTitle}</h3>
            <p>{source.id} · {source.reviewed ? "Reviewed" : "Draft"} · {source.synthetic ? "Synthetic" : "Supplied source"} · {Array.from(source.text).length} characters</p>
            <p>Pages {source.pageStart ?? "—"}–{source.pageEnd ?? "—"}{source.synthetic && " (synthetic references)"}</p>
            {source.provenance.sourceUrl && <p>{source.provenance.sourceUrl}</p>}
            {block({ importedAt: source.provenance.importedAt, checksum: source.provenance.checksum })}
            <pre dir="rtl" style={{ whiteSpace: "pre-wrap", unicodeBidi: "plaintext" }}>{source.text}</pre>
          </article>
        ))}
      </section>}
      {result && "context" in result && <section className="panel">
        <p>Source characters {result.estimate.sourceCharacters.toLocaleString()} · Estimated input tokens ~{result.estimate.estimatedInputTokens.toLocaleString()} · Lessons included {result.estimate.lessonCount}</p>
        {result.estimate.unusuallyLarge && <p className="notice">Context appears unusually large. Review the lesson boundaries before generation.</p>}
        <h2>System instructions</h2>{block(result.context.instructions)}
        <h2>Curriculum context</h2>{block({ task: result.context.input.task, selection: result.context.input.selection, curriculum: result.context.input.curriculum })}
        <h2>Lesson sources</h2>{block(result.context.input.lessonSources)}
        <h2>Teacher settings</h2>
        {block({ configuration: result.context.input.configuration, teacherInstructions: result.context.input.teacherInstructions, requiredSections: result.context.input.requiredSections, timedSections: result.context.input.timedSections })}
        <h2>Expected output schema</h2>{block(result.context.text)}
        <h2>Mock result</h2>{block(result.mockResult)}
      </section>}
    </main>
  );
}
