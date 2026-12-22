import type {Artifact} from '../types';
import {adaptArtifactToAssessmentDocument} from '../document-engine/adapter';
import type {DocumentHeaderSettings} from '../document-engine/header-settings';
export function DocumentHeaderEditor({artifact:a,onChange,onSave,busy=false}:{artifact:Artifact;onChange:(value:DocumentHeaderSettings|undefined)=>void;onSave?:()=>void;busy?:boolean}){
 const doc=adaptArtifactToAssessmentDocument(a,{template:'monthly_exam'}),h=a.documentHeader??{};
 const examLabel=a.generationMeta?.schoolAssessment?.label;
 const defaultTitle=a.type==='exam'?(examLabel?`اختبار ${examLabel}`:doc.header.examTypeLabel??a.title):a.title;
 const defaults={schoolName:a.schoolName??'',directorate:'',title:defaultTitle,day:'',date:'',grade:a.scope.gradeLabel,section:'',semester:a.scope.semesterLabel,academicYear:doc.header.academicYear??'',instructions:doc.instructions.join('\n')};
 const labels:Record<keyof typeof defaults,string>={schoolName:'اسم المدرسة',directorate:'المديرية',title:'عنوان الاختبار',day:'اليوم',date:'التاريخ',grade:'الصف',section:'الشعبة',semester:'الفصل الدراسي',academicYear:'العام الدراسي',instructions:'تعليمات الطباعة'};
 return <details className="document-header-editor screen-only"><summary>تعديل رأس المستند</summary><fieldset disabled={busy}><div className="header-fields">
 {Object.entries(labels).map(([key,label])=><label key={key}>{label}{key==='instructions'?<textarea aria-label={label} value={h.instructions??defaults.instructions} onChange={e=>onChange({...h,instructions:e.target.value})}/>:<input aria-label={label} maxLength={300} value={h[key as keyof typeof defaults]??defaults[key as keyof typeof defaults]} onChange={e=>onChange({...h,[key]:e.target.value})}/>}</label>)}
 <label>الزمن بالدقائق<input aria-label="زمن الطباعة بالدقائق" type="number" min={1} max={300} value={h.durationMinutes??a.duration??45} onChange={e=>onChange({...h,durationMinutes:Math.min(300,Math.max(1,Number(e.target.value)))})}/></label>
 <label>المبحث<input aria-label="مبحث الطباعة" value={a.scope.subjectLabel} readOnly/></label><label>نوع التقييم<input aria-label="نوع تقييم الطباعة" value={a.generationMeta?.schoolAssessment?.label??'اختبار شهري'} readOnly/></label>
 <label>العلامة<input aria-label="علامة الطباعة" value={a.target} readOnly/><small>تحددها قواعد التقييم ومجموع علامات الأسئلة.</small></label>
 </div><label className="header-emblem-toggle"><input type="checkbox" checked={h.showEmblem!==false} onChange={e=>onChange({...h,showEmblem:e.target.checked})}/>إظهار الشعار الفلسطيني</label>
 <div className="header-actions"><button type="button" onClick={()=>onChange({})}>استعادة الرأس الافتراضي</button>{onSave&&<button type="button" onClick={onSave}>حفظ بيانات الرأس في السجل</button>}</div></fieldset></details>;
}
