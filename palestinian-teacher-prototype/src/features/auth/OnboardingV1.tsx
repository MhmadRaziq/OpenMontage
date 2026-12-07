/**
 * Fresh Teacher Onboarding V1
 *
 * 5-step flow:
 * 1. الصف (Grade)
 * 2. المسار/التخصص (Track/Specialization) — if needed
 * 3. المواد التي يدرسها (Subjects taught)
 * 4. الفصل الدراسي (Semester)
 * 5. دخول المنصة (Enter platform)
 *
 * Requirements:
 * - Multiple grades/subjects supported
 * - Persist teacher selections
 * - Practical Training and Smartphone Applications remain separate
 * - Automatically load correct books + assessment rules
 * - Never ask teacher to select a book if mapped
 * - Hide GroundingPack/source technical states
 * - New teacher: Recent/Saved/History/Preferences = empty
 * - Onboarding shown once; editable later in Settings
 * - Mobile + desktop
 * - No provider calls
 */
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Check, GraduationCap, School, BookOpen, Calendar, CheckCircle } from "lucide-react";
import { useTeachingChoices } from "../../data/use-teacher-curriculum";
import { cleanArabic, decodeTeachingPath, encodeTeachingPath, type Label } from "../../data/teacher-curriculum";
import { type TeacherAccount, type TeacherSetup } from "./model";

const headings = [
  ["ما الصف الذي تدرسه؟", "سنخصص المحتوى والأدوات للصف المحدد."],
  ["ما المسار/التخصص؟", "اختر المسار التعليمي إن وجد (صناعي، مهني، عام، إلخ)."],
  ["ما المواد التي تدرسها؟", "اختر مادة أو أكثر — سيتم تحميل الكتاب الصحيح تلقائيًا."],
  ["ما الفصل الدراسي؟", "الفصل الأول أو الثاني أو سنوي."],
  ["أهلاً بك في منصة المعلم", "اضغط \"ابدأ الآن\" للدخول إلى مساحة العمل."],
] as const;
const numbers = ["١", "٢", "٣", "٤", "٥"];

function OnboardingArtV1({ step }: { step: number }) {
  const Central = step === 1 ? GraduationCap : step === 2 ? School : step === 3 ? BookOpen : step === 4 ? Calendar : CheckCircle;
  return <aside className={`auth-art onboarding-art auth-art-step-${step}`} aria-hidden="true">
    <div className="onboard-orbit orbit-outer" />
    <div className="onboard-orbit orbit-inner" />
    <div className="onboard-art-center">
      <Central size={100} strokeWidth={1.2} />
      <span className="onboard-art-line" />
    </div>
    {step < 5 && <>
      <div className="onboard-float float-upper"><div className="onboard-float-icon" style={{ background: step === 1 ? "var(--blue-500)" : step === 2 ? "var(--violet-500)" : step === 3 ? "var(--mint-500)" : "var(--rose-500)" }} /></div>
      <div className="onboard-float float-lower"><div className="onboard-float-icon" style={{ background: step === 1 ? "var(--mint-500)" : step === 2 ? "var(--rose-500)" : step === 3 ? "var(--blue-500)" : "var(--violet-500)" }} /></div>
    </>}
  </aside>;
}

interface OnboardingV1Props {
  account: TeacherAccount;
  save: (setup: TeacherSetup) => Promise<void>;
}

export function OnboardingV1({ account, save }: OnboardingV1Props) {
  const {choices,error:catalogError}=useTeachingChoices();

  const [setup, setSetup] = useState<TeacherSetup>(() => ({
    ...account.setup,
    step: account.setup.completed ? 5 : account.setup.step,
  }));

  const [busy, setBusy] = useState(false);
  const [onboardError, setOnboardError] = useState("");
  const heading = useRef<HTMLHeadingElement>(null);

  const [gradeId, setGradeId] = useState("");
  const [branchId, setBranchId] = useState("");
  const [specializationId, setSpecializationId] = useState("");
  const [subjectIds, setSubjectIds] = useState<string[]>([]);
  const [semester, setSemester] = useState<string>("");

  const unique=(rows:(Label|undefined)[])=>[...new Map(rows.flatMap(row=>row?[[row.id,row] as const]:[])).values()];
  const grades=unique((choices??[]).map(c=>c.grade));
  const branchRows=(choices??[]).filter(c=>c.grade.id===gradeId);
  const branches=unique(branchRows.map(c=>c.branch)),branch=branches.find(b=>b.id===branchId);
  const specialtyRows=branchRows.filter(c=>c.branch?.id===(branchId||undefined));
  const specializations=unique(specialtyRows.map(c=>c.specialization));
  const subjects=unique(specialtyRows.filter(c=>c.specialization?.id===(specializationId||undefined)).map(c=>c.subject));

  const step = setup.step;

  useEffect(() => {
    // Initialize from existing setup
    if (account.setup.teachingPairs.length > 0) {
      const first=decodeTeachingPath(account.setup.teachingPairs[0]);
      setGradeId(first.gradeId??'');setBranchId(first.branchId??'');setSpecializationId(first.specializationId??'');
      setSubjectIds([...new Set(account.setup.teachingPairs.map(p=>decodeTeachingPath(p).subjectId).filter((s):s is string=>!!s))]);
    }
  }, []);

  const [title, description] = headings[step - 1];

  useEffect(() => { heading.current?.focus(); }, [step]);

  async function advance(nextStep: number, finish: boolean) {
    if (busy) return;
    setBusy(true);
    setOnboardError("");

    // Validate current step
    let valid = true;
    if (step === 1 && !gradeId) { valid = false; setOnboardError("اختر صفًا للمتابعة."); }
    else if (step === 2 && branches.length > 0 && !branchId) { valid = false; setOnboardError("اختر فرعًا/مسارًا للمتابعة."); }
    else if (step === 3 && subjectIds.length === 0) { valid = false; setOnboardError("اختر مادة واحدة على الأقل."); }
    else if (step === 4 && !semester) { valid = false; setOnboardError("اختر فصلًا دراسيًا."); }

    if (!valid) { setBusy(false); return; }

    // Build teachingPairs from selections
    let teachingPairs = [...setup.teachingPairs];
    if (step === 1) {
      teachingPairs = teachingPairs.filter(p => !p.startsWith(gradeId + "/"));
    }
    if (step === 2) {
      teachingPairs = teachingPairs.filter(p => !p.startsWith(gradeId + "/" + branchId));
    }
    if (step === 3) {
      teachingPairs = teachingPairs.filter(p => !p.startsWith(gradeId + "/" + branchId + "/" + specializationId));
      const newPairs = subjectIds.map(subjectId =>
        encodeTeachingPath({ gradeId, subjectId, branchId: branchId || undefined, specializationId: specializationId || undefined })
      );
      teachingPairs = [...teachingPairs.filter(p => !subjectIds.some(s => p.includes(s))), ...newPairs];
    }
    if (step === 4) {
      // Semester is stored in activeScope, not teachingPairs
    }

    const next = {
      ...setup,
      step: nextStep,
      completed: finish,
      role: setup.role??"school_teacher",
      teachingPairs,
    };

    try {
      // The welcome screen is UI-only; persisted profile progress uses the existing four-stage schema.
      await save({...next,step:Math.min(next.step,4)});
      if (finish) {
        location.replace("/app");
      } else {
        setSetup(next);
      }
    } catch {
      setOnboardError("تعذر حفظ التغييرات. حاول المتابعة مرة أخرى.");
    } finally {
      setBusy(false);
    }
  }

  if (catalogError) return <main className="auth-page auth-centered"><div className="auth-status" role="status">تعذر تحميل المنهاج.</div></main>;
  if (!choices) return <main className="auth-page auth-centered"><div className="auth-status" role="status">جارٍ تحميل المنهاج...</div></main>;

  // If onboarding completed, redirect to app
  if (setup.completed && step === 5) {
    return <><script dangerouslySetInnerHTML={{ __html: "location.replace('/app');" }} /></>;
  }

  return <main className="auth-page">
    <div className="auth-panel onboarding-panel">
      <div className="auth-content">
        <div className="auth-progress">
          <ol aria-label="خطوات إعداد الحساب">
            {numbers.map((number, index) => <li key={number} className={index + 1 < step ? "complete" : ""}
              aria-current={index + 1 === step ? "step" : undefined}>
              {index + 1 < step ? <Check size={17} aria-label={`اكتملت الخطوة ${number}`} /> : number}
            </li>)}
          </ol>
          <span>الخطوة {numbers[step - 1]} من ٥</span>
        </div>
        <section className="onboard-step" aria-labelledby="onboard-title">
          <div className="auth-heading">
            <h1 id="onboard-title" ref={heading} tabIndex={-1}>{title}</h1>
            <p>{description}</p>
          </div>
          <fieldset className="onboard-fields" disabled={busy} aria-label={title}>
            {/* Step 1: Grade */}
            {step === 1 && <div className="onboard-options">
              {grades.map((g) => <button type="button" key={g.id}
                className="onboard-option" aria-pressed={gradeId === g.id} onClick={() => { setGradeId(g.id); setBranchId(""); setSpecializationId(""); }}>
                <GraduationCap size={24} className="onboard-icon" />
                <span>{cleanArabic(g.label)}</span>
                {gradeId === g.id && <Check className="onboard-check" size={18} />}
              </button>)}
            </div>}

            {/* Step 2: Branch/Specialization */}
            {step === 2 && <div className="onboard-section">
              {branches.length === 0 && <p className="onboard-note">هذا الصف لا يحتوي على فروع/مسارات. سيتم تخطي هذه الخطوة.</p>}
              {branches.map((b: any) => <button type="button" key={b.id}
                className="onboard-option" aria-pressed={branchId === b.id} onClick={() => { setBranchId(b.id); setSpecializationId(""); }}>
                <School size={24} className="onboard-icon" />
                <span>{cleanArabic(b.label)}</span>
                {branchId === b.id && <Check className="onboard-check" size={18} />}
              </button>)}
              {branch && specializations.length > 0 && <>
                <div className="onboard-label">التخصص</div>
                <div className="onboard-chips" role="group">
                  {specializations.map((s: any) => <button type="button" key={s.id}
                    className="onboard-chip" aria-pressed={specializationId === s.id} onClick={() => setSpecializationId(s.id)}>
                    {cleanArabic(s.label)} {specializationId === s.id && <Check size={14} />}
                  </button>)}
                </div>
              </>}
            </div>}

            {/* Step 3: Subjects */}
            {step === 3 && <div className="onboard-section">
              <div className="onboard-label">اختر مادة أو أكثر</div>
              <div className="onboard-chips" role="group" aria-label="المواد">
                {subjects.map((subject: any) => <button type="button" key={subject.id}
                  className={`onboard-chip ${subjectIds.includes(subject.id) ? "selected" : ""}`} aria-pressed={subjectIds.includes(subject.id)}
                  onClick={() => setSubjectIds(prev => prev.includes(subject.id) ? prev.filter(id => id !== subject.id) : [...prev, subject.id])}>
                  {cleanArabic(subject.label)} {subjectIds.includes(subject.id) && <Check size={14} />}
                </button>)}
              </div>
              {subjectIds.length === 0 && <p className="onboard-hint">اختر مادة واحدة على الأقل للمتابعة.</p>}
            </div>}

            {/* Step 4: Semester */}
            {step === 4 && <div className="onboard-section">
              <div className="onboard-label">الفصل الدراسي</div>
              <div className="onboard-options">
                <button type="button" className={`onboard-option ${semester === "1" ? "selected" : ""}`}
                  aria-pressed={semester === "1"} onClick={() => setSemester("1")}>
                  <Calendar size={24} className="onboard-icon" />
                  <span>الفصل الدراسي الأول</span>
                  {semester === "1" && <Check className="onboard-check" size={18} />}
                </button>
                <button type="button" className={`onboard-option ${semester === "2" ? "selected" : ""}`}
                  aria-pressed={semester === "2"} onClick={() => setSemester("2")}>
                  <Calendar size={24} className="onboard-icon" />
                  <span>الفصل الدراسي الثاني</span>
                  {semester === "2" && <Check className="onboard-check" size={18} />}
                </button>
                <button type="button" className={`onboard-option ${semester === "year" ? "selected" : ""}`}
                  aria-pressed={semester === "year"} onClick={() => setSemester("year")}>
                  <Calendar size={24} className="onboard-icon" />
                  <span>سنوي (الفصلان)</span>
                  {semester === "year" && <Check className="onboard-check" size={18} />}
                </button>
              </div>
            </div>}

            {/* Step 5: Welcome */}
            {step === 5 && <div className="onboard-section onboard-welcome">
              <div className="welcome-content">
                <CheckCircle size={64} className="welcome-icon" />
                <h2>أهلاً بك في منصة المعلم</h2>
                <p>تم إعداد ملفك التعليمي بنجاح. يمكنك الآن:</p>
                <ul className="welcome-list">
                  <li>إنشاء أوراق عمل واختبارات من المنهاج الفلسطيني</li>
                  <li>الوصول للكتب المدرسية مباشرة</li>
                  <li>إدارة خطط الدروس والموارد</li>
                </ul>
              </div>
            </div>}
          </fieldset>
        </section>
        {onboardError && <p className="auth-error" role="alert">{onboardError}</p>}
        <footer className="onboard-actions">
          {step === 1 ? <button className="auth-secondary" disabled={busy} onClick={() => void advance(2, false)}>تخطي الآن</button>
            : <button className="auth-secondary" disabled={busy} onClick={() => void advance(step - 1, false)}><ArrowRight size={16} /> رجوع</button>}
          {step > 1 && step < 5 && <button className="auth-text" disabled={busy} onClick={() => void advance(step + 1, step === 4)}>
            تخطي
          </button>}
          <button className="auth-primary" disabled={busy || (step === 1 && !gradeId) || (step === 2 && branches.length > 0 && !branchId) || (step === 3 && subjectIds.length === 0) || (step === 4 && !semester)}
            onClick={() => void advance(step === 5 ? 5 : Math.min(step + 1, 5), step === 5)}>
            {step === 5 ? "ابدأ الآن" : "متابعة"} <ArrowLeft size={17} />
          </button>
        </footer>
      </div>
      <OnboardingArtV1 step={step} />
    </div>
  </main>;
}