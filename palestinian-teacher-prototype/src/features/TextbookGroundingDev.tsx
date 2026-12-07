import { useDeferredValue, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import type { PilotIndex, PilotLesson, PilotUnit } from "../data/textbook-pilot";
import type { Reconstruction } from "../../server/curriculum/reconstruction-dev";
import type { AuditedPage, RepairProposal, ReviewedTable, ProposalDecision, VisualDependency } from "../../server/curriculum/text-review";

type Overview = { activationReady: boolean;
  correctionCounts: { proposed: number; approved: number; rejected: number; edited: number; pending: number };
  units: PilotUnit[]; lessons: PilotLesson[]; mappedPages: number; pageCount: number; rights: string;
  bookTitle: string; approvals: Record<string, { status: string; textStatus: string; boundaryStatus: string }>;
  progress: { pagesReviewed: number; lessonPages: number; lessonPagesReviewed: number; lessonsApproved: number;
    replacementRemaining: number; candidateReplacementRemaining: number; privateUseRemaining: number; notationRemaining: number; layoutRemaining: number; notationTotal: number; layoutTotal: number; textApproved: number; boundariesApproved: number; productionReady: number; activeLessons: number; blocked: number };
  pageStates: (Pick<AuditedPage, "pdfPage" | "extractionStatus" | "reviewStatus"> & {
    replacements: number; privateUse: number; priority: number; chemistry: boolean; math: boolean; figures: boolean; notation: boolean;
  })[] };
type PageWithDraft = AuditedPage & { proposalText: string; proposals: RepairProposal[];
  reconstruction: (Reconstruction & { rejection: { note: string } | null }) | null;
  reconstructedProposalText: string | null;
  currentCandidateHash?: string;
  page73Candidate: { text: string; decision: string; structuredTables: ReviewedTable[] } | null };
const filters = {
  replacement: "رموز الاستبدال", private: "رموز خاصة", chemistry: "الكيمياء", math: "الرياضيات",
  figures: "الأشكال", pending: "قيد المراجعة", reviewed: "مراجعة مكتملة",
};

type LocalDraft = {
  reviewedText: string; hash?: string; candidateHash?: string; revision?: string; note: string; compared: boolean; notation: boolean;
  layout: boolean; visual: VisualDependency | ""; context: boolean; tables: boolean;
  proposals: Record<string, ProposalDecision>; edits: Record<string, string>; preview?: string;
  candidate: "" | ProposalDecision;
};

function loadLocal<T>(key: string): T | undefined {
  try { return JSON.parse(localStorage.getItem(key) ?? "null") ?? undefined; }
  catch { return undefined; }
}

function saveLocal(key: string, data: unknown) {
  try { localStorage.setItem(key, JSON.stringify(data)); }
  catch { /* A disabled browser store does not change approval records. */ }
}

function Highlighted({ text }: { text: string }) {
  const pattern = /([\uFFFD\p{Co}₀-₉⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻→⇌←×÷≠≤≥±√°%]+)/gu;
  return <pre dir="rtl" style={textStyle}>{text.split(pattern).map((part, i) => i % 2
    ? <mark key={i}>{part.replace(/\p{Co}/gu, (char) => "‹U+" + char.codePointAt(0)!.toString(16).toUpperCase() + "›")}</mark>
    : part)}</pre>;
}

async function load<T>(url: string): Promise<T> {
  const response = await fetch(url);
  if (!response.ok) throw Error("Grounding unavailable");
  return response.json() as Promise<T>;
}

// Use character alignment for ordinary pages and whitespace-preserving tokens for large edits.
function diff(before: string, after: string) {
  type Run = { kind: "same" | "removed" | "added"; text: string };
  const tokens = before.length * after.length > 16_000_000;
  const split = (text: string) => tokens ? text.match(/\s+|\S+/gu) ?? [] : Array.from(text);
  const left = split(before), right = split(after);
  const width = right.length + 1;
  const size = (left.length + 1) * width;
  if (size > 16_000_000) return [{ kind: "removed", text: before }, { kind: "added", text: after }] satisfies Run[];
  const table = new Uint16Array(size);
  for (let i = left.length - 1; i >= 0; i--) {
    for (let j = right.length - 1; j >= 0; j--) {
      const position = i * width + j;
      table[position] = left[i] === right[j] ? table[position + width + 1] + 1
        : Math.max(table[position + width], table[position + 1]);
    }
  }
  const runs: Run[] = [];
  const add = (kind: Run["kind"], text: string) => {
    const last = runs.at(-1);
    if (last?.kind === kind) last.text += text;
    else runs.push({ kind, text });
  };
  for (let i = 0, j = 0; i < left.length || j < right.length;) {
    if (i < left.length && j < right.length && left[i] === right[j]) {
      add("same", left[i++]);
      j++;
    } else if (i < left.length && (j === right.length || table[(i + 1) * width + j] >= table[i * width + j + 1])) {
      add("removed", left[i++]);
    } else {
      add("added", right[j++]);
    }
  }
  return runs;
}

function TextDiff({ before, after, label, initiallyOpen = false }: {
  before: string; after: string; label: string; initiallyOpen?: boolean;
}) {
  const [opened, setOpened] = useState(initiallyOpen);
  const current = useDeferredValue(after);
  const runs = useMemo(() => opened && before !== current ? diff(before, current) : [], [opened, before, current]);
  const visible = (text: string) => text.replace(/[\p{Cf}\p{Co}\p{Cc}]/gu, (char) => char === "\n" || char === "\t"
    ? char : "‹U+" + char.codePointAt(0)!.toString(16).toUpperCase().padStart(4, "0") + "›");
  return <details open={opened} onToggle={(event) => setOpened(event.currentTarget.open)}>
    <summary>{label}{before === after && " · لا تغييرات"}</summary>
    {opened && <pre style={textStyle} dir="rtl">{runs.map(({ kind, text }, index) => kind === "removed"
      ? <del key={index} style={{ background: "#ffe3e3" }}>{visible(text)}</del>
      : kind === "added" ? <ins key={index} style={{ background: "#d7f5de" }}>{visible(text)}</ins>
      : <span key={index}>{visible(text)}</span>)}</pre>}
  </details>;
}
const textStyle: CSSProperties = { whiteSpace: "pre-wrap", overflowWrap: "anywhere", fontFamily: "Arial, sans-serif",
  unicodeBidi: "plaintext", margin: 0, maxHeight: 560, overflow: "auto" };

export function TextbookGroundingDev({ edition }: { edition?: string }) {
  const [book, setBook] = useState(edition);
  const [overview, setOverview] = useState<Overview>();
  const [id, setId] = useState("");
  const [draft, setDraft] = useState({ titleAr: "", startPdfPage: 0, endPdfPage: 0 });
  const [page, setPage] = useState(1);
  const [record, setRecord] = useState<PageWithDraft>();
  const [edited, setEdited] = useState("");
  const [visual, setVisual] = useState<VisualDependency | "">("");
  const [note, setNote] = useState("");
  const [reviewer, setReviewer] = useState("");
  const [message, setMessage] = useState("");
  const [revision, setRevision] = useState(0);
  const [saving, setSaving] = useState(false);
  const [fast, setFast] = useState(true);
  const [editingFast, setEditingFast] = useState(false);
  const [compared, setCompared] = useState(false);
  const [filter, setFilter] = useState<keyof typeof filters>("pending");
  const [zoom, setZoom] = useState(false);
  const [notationVerified, setNotation] = useState(false);
  const [visualContextResolved, setContextResolved] = useState(false);
  const [adjustBoundary, setAdjustBoundary] = useState(false);
  const [boundariesChecked, setBoundariesChecked] = useState(false);
  const [layoutVerified, setLayoutVerified] = useState(false);
  const [tablesVerified, setTablesVerified] = useState(false);
  const [proposalDecisions, setProposalDecisions] = useState<Record<string, ProposalDecision>>({});
  const [repairPreview, setRepairPreview] = useState<string>();
  const [proposalEdits, setProposalEdits] = useState<Record<string, string>>({});
  const [candidateDecision, setCandidateDecision] = useState<"" | ProposalDecision>("");
  const approveButton = useRef<HTMLButtonElement>(null);
  const boundarySection = useRef<HTMLFieldSetElement>(null);
  const reviewPageSection = useRef<HTMLElement>(null);
  const proposalRequest = useRef(0);
  const params = new URLSearchParams({ edition: book ?? "" });
  const overviewUrl = "/__dev/grounding/review?" + params;
  const sessionKey = "grounding-review-v4.9:" + book;
  const draftKey = sessionKey + ":page:" + page;
  const reviewUrl = overviewUrl + "&lesson=" + encodeURIComponent(id);
  const pageUrl = "/__dev/grounding/page-text?" + params + "&page=" + page;
  const source = overview?.lessons.find((lesson) => lesson.id === id);
  const approval = overview?.approvals[id];

  useEffect(() => {
    if (book) return;
    let active = true;
    void load<PilotIndex>("/__dev/grounding/index").then((index) => {
      if (active) setBook(index.bookEditionId);
    }).catch(() => { if (active) setMessage("تعذر تحميل بيانات الكتاب."); });
    return () => { active = false; };
  }, [book]);
  useEffect(() => {
    if (!book) return;
    let active = true;
    void load<Overview>(overviewUrl).then((data) => {
      if (!active) return;
      setOverview(data);
      if (!id && data.lessons[0]) {
        const prior = loadLocal<{ page: number; id: string; reviewer: string }>(sessionKey + ":session");
        const matched = data.lessons.find((lesson) => lesson.id === prior?.id);
        if (prior?.reviewer) setReviewer(prior.reviewer);
        if (matched && prior && prior.page >= matched.startPdfPage && prior.page <= matched.endPdfPage) {
          selectLesson(matched);
          setPage(prior.page);
          return;
        }
        const next = data.pageStates.filter((item) => item.priority < 6 && item.reviewStatus !== "HUMAN_REVIEWED")
          .sort((a, b) => a.priority - b.priority || a.pdfPage - b.pdfPage)[0];
        const lesson = next && data.lessons.find((entry) => entry.startPdfPage <= next.pdfPage && entry.endPdfPage >= next.pdfPage);
        selectLesson(lesson ?? data.lessons[0]);
        if (lesson) setPage(next.pdfPage);
      }
    }).catch(() => { if (active) setMessage("تعذر تحميل بيانات الكتاب."); });
    return () => { active = false; };
  }, [book, overviewUrl, revision, id, sessionKey]);
  useEffect(() => {
    if (!book || !page) return;
    let active = true;
    void load<PageWithDraft>(pageUrl).then((data) => {
      if (!active) return;
      const saved = loadLocal<LocalDraft>(draftKey);
      const staleReviewedCopy = data.reviewStatus === "REVIEW_REQUIRED_AGAIN" && saved?.reviewedText === data.reviewedText;
      const draft = saved && !staleReviewedCopy && saved.hash === data.reconstruction?.reconstructedTextHash && saved.revision === data.reviewRevision && saved.candidateHash === data.currentCandidateHash ? saved : undefined;
      setRecord(data);
      setEdited(draft?.reviewedText ?? (data.reviewStatus !== "REVIEW_REQUIRED_AGAIN" ? data.reviewedText : undefined) ??
        (fast && !data.reconstruction?.rejection ? data.reconstruction?.reconstructedText : undefined) ?? data.normalizedText);
      setEditingFast(false);
      setCompared(draft?.compared ?? false);
      const current = data.reviewStatus !== "REVIEW_REQUIRED_AGAIN";
      setVisual(draft?.visual ?? data.visualDependencyLevel ?? (data.hasFigures || data.visualReferences.length ? "" : "NONE"));
      setNote(draft?.note ?? data.reviewNote ?? "");
      setNotation(draft?.notation ?? (current && data.notationVerified === true));
      setContextResolved(draft?.context ?? (current && data.visualContextResolved === true));
      setLayoutVerified(draft?.layout ?? (current && data.layoutVerified === true));
      setTablesVerified(draft?.tables ?? (current && !!data.structuredTables?.length));
      setProposalDecisions(draft?.proposals ?? (current ? data.proposalDecisions ?? {} : {}));
      setProposalEdits(draft?.edits ?? (current ? data.proposalEdits ?? {} : {}));
      setCandidateDecision(draft?.candidate ?? "");
      setRepairPreview(draft?.preview);
      proposalRequest.current++;
    }).catch(() => { if (active) setMessage("تعذر تحميل الصفحة."); });
    return () => { active = false; };
  }, [book, page, pageUrl, revision, fast, draftKey]);

  useEffect(() => {
    if (book && id) saveLocal(sessionKey + ":session", { page, id, reviewer });
  }, [book, id, page, reviewer, sessionKey]);
  useEffect(() => {
    if (!book || record?.pdfPage !== page) return;
    const draft: LocalDraft = { reviewedText: edited, hash: record.reconstruction?.reconstructedTextHash, revision: record.reviewRevision, candidateHash: record.currentCandidateHash,
      note, compared, notation: notationVerified, layout: layoutVerified, visual, context: visualContextResolved,
      tables: tablesVerified, proposals: proposalDecisions, edits: proposalEdits, preview: repairPreview, candidate: candidateDecision };
    saveLocal(draftKey, draft);
  }, [book, page, record, draftKey, edited, note, compared, notationVerified, layoutVerified, visual,
    visualContextResolved, tablesVerified, proposalDecisions, proposalEdits, repairPreview, candidateDecision]);

  function selectLesson(lesson: PilotLesson) {
    const prior = loadLocal<{ source: string; draft: typeof draft; checked: boolean }>(sessionKey + ":boundary:" + lesson.id);
    const sourceKey = JSON.stringify([lesson.titleAr, lesson.startPdfPage, lesson.endPdfPage, lesson.status]);
    const saved = prior?.source === sourceKey ? prior : undefined;
    setAdjustBoundary(!!saved);
    setBoundariesChecked(saved?.checked ?? false);
    setId(lesson.id);
    setPage(lesson.startPdfPage);
    setDraft(saved?.draft ?? { titleAr: lesson.titleAr, startPdfPage: lesson.startPdfPage, endPdfPage: lesson.endPdfPage });
  }
  function editBoundary(next: typeof draft, checked = false) {
    if (!source) return;
    setDraft(next);
    setBoundariesChecked(checked);
    saveLocal(sessionKey + ":boundary:" + id, {
      source: JSON.stringify([source.titleAr, source.startPdfPage, source.endPdfPage, source.status]),
      draft: next, checked,
    });
  }

  function editText(text: string) {
    setEdited(text);
    setCompared(false);
    setNotation(false);
    setContextResolved(false);
    setLayoutVerified(false);
    setTablesVerified(false);
  }

  async function previewProposal(start: number, decision: ProposalDecision, replacement?: string) {
    const selected = { ...proposalDecisions, [start]: decision };
    setProposalDecisions(selected);
    const edits = { ...proposalEdits };
    if (decision === "edit") edits[start] = replacement ?? edits[start] ?? "";
    else delete edits[start];
    setProposalEdits(edits);
    setCompared(false);
    setRepairPreview(undefined);
    const revision = ++proposalRequest.current;
    const accepted = Object.entries(selected).filter(([, value]) => value !== "reject").map(([key]) => key).join(",");
    try {
      const data = await load<PageWithDraft>(pageUrl + "&repairs=" + encodeURIComponent(accepted) + "&edits=" + encodeURIComponent(JSON.stringify(edits)));
      if (revision === proposalRequest.current && data.reconstructedProposalText !== null)
        setRepairPreview(data.reconstructedProposalText);
    } catch {
      if (revision === proposalRequest.current) setMessage("تعذر تحميل معاينة التصحيح.");
    }
  }

  async function save(url: string, data: object, onSaved?: () => void) {
    setSaving(true);
    setMessage("");
    try {
      const result = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...data, reviewer }) });
      if (!result.ok) {
        const failure = await result.json();
        throw Error(failure.error);
      }
      if (url === pageUrl) saveLocal(draftKey, null);
      if (url === reviewUrl) saveLocal(sessionKey + ":boundary:" + id, null);
      setMessage("تم حفظ قرار المراجعة.");
      onSaved?.();
      setRevision((previous) => previous + 1);
    } catch (error) {
      setMessage(error instanceof Error && error.message === "source_unreviewed" ? "اعتمد جميع صفحات الدرس أولا."
        : "تعذر حفظ المراجعة. تحقق من اسم المراجع والنص وحدود الصفحات.");
    } finally {
      setSaving(false);
    }
  }

  const visible = record?.pdfPage === page ? record : undefined;
  const reconstruction = visible?.reconstruction;
  const fastMode = Boolean(fast && reconstruction && !reconstruction.rejection);
  const acceptedAny = Object.values(proposalDecisions).some((value) => value !== "reject");
  const pureDraft = fastMode && ((!acceptedAny && edited === reconstruction?.reconstructedText) || edited === repairPreview);
  const clean = !!(visible && reconstruction && !reconstruction.rejection && !reconstruction.replacementsAfter &&
    !visible.proposals.length && !visible.reviewFlags.includes("MATH_EXTRACTION_REVIEW_REQUIRED") &&
    !visible.reviewFlags.includes("LAYOUT_REVIEW_REQUIRED") && edited === reconstruction.reconstructedText);
  const approvalNote = note.trim() || (pureDraft && (compared || clean) ? "Compared reconstructed page against the official PDF." : "");
  const issuePages = overview?.pageStates.filter((p) => ({
    replacement: p.replacements > 0, private: p.privateUse > 0, chemistry: p.chemistry,
    math: p.math, figures: p.figures, pending: p.reviewStatus !== "HUMAN_REVIEWED", reviewed: p.reviewStatus === "HUMAN_REVIEWED",
  })[filter]).sort((a, b) => a.priority - b.priority || a.pdfPage - b.pdfPage).map((p) => p.pdfPage) ?? [];
  const inLessonIssues = source ? issuePages.filter((number) => source.startPdfPage <= number && number <= source.endPdfPage) : [];
  const orderedIssues = source ? inLessonIssues : issuePages;
  const currentIssue = orderedIssues.indexOf(page);
  const nextIssue = orderedIssues[currentIssue + 1] ?? (orderedIssues.length > 1 ? orderedIssues[0] : undefined);
  const prevIssue = currentIssue > 0 ? orderedIssues[currentIssue - 1] : orderedIssues.length > 1 ? orderedIssues.at(-1) : undefined;
  const nextLesson = overview?.lessons.find((lesson) => lesson.startPdfPage > (source?.startPdfPage ?? page));
  const pageConfirmed = (!visible?.reviewFlags.includes("MATH_EXTRACTION_REVIEW_REQUIRED") || notationVerified) &&
    (!visible?.visualReferences.length || visualContextResolved) &&
    (!visible?.reviewFlags.includes("LAYOUT_REVIEW_REQUIRED") || layoutVerified) &&
    (!visible?.page73Candidate || (tablesVerified && visual === "REQUIRED" && (candidateDecision === "edit" ||
      (candidateDecision === "accept" && edited === visible.page73Candidate.text)))) &&
    (visible?.proposals.every((entry) => !!proposalDecisions[entry.start] &&
      (proposalDecisions[entry.start] !== "edit" || typeof proposalEdits[entry.start] === "string")) ?? false) &&
    !!visual && !/[\uFFFD\p{Co}]/u.test(edited);
  const disabled = saving || !reviewer.trim();
  const currentUnit = overview?.units.find((unit) => unit.id === source?.unitId);
  const lessonIndex = overview?.lessons.findIndex((lesson) => lesson.id === id) ?? -1;
  const lessonPages = overview?.pageStates.filter((item) => source &&
    item.pdfPage >= source.startPdfPage && item.pdfPage <= source.endPdfPage) ?? [];
  const pendingPages = lessonPages.filter((item) => item.reviewStatus !== "HUMAN_REVIEWED")
    .sort((a, b) => a.priority - b.priority || a.pdfPage - b.pdfPage);
  const nextInLesson = pendingPages.find((item) => item.pdfPage !== page);
  const imageUrl = "/__dev/grounding/page?" + params;
  const cropAvailable = [2, 8, 26, 52, 73, 80, 81].includes(page);
  const focusReviewPage = () => reviewPageSection.current?.scrollIntoView({ block: "start" });

  function reviewNext(afterApproval = false) {
    const first = pendingPages[0];
    const unresolved = afterApproval ? nextInLesson : first?.priority === 0 ? first : nextInLesson ?? first;
    if (unresolved) {
      setPage(unresolved.pdfPage);
      focusReviewPage();
    } else if (source && (!afterApproval && approval?.status === "HUMAN_REVIEWED")) {
      const all = overview?.lessons ?? [];
      const next = [...all.slice(lessonIndex + 1), ...all.slice(0, lessonIndex)]
        .find((lesson) => overview?.approvals[lesson.id]?.status !== "HUMAN_REVIEWED");
      if (next) {
        selectLesson(next);
        focusReviewPage();
      }
    } else {
      boundarySection.current?.focus();
      boundarySection.current?.scrollIntoView({ block: "center" });
    }
  }

  function submitPage(advance = false) {
    void save(pageUrl, { action: "approve", reviewedText: edited, note: approvalNote, compared: compared || clean,
      reconstructionHash: reconstruction?.reconstructedTextHash, candidateHash: visible?.currentCandidateHash,
      structuredCandidateFingerprint: reconstruction?.structuredCandidate?.fingerprint,
      page73Decision: candidateDecision, proposalDecisions, proposalEdits, layoutVerified,
      structuredTablesVerified: tablesVerified, visualDependency: visual === "REQUIRED", visualDependencyLevel: visual,
      notationVerified, visualContextResolved }, advance ? () => reviewNext(true) : undefined);
  }

  useEffect(() => {
    function shortcut(event: KeyboardEvent) {
      if (event.repeat || event.altKey || event.ctrlKey || event.metaKey ||
          (event.target instanceof HTMLElement && event.target.closest("input, textarea, select, [contenteditable=true]"))) return;
      const key = event.key.toLowerCase();
      if (key === "a") approveButton.current?.click();
      else if (key === "e") setEditingFast(true);
      else if (key === "n") reviewNext();
      else if (key === "p" && page > (source?.startPdfPage ?? 1)) setPage(page - 1);
      else if (key === "+" || key === "=") setZoom(true);
      else if (key === "-") setZoom(false);
      else if (key === "r") {
        const pending = visible?.proposals.find((entry) => !proposalDecisions[entry.start]);
        if (pending) void previewProposal(pending.start, "reject");
        else if (visible?.page73Candidate) {
          editText(reconstruction?.reconstructedText ?? visible.normalizedText);
          setCandidateDecision("reject");
        }
      } else return;
      event.preventDefault();
    }
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  });

  return <main className="workspace" dir="rtl" style={{ maxWidth: 1440, margin: "auto", padding: 24 }}>
    <h1>مراجعة نص الكتاب وحدود الدروس</h1>
    <p role="status">{message}</p>
    {overview && <>
      <section className="panel">
        <h2>{overview.bookTitle}</h2>
        <p><bdi>{book}</bdi> · <bdi>{overview.rights}</bdi></p>
        <p>{overview.units.length} وحدات · {overview.lessons.length} دروس · {Object.values(overview.approvals).filter((entry) => entry.status === "HUMAN_REVIEWED").length} دروس معتمدة</p>
        <p>صفحات الكتاب المراجعة {overview.progress.pagesReviewed}/{overview.pageCount} · صفحات الدروس المراجعة {overview.progress.lessonPagesReviewed}/{overview.progress.lessonPages} · الدروس المعتمدة {overview.progress.lessonsApproved}/{overview.lessons.length}</p>
        <p>داخل الدروس: رموز الاستبدال {overview.progress.candidateReplacementRemaining} · الرموز الخاصة {overview.progress.privateUseRemaining} · صفحات الرموز العلمية المتبقية {overview.progress.notationRemaining} · الصفحات المحجوبة {overview.progress.blocked}</p>
        <p>نصوص الدروس المعتمدة {overview.progress.textApproved}/{overview.lessons.length} · الحدود المعتمدة {overview.progress.boundariesApproved}/{overview.lessons.length} · الدروس الجاهزة {overview.progress.productionReady}/{overview.lessons.length} · المفعلة {overview.progress.activeLessons} · صفحات التخطيط المتبقية {overview.progress.layoutRemaining}</p>
        <p>التصحيحات: {overview.correctionCounts.proposed} مقترح · {overview.correctionCounts.approved} مقبول · {overview.correctionCounts.rejected} مرفوض · {overview.correctionCounts.edited} محرر · {overview.correctionCounts.pending} معلق</p>
        <p>الترميز {overview.progress.notationTotal - overview.progress.notationRemaining}/{overview.progress.notationTotal} · ترتيب النص {overview.progress.layoutTotal - overview.progress.layoutRemaining}/{overview.progress.layoutTotal}</p>
        {overview.activationReady
          ? <aside><strong dir="ltr">PILOT ACTIVATION READY</strong>
            <p>الصفحات {overview.progress.lessonPagesReviewed}/78 · الحدود {overview.progress.boundariesApproved}/13 · الدروس {overview.progress.textApproved}/13 · الاستبدال والترميز والترتيب: 0</p></aside>
          : <button className="primary" onClick={() => reviewNext()}>راجع العنصر التالي</button>}
        <label>اسم المراجع<input value={reviewer} onChange={(event) => setReviewer(event.target.value)} maxLength={120} /></label>
      </section>
      <section className="panel">
        <label>انتقال إلى درس<select value={id} onChange={(event) => {
          const lesson = overview.lessons.find((entry) => entry.id === event.target.value);
          if (lesson) selectLesson(lesson);
        }}>
          {overview.units.map((unit) => <optgroup key={unit.id} label={unit.titleAr}>
            {overview.lessons.filter((lesson) => lesson.unitId === unit.id).map((lesson) =>
              <option key={lesson.id} value={lesson.id}>{lesson.titleAr}</option>)}
          </optgroup>)}
        </select></label>
        {source && <fieldset ref={boundarySection} tabIndex={-1} disabled={saving} className="config-fieldset">
          <legend>{currentUnit?.titleAr} · الدرس {lessonIndex + 1} من {overview.lessons.length}</legend>
          <p>الصفحات الفعلية <bdi dir="ltr">{source.startPdfPage}–{source.endPdfPage}</bdi> · راجعت {lessonPages.length - pendingPages.length}/{lessonPages.length}</p>
          {pendingPages.length === 0 && <p role="status">اكتملت مراجعة النص. راجع حدود الدرس بصورة منفصلة.</p>}
          <p><bdi>{source.id} · {approval?.status} · {source.confidence}</bdi> · صفحات الكتاب <bdi dir="ltr">{source.startPrintedPage}–{source.endPrintedPage}</bdi></p>
          <details>
            <summary>معاينة حدود الدرس</summary>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(130px, 1fr))", gap: 12 }}>
              {[
                { label: "نهاية الدرس السابق", page: overview.lessons[lessonIndex - 1]?.endPdfPage ?? source.startPdfPage - 1 },
                { label: "أول صفحة في الدرس", page: draft.startPdfPage },
                { label: "آخر صفحة في الدرس", page: draft.endPdfPage },
                { label: "بداية الدرس التالي", page: nextLesson?.startPdfPage ?? source.endPdfPage + 1 },
              ].filter(({ page }) => page > 0 && page <= overview.pageCount).map(({ label, page }) => <figure key={label} style={{ margin: 0 }}>
                <figcaption>{label} · {page}</figcaption>
                <a href={imageUrl + "&page=" + page + "&zoom=high"} target="_blank" rel="noreferrer">
                  <img loading="lazy" alt={label} style={{ width: "100%" }} src={imageUrl + "&page=" + page} />
                </a>
              </figure>)}
            </div>
          </details>
          <button aria-expanded={adjustBoundary} onClick={() => setAdjustBoundary(!adjustBoundary)}>ضبط الحدود</button>
          {adjustBoundary && <div className="portal-filters curriculum-fields">
            <label>عنوان الدرس<input readOnly={!!source.aliasesAr?.length} value={draft.titleAr} onChange={(event) => { editBoundary({ ...draft, titleAr: event.target.value }); }} /></label>
            <label>بداية الدرس في الملف<input type="number" min="1" max={overview.pageCount} value={draft.startPdfPage} onChange={(event) => { editBoundary({ ...draft, startPdfPage: Number(event.target.value) }); }} /></label>
            <label>نهاية الدرس في الملف<input type="number" min="1" max={overview.pageCount} value={draft.endPdfPage} onChange={(event) => { editBoundary({ ...draft, endPdfPage: Number(event.target.value) }); }} /></label>
          </div>}
          <label className="check"><input type="checkbox" checked={boundariesChecked} onChange={(event) => editBoundary(draft, event.target.checked)} />راجعت الوحدة والعنوان وحد البداية والنهاية واستبعاد الدرس التالي</label>
          <div className="wizard-actions">
            <button disabled={disabled} onClick={() => void save(reviewUrl, { ...draft, status: "REJECTED" })}>رفض الدرس</button>
            <button className="primary" disabled={disabled || !boundariesChecked || pendingPages.length > 0} onClick={() => void save(reviewUrl, { ...draft, status: "HUMAN_REVIEWED", boundaryApproved: boundariesChecked, titleApproved: boundariesChecked })}>اعتماد الدرس وحدوده</button>
          </div>
        </fieldset>}
      </section>
      <section className="panel" ref={reviewPageSection}>
        <div className="portal-filters curriculum-fields">
          <label>صفحات الدرس<select value={lessonPages.some((item) => item.pdfPage === page) ? page : ""} onChange={(event) => setPage(Number(event.target.value))}>
            <option value="" disabled>اختر صفحة</option>
            {lessonPages.map((item) => <option key={item.pdfPage} value={item.pdfPage}>{item.pdfPage} {item.reviewStatus === "HUMAN_REVIEWED" ? "✓" : ""}</option>)}
          </select></label>
          <label>صفحة الملف<input type="number" min="1" max={overview.pageCount} value={page || ""}
            onChange={(event) => setPage(Number(event.target.value))} /></label>
          <button onClick={() => setPage(page - 1)} disabled={page <= (source?.startPdfPage ?? 1)}>السابقة</button>
          <button onClick={() => setPage(page + 1)} disabled={page >= (source?.endPdfPage ?? overview.pageCount)}>التالية</button>
          <label>تصفية المشكلات<select value={filter} onChange={(event) => { setFilter(event.target.value as keyof typeof filters); }}>
            {Object.entries(filters).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select></label>
          <button onClick={() => prevIssue && setPage(prevIssue)} disabled={!prevIssue}>المشكلة السابقة</button>
          <button onClick={() => nextIssue && setPage(nextIssue)} disabled={!nextIssue}>المشكلة التالية</button>
          <button onClick={() => nextLesson && selectLesson(nextLesson)} disabled={!nextLesson}>الدرس التالي</button>
        </div>
        {visible && <>
          <p>الصفحة المطبوعة {visible.printedPage ?? "بلا رقم"} · <bdi>{visible.extractionStatus} · {visible.reviewStatus}</bdi></p>
          {reconstruction && <p>
            <button aria-pressed={fastMode} disabled={!!reconstruction.rejection}
              onClick={() => setFast(!fast)}>المراجعة السريعة</button>
            {reconstruction.rejection ? <> · أعيد النص للمراجعة الكاملة · {reconstruction.rejection.note}</>
              : <> · {reconstruction.fontRepairsApplied} علامات مستعادة · {reconstruction.replacementsAfter} علامات تحتاج إلى مراجعة</>}
          </p>}
          <p><bdi>{(fastMode ? reconstruction?.issues : [...visible.issues, ...visible.reviewFlags])?.join(" · ")}</bdi></p>
          {visible.visualAuditNote && <p dir="ltr">{visible.visualAuditNote}</p>}
          <div dir="ltr" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 290px), 1fr))", gap: 16 }}>
            <div dir="rtl"><h2>صورة الصفحة</h2>
              <button aria-pressed={zoom} onClick={() => setZoom(!zoom)}>{zoom ? "عرض الصفحة كاملة" : "تكبير عالي الدقة"}</button>
              <div dir="ltr" style={{ overflow: "auto", maxHeight: 620 }}>
                <img alt="معاينة صفحة الكتاب" style={{ width: zoom ? "1250px" : "100%", maxWidth: "none" }}
                  src={`/__dev/grounding/page?${params}&page=${page}${zoom ? "&zoom=high" : ""}`} />
              </div>
            </div>
            {!fastMode && <div dir="rtl"><h2>النص المطبع</h2><Highlighted text={visible.normalizedText} /></div>}
            <div dir="rtl"><h2>{fastMode ? "النص المستعاد" : "النص المراجع"}</h2>
              {fastMode && !reconstruction?.structuredCandidate && <button onClick={() => setEditingFast(!editingFast)}>{editingFast ? "عرض الفروق فقط" : "تحرير"}</button>}
              {(!fastMode || (editingFast && !reconstruction?.structuredCandidate)) && <textarea aria-label="تحرير النص المراجع" dir="rtl" style={{ ...textStyle, width: "100%", minHeight: 440 }}
                value={edited} onChange={(event) => {
                  editText(event.target.value);
                  if (visible.page73Candidate && candidateDecision === "accept") setCandidateDecision("edit");
                }} />}
              {fastMode && !editingFast && <>
                {reconstruction?.structuredCandidate ? <section aria-label="التمثيل البنيوي للصفحة">
                  <p><strong>مرشح مراجعة بنيوي v2</strong> · البصمة <bdi dir="ltr">{reconstruction.structuredCandidate.fingerprint}</bdi></p>
                  <h3>النص النثري</h3>
                  {reconstruction.structuredCandidate.blocks.filter((block) => block.type === "prose" || block.type === "caption").map((block, index) =>
                    <pre key={`prose-${index}`} dir="rtl" style={textStyle}>{block.text}</pre>)}
                  <h3>تسميات الشكل</h3>
                  <ol>{reconstruction.structuredCandidate.blocks.filter((block) => block.type === "figure_label").map((block, index) =>
                    <li key={`label-${index}`}><bdi>{block.text}</bdi><br /><small dir="ltr">bbox: {block.bbox?.join(", ")} · {block.figureId ?? "unassigned"}</small></li>)}</ol>
                  {reconstruction.structuredCandidate.blocks.some((block) => !["prose", "caption", "figure_label", "ambiguous_figure_text"].includes(block.type)) && <>
                    <h3>محتوى منظم آخر</h3>
                    {reconstruction.structuredCandidate.blocks.filter((block) => !["prose", "caption", "figure_label", "ambiguous_figure_text"].includes(block.type)).map((block, index) =>
                      <pre key={`structured-${index}`} dir="rtl" style={textStyle}>{block.text}</pre>)}
                  </>}
                  {reconstruction.structuredCandidate.blocks.some((block) => block.type === "ambiguous_figure_text") &&
                    <p role="alert">يوجد نص شكل ملتبس؛ لا تعتمد الصفحة قبل حسمه.</p>}
                </section> : <pre aria-label="نص الاستعادة الحالي" dir="rtl" style={textStyle}>{edited}</pre>}
                {edited !== visible.normalizedText && <TextDiff key={page} before={visible.normalizedText}
                  after={edited} label="سجل تغييرات الاستعادة (يتضمن الرموز المحذوفة)" />}
              </>}
              <p>{visible.reviewStatus === "REVIEW_REQUIRED_AGAIN" ? "تغيرت الأدلة. يلزم إعادة المراجعة." :
                visible.reviewStatus === "HUMAN_REVIEWED" ? "النسخة المعتمدة محفوظة." : "مسودة للمراجعة البشرية"}</p>
              {visible.page73Candidate && <details open>
                <summary>مقترح الصفحة 73 والجدول المرئي</summary>
                <p dir="ltr">{visible.page73Candidate.decision}</p>
                <img loading="lazy" alt="قصاصة الصفحة 73" style={{ maxWidth: "100%", maxHeight: 460 }} src={imageUrl + "&page=73&crop=evidence"} />
                <details><summary>النص المقترح</summary><pre dir="rtl" style={textStyle}>{visible.page73Candidate.text}</pre></details>
                <div className="wizard-actions">
                  <button aria-pressed={candidateDecision === "accept"} onClick={() => {
                    editText(visible.page73Candidate!.text); setCandidateDecision("accept");
                  }}>قبول مسودة الصفحة</button>
                  <button aria-pressed={candidateDecision === "edit"} onClick={() => {
                    editText(visible.page73Candidate!.text); setCandidateDecision("edit"); setEditingFast(true);
                  }}>تحرير مسودة الصفحة</button>
                  <button aria-pressed={candidateDecision === "reject"} onClick={() => {
                    editText(reconstruction?.reconstructedText ?? visible.normalizedText); setCandidateDecision("reject");
                  }}>رفض مسودة الصفحة</button>
                </div>
                {visible.page73Candidate.structuredTables.map((table) => <table key={table.page}>
                  <thead><tr>{table.headers.map((header) => <th key={header}>{header}</th>)}</tr></thead>
                  <tbody>{table.rows.map((row) => <tr key={row.join("|")}>{row.map((cell) => <td dir="ltr" key={cell}>{cell}</td>)}</tr>)}</tbody>
                </table>)}
              </details>}
              {!!visible.proposals.length && <details open><summary>قرارات التصحيحات المقترحة</summary>
                {visible.proposals.map((proposal, index) => <div key={proposal.start}>
                  <p><bdi>{proposal.original} → {proposal.replacement || "∅"}</bdi></p>
                  <small dir="ltr">{proposal.reason}</small>
                  <select id={`proposal-${proposal.start}`} aria-label={`قرار التصحيح ${proposal.start}`} value={proposalDecisions[proposal.start] ?? ""}
                    onChange={(event) => void previewProposal(proposal.start, event.target.value as ProposalDecision)}>
                    <option value="" disabled>بانتظار القرار</option><option value="accept">قبول</option><option value="reject">رفض</option><option value="edit">تحرير</option>
                  </select>
                  {proposalDecisions[proposal.start] === "edit" && <textarea aria-label="النص البديل للتصحيح"
                    maxLength={2000} value={proposalEdits[proposal.start] ?? ""}
                    onChange={(event) => void previewProposal(proposal.start, "edit", event.target.value)} />}
                  <button onClick={() => {
                    void previewProposal(proposal.start, "accept");
                    const next = visible.proposals[index + 1];
                    if (next) document.getElementById(`proposal-${next.start}`)?.focus();
                  }}>قبول ثم التالي</button>
                </div>)}
                {repairPreview !== undefined && <button onClick={() => editText(repairPreview)}>تحميل التصحيحات المقبولة</button>}
              </details>}
              {!fastMode && <details><summary>عرض علامات المسودة</summary><Highlighted text={edited} /></details>}
            </div>
          </div>
          <details><summary>النص الخام</summary><Highlighted text={visible.rawText} /></details>
          <TextDiff before={visible.rawText} after={visible.normalizedText} label="الفرق بين الخام والمطبع" />
          {!fastMode && <TextDiff before={visible.normalizedText} after={edited} label="الفرق بين المطبع والنص المراجع" />}
          {page !== 73 && cropAvailable && (visible.proposals.length > 0 || visible.reviewFlags.includes("MATH_EXTRACTION_REVIEW_REQUIRED")) &&
            <details><summary>قصاصة مرجعية للتصحيحات والترميز</summary>
              <img loading="lazy" alt="قصاصة من الصفحة المطبوعة" style={{ maxWidth: "100%" }} src={imageUrl + "&page=" + page + "&crop=evidence"} />
            </details>}
          {!clean && <label className="check"><input type="checkbox" checked={compared}
            onChange={(event) => setCompared(event.target.checked)} />قارنت نص هذه الصفحة بالصورة المطبوعة</label>}
          {!visible.reviewFlags.includes("LAYOUT_REVIEW_REQUIRED") && <small>ترتيب النص: لا مشكلة مسجلة · </small>}
          {!visible.reviewFlags.includes("MATH_EXTRACTION_REVIEW_REQUIRED") && <small>الترميز: لا مشكلة مسجلة</small>}
          {visible.reviewFlags.includes("LAYOUT_REVIEW_REQUIRED") && <label className="check">
            <input type="checkbox" checked={layoutVerified} onChange={(event) => setLayoutVerified(event.target.checked)} />تحققت من ترتيب النص والأسئلة والجداول</label>}
          {visible.page73Candidate && <label className="check"><input type="checkbox" checked={tablesVerified}
            onChange={(event) => setTablesVerified(event.target.checked)} />قارنت صفوف وأعمدة الجدول بالصورة المطبوعة</label>}
          {(visible.hasFigures || visible.visualReferences.length > 0 || !!visible.page73Candidate) && <label>الاعتماد على الصورة
            <select value={visual} onChange={(event) => setVisual(event.target.value as VisualDependency)}>
              <option value="" disabled>اختر التصنيف</option>
              <option value="NONE">مستقل عن الصورة</option>
              <option value="SUPPORTING">الصورة داعمة</option>
              <option value="REQUIRED">الصورة ضرورية</option>
            </select>
          </label>}
          {visible.reviewFlags.includes("MATH_EXTRACTION_REVIEW_REQUIRED") && !cropAvailable &&
            <button onClick={() => setZoom(true)}>تكبير الصفحة لمراجعة الترميز</button>}
          {visible.reviewFlags.includes("MATH_EXTRACTION_REVIEW_REQUIRED") && <label className="check">
            <input type="checkbox" checked={notationVerified} onChange={(event) => setNotation(event.target.checked)} />تحققت من الرموز والمعادلات مقابل الصفحة المطبوعة</label>}
          {!!visible.visualReferences.length && <label className="check">
            <input type="checkbox" checked={visualContextResolved} onChange={(event) => setContextResolved(event.target.checked)} />تحققت من النص المرتبط بالأشكال وسجلت ما يتطلب الصورة</label>}
          <label>ملاحظة المراجعة<input value={note} onChange={(event) => setNote(event.target.value)} maxLength={1500} /></label>
          <div className="wizard-actions">
            <button disabled={disabled || !note.trim()} onClick={() => void save(pageUrl, { action: "block", note, visualDependency: visual === "REQUIRED" })}>تعليم مشكلة وحجب الصفحة</button>
            {fastMode && <button disabled={disabled || !note.trim()} onClick={() => void save(
              "/__dev/grounding/reconstruction?" + params + "&page=" + page, { note })}>رفض الاستعادة</button>}
            <button ref={approveButton} className="primary"
              disabled={disabled || !pageConfirmed || !(compared || clean) || !reconstruction || (edited !== visible.normalizedText && !approvalNote)}
              onClick={() => submitPage(true)}>اعتماد الصفحة</button>
          </div>
        </>}
      </section>
    </>}
  </main>;
}
