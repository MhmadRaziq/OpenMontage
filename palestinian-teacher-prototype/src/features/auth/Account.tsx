import { useState, type FormEvent } from "react";
import { curriculum } from "../../data/curriculum";
import { curriculumFixtureMode } from "../../data/current-curriculum";
import { TeachingAssignments } from "../TeacherCurriculum";
import { roleLabels, type Role, type TeacherAccount, type TeacherSetup } from "./model";

function safeAvatar(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" ? url.href : "";
  } catch {
    return "";
  }
}

export function AccountAvatar({ account, className }: { account: TeacherAccount; className: string }) {
  const [failed, setFailed] = useState("");
  const image = safeAvatar(account.avatar);
  return <span className={className} aria-hidden="true">
    {image && failed !== image
      ? <img src={image} alt="" referrerPolicy="no-referrer" onError={() => setFailed(image)} />
      : (account.name.trim()[0] || account.email.trim()[0] || "م").toUpperCase()}
  </span>;
}

export function AccountDetails({ account, save, logout }: {
  account: TeacherAccount; save: (setup: TeacherSetup) => Promise<void>; logout: () => Promise<void>;
}) {
  const [draft, setDraft] = useState(account.setup);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const teachingChoices = curriculumFixtureMode ? curriculum : [];

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    setError("");
    try {
      await save({ ...draft, school: draft.school.trim() });
      setMessage("تم حفظ التغييرات");
    } catch {
      setError("تعذر حفظ التغييرات. حاول مرة أخرى.");
    } finally {
      setBusy(false);
    }
  }

  return <div className="setup-layout">
    <form className="panel account-form" onSubmit={(event) => void submit(event)}>
      <h2>الملف الشخصي</h2>
      <label>طبيعة العمل
        <select disabled={busy} value={draft.role ?? ""} onChange={(event) => setDraft({ ...draft, role: (event.target.value || null) as Role | null })}>
          <option value="">اختر طبيعة العمل</option>
          {Object.entries(roleLabels).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
        </select>
      </label>
      <fieldset className="account-pairs" disabled={busy}>
        <legend>الصفوف والمواد التي أدرسها</legend>
        {!curriculumFixtureMode && <TeachingAssignments pairs={draft.teachingPairs} change={(teachingPairs) => setDraft({ ...draft, teachingPairs })} />}
        {teachingChoices.flatMap((grade) => grade.subjects.map((subject) => {
          const pair = `${grade.id}/${subject.id}`;
          return <label className="check full" key={pair}>
            <input type="checkbox" checked={draft.teachingPairs.includes(pair)}
              onChange={(event) => setDraft({ ...draft, teachingPairs: event.target.checked
                ? [...draft.teachingPairs, pair] : draft.teachingPairs.filter((value) => value !== pair) })} />
            {grade.label} · {subject.label}
          </label>;
        }))}
      </fieldset>
      <label>اسم المدرسة <small>اختياري · يضاف إلى المستندات الجديدة</small>
        <input maxLength={160} disabled={busy} value={draft.school} onChange={(event) => setDraft({ ...draft, school: event.target.value })}
          placeholder="اكتب اسم المدرسة" />
      </label>
      <button className="primary" disabled={busy}>حفظ التغييرات</button>
      {message && <p className="notice" role="status">{message}</p>}
      {error && <p className="warning" role="alert">{error}</p>}
    </form>
    <section className="panel account-identity">
      <AccountAvatar account={account} className="profile-avatar" />
      <h2>الحساب</h2>
      {account.name && <p>{account.name}</p>}
      <p><bdi dir="ltr">{account.email}</bdi></p>
      <p>طريقة تسجيل الدخول · {account.provider === "google" ? <bdi>Google</bdi> : account.provider === "local" ? "حساب محلي" : "البريد الإلكتروني"}</p>
      <button type="button" disabled={busy} onClick={() => void logout()}>تسجيل الخروج</button>
    </section>
  </div>;
}
