import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft, ArrowRight, BookOpen, Check, ClipboardList, FileText, GraduationCap, LibraryBig,
  MoreHorizontal, Pencil, Presentation, School,
} from "lucide-react";
import { curriculum } from "../../data/curriculum";
import { curriculumFixtureMode } from "../../data/current-curriculum";
import { TeachingAssignments } from "../TeacherCurriculum";
import { iconGlyphs } from "../../icons";
import { FloatingToolIcon, ToolCluster } from "../ProductShowcase";
import { cards } from "../tool-identities";
import { firstResourcePaths, roleLabels, type FirstResource, type Role, type TeacherAccount, type TeacherSetup } from "./model";

const roleIcons = { school_teacher: GraduationCap, private_teacher: Presentation, school_admin: School, other: MoreHorizontal };
const roleAccents = { school_teacher: "blue", private_teacher: "mint", school_admin: "violet", other: "rose" } as const;
const resourceOptions = Object.keys(firstResourcePaths) as FirstResource[];
const headings = [
  ["ما طبيعة عملك؟", "سنخصص تجربتك بناء على طريقة استخدامك للمنصة."],
  ["ماذا تدرس؟", "اختر الصفوف والمواد التي تدرسها لتصل إليها بسرعة."],
  ["مدرستك", "اختياري — يمكن استخدام اسم المدرسة تلقائيا في أوراق العمل والاختبارات وتحضير الدروس."],
  ["أنشئ أول مورد لك", "اختر من أين تريد أن تبدأ."],
] as const;
const numbers = ["١", "٢", "٣", "٤"];

function OnboardingArt({ step }: { step: number }) {
  const Central = step === 1 ? GraduationCap : step === 2 ? LibraryBig : step === 3 ? School : ClipboardList;
  return <aside className={`auth-art onboarding-art auth-art-step-${step}`} aria-hidden="true">
    <div className="onboard-orbit orbit-outer" />
    <div className="onboard-orbit orbit-inner" />
    <div className="onboard-art-center">
      {step === 4 ? <ToolCluster /> : <>
        <Central size={100} strokeWidth={1.2} />
        <span className="onboard-art-line" />
      </>}
    </div>
    {step < 4 && <>
      <div className="onboard-float float-upper"><FloatingToolIcon icon={step === 2 ? BookOpen : FileText} accent="mint" size="lg" rotation={11} /></div>
      <div className="onboard-float float-lower"><FloatingToolIcon icon={step === 3 ? Check : Pencil} accent="violet" size="md" rotation={-13} /></div>
    </>}
  </aside>;
}

export function Onboarding({ account, save }: { account: TeacherAccount; save: (setup: TeacherSetup) => Promise<void> }) {
  const draftKey = `teacher-school-draft:${account.id}`;
  const openTeaching = account.provider === "local" && account.setup.step === 1 && !account.setup.teachingPairs.length &&
    new URLSearchParams(location.search).get("teaching") === "1";
  const [setup, setSetup] = useState<TeacherSetup>(() => ({
    ...account.setup,
    step: openTeaching ? 2 : account.setup.step,
    school: account.setup.step === 3 ? sessionStorage.getItem(draftKey) ?? account.setup.school : account.setup.school,
  }));
  const teachingChoices = curriculumFixtureMode ? curriculum : [];
  const [chosenGrade, setGradeId] = useState("");
  const gradeId = chosenGrade || teachingChoices.find((grade) =>
    account.setup.teachingPairs.some((pair) => pair.startsWith(grade.id + "/")))?.id || "";
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const heading = useRef<HTMLHeadingElement>(null);
  const pending = useRef(Promise.resolve());
  const grade = teachingChoices.find((item) => item.id === gradeId);
  const { step } = setup;
  const [title, description] = headings[step - 1];

  useEffect(() => { heading.current?.focus(); }, [step]);

  function persist(next: TeacherSetup) {
    const write = pending.current.catch(() => undefined).then(() => save(next));
    pending.current = write;
    return write;
  }

  function revise(changes: Partial<TeacherSetup>) {
    const next = { ...setup, ...changes };
    setSetup(next);
    setError("");
    void persist(next).catch(() => setError("تعذر حفظ التغييرات. حاول المتابعة مرة أخرى."));
  }

  async function advance(nextStep: number, finish: boolean, skip = false) {
    if (busy) return;
    setBusy(true);
    setError("");
    const next = {
      ...setup,
      step: nextStep,
      completed: finish,
      resource: finish && skip ? null : setup.resource,
    };
    try {
      await persist(next);
      sessionStorage.removeItem(draftKey);
      if (finish) location.replace(next.resource ? firstResourcePaths[next.resource] : "/app");
      else setSetup(next);
    } catch {
      setError("تعذر حفظ التغييرات. حاول المتابعة مرة أخرى.");
    } finally {
      setBusy(false);
    }
  }

  function togglePair(pair: string) {
    revise({ teachingPairs: setup.teachingPairs.includes(pair)
      ? setup.teachingPairs.filter((value) => value !== pair) : [...setup.teachingPairs, pair] });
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
          <span>الخطوة {numbers[step - 1]} من ٤</span>
        </div>
        <section className="onboard-step" aria-labelledby="onboard-title">
          <div className="auth-heading">
            <h1 id="onboard-title" ref={heading} tabIndex={-1}>{title}</h1>
            <p>{description}</p>
          </div>
          <fieldset className="onboard-fields" disabled={busy} aria-label={title}>
            {step === 1 && <div className="onboard-options">
              {(Object.keys(roleLabels) as Role[]).map((role) => <button type="button" key={role}
                className="onboard-option" aria-pressed={setup.role === role} onClick={() => revise({ role })}>
                <FloatingToolIcon icon={roleIcons[role]} accent={roleAccents[role]} size="sm" />
                <span>{roleLabels[role]}</span>
                {setup.role === role && <Check className="onboard-check" size={18} />}
              </button>)}
            </div>}
            {step === 2 && !curriculumFixtureMode && <TeachingAssignments pairs={setup.teachingPairs} change={(teachingPairs) => revise({ teachingPairs })} />}
            {step === 2 && curriculumFixtureMode && <>
              <div className="onboard-label" id="onboard-grades">الصف</div>
              <div className="onboard-chips" role="group" aria-labelledby="onboard-grades">
                {teachingChoices.map((item) => <button type="button" key={item.id} aria-pressed={gradeId === item.id}
                  onClick={() => setGradeId(item.id)}>{item.label}</button>)}
              </div>
              {grade && <>
                <div className="onboard-label" id="onboard-subjects">المادة</div>
                <div className="onboard-chips" role="group" aria-labelledby="onboard-subjects">
                  {grade.subjects.map((subject) => {
                    const pair = `${grade.id}/${subject.id}`;
                    return <button type="button" key={subject.id} aria-pressed={setup.teachingPairs.includes(pair)}
                      onClick={() => togglePair(pair)}>{subject.label}</button>;
                  })}
                </div>
              </>}
              {setup.teachingPairs.length > 0 && <div className="onboard-selected" aria-label="الصفوف والمواد المختارة">
                {teachingChoices.flatMap((item) => item.subjects.map((subject) => {
                  const pair = `${item.id}/${subject.id}`;
                  const label = `${item.label} · ${subject.label}`;
                  return setup.teachingPairs.includes(pair) ? <button type="button" key={pair}
                    aria-label={`إزالة ${label}`} onClick={() => togglePair(pair)}>{label} <span aria-hidden="true">×</span></button> : null;
                }))}
              </div>}
            </>}
            {step === 3 && <label className="auth-form">اسم المدرسة
              <input maxLength={160} value={setup.school} placeholder="اكتب اسم المدرسة"
                onChange={(event) => {
                  const school = event.target.value;
                  sessionStorage.setItem(draftKey, school);
                  setSetup({ ...setup, school });
                }} onBlur={() => { if (setup.school !== account.setup.school) revise({ school: setup.school }); }} />
            </label>}
            {step === 4 && <div className="onboard-options">
              {resourceOptions.map((id) => {
                const tool = cards[id];
                return <button type="button" key={id} className="onboard-option" aria-pressed={setup.resource === id}
                  onClick={() => revise({ resource: id })}>
                  <FloatingToolIcon icon={iconGlyphs[tool.icon]} accent={tool.accent} size="sm" />
                  <span>{tool.title}</span>
                  {setup.resource === id && <Check className="onboard-check" size={18} />}
                </button>;
              })}
            </div>}
          </fieldset>
        </section>
        {error && <p className="auth-error" role="alert">{error}</p>}
        <footer className="onboard-actions">
          {step === 1 ? <button className="auth-secondary" disabled={busy} onClick={() => void advance(2, false, true)}>تخطي الآن</button>
            : <button className="auth-secondary" disabled={busy} onClick={() => void advance(step - 1, false)}><ArrowRight size={16} /> رجوع</button>}
          {step > 1 && <button className="auth-text" disabled={busy} onClick={() => void advance(Math.min(step + 1, 4), step === 4, true)}>
            {step === 4 ? "سأفعل ذلك لاحقا" : "تخطي"}
          </button>}
          <button className="auth-primary" disabled={busy || (step === 1 && !setup.role) || (step === 2 && !setup.teachingPairs.length)}
            onClick={() => void advance(Math.min(step + 1, 4), step === 4)}>
            {step === 4 ? "ابدأ الآن" : "متابعة"} <ArrowLeft size={17} />
          </button>
        </footer>
      </div>
      <OnboardingArt step={step} />
    </div>
  </main>;
}
