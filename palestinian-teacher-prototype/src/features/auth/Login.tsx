import { CredentialForm } from "./CredentialForm";
import { useEffect, useState, type FormEvent } from "react";
import { ArrowLeft, Mail } from "lucide-react";
import { ProductShowcase } from "../ProductShowcase";
import { Brand } from "./Brand";
import type { TeacherAuth } from "./model";

const resendSeconds = 60;
function westernDigits(text: string) {
  return text.replace(/[٠-٩۰-۹]/g, (digit) => String(digit.charCodeAt(0) & 15)).replace(/[^0-9]/g, "").slice(0, 6);
}

export function Login({ auth, onGoogle, onLocal, problem }: {
  auth: TeacherAuth | null;
  onLocal?: () => Promise<void>;
  onGoogle: () => Promise<void>;
  problem: "callback" | "profile" | "configuration" | null;
}) {
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [resendAt, setResendAt] = useState(0);
  const [seconds, setSeconds] = useState(0);

  useEffect(() => {
    if (!resendAt) return;
    const tick = () => setSeconds(Math.max(0, Math.ceil((resendAt - Date.now()) / 1000)));
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [resendAt]);

  async function send() {
    if (!auth || busy || resendAt > Date.now()) return;
    setBusy(true);
    setError("");
    try {
      await auth.sendCode(email.trim());
      setCode("");
      setSent(true);
      setResendAt(Date.now() + resendSeconds * 1000);
    } catch {
      setError("تعذر إرسال رمز الدخول. حاول مرة أخرى.");
    } finally {
      setBusy(false);
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!sent) return send();
    if (!auth || busy || code.length !== 6) return;
    setBusy(true);
    setError("");
    try {
      await auth.verifyCode(email.trim(), code);
    } catch {
      setError("الرمز غير صحيح أو انتهت صلاحيته. تحقق منه أو أرسل رمزا جديدا.");
      setBusy(false);
    }
  }

  async function google() {
    if (!auth || busy) return;
    setBusy(true);
    setError("");
    try {
      await onGoogle();
    } catch {
      setError("تعذر تسجيل الدخول باستخدام Google. حاول مرة أخرى أو استخدم بريدك الإلكتروني.");
      setBusy(false);
    }
  }

  return <main className="auth-page">
    <div className="auth-panel login-panel">
      <div className="auth-content">
        <Brand />
        <div className="auth-heading">
          <h1>مرحبا بك</h1>
          <p>أنشئ مواردك التعليمية مباشرة من المنهاج.</p>
        </div>
        {auth?.passwordSignIn ? <CredentialForm auth={auth} onLocal={onLocal} /> : onLocal ? <>
          <button type="button" className="auth-primary" disabled={busy} onClick={async () => {
            setBusy(true);
            setError("");
            try { await onLocal(); }
            catch { setError("تعذر فتح الحساب المحلي."); setBusy(false); }
          }}>المتابعة بالحساب المحلي</button>
          <p className="auth-note">تجربة محلية على هذا الجهاز.</p>
        </> : <>
        <button type="button" className="auth-google" disabled={!auth || busy} onClick={() => void google()}>
          <img src={import.meta.env.BASE_URL + "auth-google.svg"} width={20} height={20} alt="" /> المتابعة باستخدام Google
        </button>
        <div className="auth-divider"><span>أو</span></div>
        {sent && <p className="auth-sent" role="status">أرسلنا رمز الدخول إلى بريدك الإلكتروني <bdi dir="ltr">{email}</bdi></p>}
        <form className="auth-form" onSubmit={(event) => void submit(event)}>
          {sent ? <label key="code">رمز الدخول
            <input dir="ltr" className="auth-otp" autoFocus type="text" inputMode="numeric" autoComplete="one-time-code" maxLength={6}
              value={code} onChange={(event) => setCode(westernDigits(event.target.value))} placeholder="000000" required />
          </label> : <label key="email">البريد الإلكتروني
            <input dir="ltr" type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="teacher@example.com" required />
          </label>}
          <button className="auth-primary" disabled={!auth || busy || (sent && code.length !== 6)}>
            {sent ? "تأكيد" : "أرسل رمز الدخول"} {sent ? <ArrowLeft size={17} /> : <Mail size={17} />}
          </button>
          {sent && <div className="auth-email-actions">
            <button type="button" className="auth-text" disabled={busy || seconds > 0} onClick={() => void send()}>
              إعادة إرسال الرمز {seconds > 0 && <bdi>({seconds})</bdi>}
            </button>
            <button type="button" className="auth-text" disabled={busy} onClick={() => { setSent(false); setError(""); }}>
              تعديل البريد
            </button>
          </div>}
          {!sent && seconds > 0 && <p className="auth-note" role="status">يمكنك إرسال رمز آخر بعد {seconds} ثانية.</p>}
        </form>
        </>}
        {error ? <p className="auth-error" role="alert">{error}</p> : problem && <p className="auth-error" role="alert">
          {problem === "callback" ? "تعذر تسجيل الدخول باستخدام Google. حاول مرة أخرى أو استخدم بريدك الإلكتروني."
            : problem === "configuration" ? "تسجيل الدخول غير متاح حاليا. يرجى المحاولة لاحقا."
              : "تعذر تجهيز حسابك. حاول تسجيل الدخول مرة أخرى."}
        </p>}
        {problem === "profile" && <button type="button" className="auth-secondary" onClick={() => location.reload()}>إعادة المحاولة</button>}
        {!auth?.passwordSignIn && !onLocal && !sent && <p className="auth-note">ليس لديك حساب؟ يتم إنشاء حسابك تلقائيا عند المتابعة.</p>}
      </div>
      <aside className="auth-art login-art" aria-hidden="true"><ProductShowcase task="worksheet" format="feature" /></aside>
    </div>
  </main>;
}
