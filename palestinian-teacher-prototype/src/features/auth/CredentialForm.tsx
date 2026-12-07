import { useState, type FormEvent } from 'react';
import type { TeacherAuth } from './model';
export function CredentialForm({auth,onLocal}:{auth:TeacherAuth;onLocal?:()=>Promise<void>}) {
  const [register,setRegister]=useState(false),[email,setEmail]=useState(''),[password,setPassword]=useState(''),[name,setName]=useState('');
  const [busy,setBusy]=useState(false),[error,setError]=useState('');
  async function submit(e:FormEvent){
    e.preventDefault();if(busy)return;setBusy(true);setError('');
    try{await auth.passwordSignIn!({email,password,...(register?{name}:{} )},register);location.replace('/app');}
    catch{setError('تعذر الدخول. تحقق من البيانات أو حاول لاحقاً.');setBusy(false);}
  }
  return <>
    <form className="auth-form" onSubmit={e=>void submit(e)}>
      {register&&<label>الاسم<input value={name} onChange={e=>setName(e.target.value)} maxLength={120} autoComplete="name" required /></label>}
      <label>البريد الإلكتروني<input dir="ltr" type="email" value={email} onChange={e=>setEmail(e.target.value)} autoComplete="email" maxLength={254} required /></label>
      <label>كلمة المرور<input dir="ltr" type="password" value={password} onChange={e=>setPassword(e.target.value)} minLength={12} maxLength={256} autoComplete={register?'new-password':'current-password'} required /></label>
      {register&&<p className="auth-note">استخدم كلمة مرور من 12 حرفاً على الأقل.</p>}
      <button className="auth-primary" disabled={busy}>{register?'إنشاء حساب':'تسجيل الدخول'}</button>
      <button className="auth-text" type="button" disabled={busy} onClick={()=>{setRegister(v=>!v);setError('');}}>{register?'لدي حساب بالفعل':'إنشاء حساب جديد'}</button>
    </form>
    {onLocal&&<button type="button" className="auth-secondary" disabled={busy} onClick={async()=>{setBusy(true);try{await onLocal();}catch{setError('تعذر فتح الحساب المحلي.');setBusy(false);}}}>المتابعة بالحساب المحلي</button>}
    {error&&<p className="auth-error" role="alert">{error}</p>}
  </>;
}
