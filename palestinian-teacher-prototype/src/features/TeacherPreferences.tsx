import {preferenceLabels,type Preference,type PreferenceAction} from '../lib/teacher-preferences';
import {useState} from 'react';
const typeLabels:Record<string,string>={mcq:'اختيار من متعدد',true_false:'صح أو خطأ',short:'أسئلة قصيرة',problem:'مسائل'};
const roleLabels:Record<string,string>={objectives:'الأهداف',materials:'الأدوات',introduction:'التهيئة',main_activity:'النشاط الرئيسي',teacher_role:'دور المعلم',student_role:'دور الطلبة',practice:'التطبيق',assessment:'التقويم',homework:'الواجب'};
function valueLabel(p:Preference){
 if(typeof p.value==='string'||typeof p.value==='number')return String(p.value);
 if(p.key==='section_order'&&Array.isArray(p.value))return p.value.map(role=>roleLabels[role]??'قسم').join(' ← ');
 if(p.key==='question_types'&&p.value&&typeof p.value==='object')return Object.entries(p.value).map(([key,value])=>`${typeLabels[key]??'نوع'}: ${value}`).join(' · ');
 if(p.key==='marks_distribution'&&Array.isArray(p.value))return p.value.filter(r=>r.enabled).map(r=>`${typeLabels[r.type]??'نوع'}: ${r.count} × ${r.marks}`).join(' · ');
 return 'تفضيل مسجل';
}

export function TeacherPreferences({preferences,action,error}:{preferences:Preference[];action:(id:string,action:PreferenceAction)=>Promise<void>;error:string}){
 const [busy,setBusy]=useState(false);
 async function control(id:string,value:PreferenceAction){setBusy(true);try{await action(id,value);}finally{setBusy(false);}}
 const rows=preferences.filter(p=>!p.deleted);
 return <section className="panel teacher-preferences" aria-labelledby="preferences-title">
  <h2 id="preferences-title">تفضيلاتي التي تعلمها المساعد</h2>
  <p className="muted">تستند إلى تعديلات متكررة في مستندات نهائية. اختيارك الحالي له الأولوية دائما.</p>
  {error&&<p role="alert">{error}</p>}
  {!rows.length&&<p>لا توجد تفضيلات متعلمة بعد. لا نتعلم من تعديل واحد.</p>}
  {rows.map(p=><article className="preference-row" key={p.id}>
    <h3>{preferenceLabels[p.key]} · {p.active?'نشط':p.disabled?'معطل':p.strength==='WEAK'?'بانتظار التأكيد':'أدلة غير كافية'}</h3>
    <p className="muted">{{worksheet:'ورقة عمل',monthly_exam:'اختبار شهري',exam:'اختبار',lesson_plan:'تحضير درس'}[p.scope.documentType]??'مستند'} · {p.global?'عام لحسابك':`${p.labels?.grade??'صف محدد'} · ${p.labels?.subject??'مادة محددة'} · ${p.labels?.semester??'فصل محدد'}`}</p>
    <p>القيمة: <bdi dir="auto">{valueLabel(p)}</bdi></p>
    <p>{p.evidenceCount} مستندات · {p.lessonsCount} دروس · ثقة {Math.round(p.confidence*100)}%</p>
    <p className="muted">{new Date(p.firstObserved).toLocaleDateString('ar')} — {new Date(p.lastObserved).toLocaleDateString('ar')}</p>
    <div className="actions">
      <button disabled={busy} onClick={()=>void control(p.id,p.disabled?'enable':'disable')}>{p.disabled?'تفعيل':'تعطيل'}</button>
      <button disabled={busy} onClick={()=>void control(p.id,'delete')}>حذف التفضيل</button>
      {p.strength==='WEAK'&&!p.confirmed&&<button disabled={busy||!p.thresholdMet} onClick={()=>void control(p.id,'confirm')}>تأكيد الاقتراح</button>}
      {!p.global&&p.thresholdMet&&<button disabled={busy} onClick={()=>void control(p.id,'global')}>استخدام لجميع موادي</button>}
    </div>
  </article>)}
 </section>;
}
