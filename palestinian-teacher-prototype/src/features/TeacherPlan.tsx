import {SourceBilling} from "./extracted-app/Billing";
import { useRef, useState } from 'react';
import type { TeacherUsage } from '../data/teacher-usage';
export function TeacherPlan({usage,refresh,send}:{usage:TeacherUsage|null;refresh:()=>Promise<void>;send:typeof fetch}) {
  const [busy,setBusy]=useState(false),[message,setMessage]=useState('');
  const key=useRef<string|null>(null);
  async function activate(planId:string){
    if(busy||!usage?.canSimulatePayment)return;
    setBusy(true);setMessage('');key.current??=crypto.randomUUID();
    try{
      const response=await send('/api/local/checkout',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({planId,idempotencyKey:key.current})});
      if(!response.ok)throw Error();const checkout=await response.json() as {checkoutId:string};
      const paid=await send('/api/local/fake-payment',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({checkoutId:checkout.checkoutId,eventId:crypto.randomUUID(),kind:'payment_succeeded'})});
      if(!paid.ok)throw Error();await refresh();setMessage('تم تحديث الاشتراك التجريبي. لم يتم تحصيل أي مبلغ.');key.current=null;
    }catch{setMessage('تعذر تحديث الاشتراك. حاول مرة أخرى.');}finally{setBusy(false);}
  }
  async function cancel(){
    setBusy(true);setMessage('');try{const response=await send('/api/local/cancel-subscription',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'});if(!response.ok)throw Error();await refresh();setMessage('سيستمر اشتراكك حتى نهاية الفترة الحالية.');}catch{setMessage('تعذر جدولة الإلغاء. حاول مرة أخرى.');}finally{setBusy(false);}
  }
  const stateLabel:Record<string,string>={trial:'فترة تجريبية',active:'نشطة',past_due:'بانتظار الدفع',grace:'فترة سماح',expired:'منتهية',cancelled:'ملغاة'};
  return <SourceBilling plans={usage?.plans?.length?usage.plans.map(plan=>({...plan,current:usage.planId===plan.id&&usage.subscriptionStatus==='active'})):[{id:'current',label:usage?.plan==='paid'?'خطة المعلم':'التجربة المجانية',priceMinor:null,currency:'',monthlyGenerations:usage?.limit??0,periodDays:30,current:true}]} busy={busy}
    choose={id=>{if(usage?.canSimulatePayment)void activate(id);else setMessage('لتحديث خطتك، تواصل مع إدارة المنصة.');}}>
    <h1 id="teacher-plan-title">خطتك ورصيدك</h1>
    {!usage?<p role="status">تعذر تحميل الرصيد. أعد تحميل الصفحة للمحاولة مجدداً.</p>:<>
      <h2>{usage.plan==='free'?'التجربة المجانية':usage.plans?.find(plan=>plan.id===usage.planId)?.label??'خطة المعلم'}</h2>
      {usage.betaOverride&&<p className="notice">حساب تجريبي للاختبار. تبقى حدود الاستخدام فعالة.</p>}
      <p>حالة الاشتراك: {stateLabel[usage.subscriptionStatus]??stateLabel.expired}</p>
      <p>متبقي {usage.remaining} من {usage.limit} عمليات إنشاء</p>
      <progress value={usage.used} max={usage.limit||1} aria-label="الاستخدام" />
      <p>{usage.plan==='free'?`تشمل التجربة ${usage.trialLimit} عمليات إنشاء للحساب.`:`رصيدك الشهري ${usage.monthlyLimit} مستنداً.`}</p>
      <p>{usage.betaOverride&&usage.canGenerate?'تجاوز حد المستندات مفعّل للاختبار.':usage.status==='expired'?'انتهت صلاحية الاشتراك. يمكنك فتح مستنداتك السابقة.':usage.status==='cost_limit'?'وصل الحساب إلى حد الاستخدام الشهري.':usage.status==='quota_exhausted'?'استُنفد رصيد الإنشاء.':'خطتك نشطة.'}</p>
      {usage.renewalDate&&<p>{usage.cancelAtPeriodEnd?'ينتهي الاشتراك في':'موعد التجديد'} {new Date(usage.renewalDate).toLocaleDateString('ar-PS')}</p>}
      <p>تبقى أعمالك السابقة متاحة للفتح والطباعة.</p>
      {usage.canSimulatePayment?<>
        <p className="notice">تجربة دفع وهمية. لن يتم تحصيل أي مبلغ.</p>
        {(usage.plans??[]).map(plan=><button className="primary" key={plan.id} disabled={busy} onClick={()=>void activate(plan.id)}>{usage.planId===plan.id?'تجديد':'اختيار'} {plan.label} · {plan.monthlyGenerations} عملية شهرياً</button>)}
      </>:!usage.betaOverride&&<button className="primary" onClick={()=>setMessage('لتحديث خطتك، تواصل مع إدارة المنصة.')}>{usage.plan==='free'?'ترقية الخطة':'تجديد الاشتراك'}</button>}
      {usage.planId&&usage.subscriptionStatus==='active'&&!usage.cancelAtPeriodEnd&&<button disabled={busy} onClick={()=>void cancel()}>إلغاء الاشتراك عند نهاية الفترة</button>}
    </>}
    {message&&<p role="status">{message}</p>}
  </SourceBilling>;
}
