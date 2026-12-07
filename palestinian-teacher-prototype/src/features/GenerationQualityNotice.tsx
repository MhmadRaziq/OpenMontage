import type {Artifact} from '../types';
import {qualityFingerprint} from '../lib/generation-quality';
export function GenerationQualityNotice({artifact}:{artifact:Artifact}){
 const q=artifact.generationMeta?.quality;if(!q)return null;
 const stale=q.status==='NEEDS_RECHECK'||q.contentFingerprint!==qualityFingerprint(artifact);
 return <aside className="panel screen-only" role="status" aria-label="فحص جودة المستند">
  <strong>{stale?'تغير المستند بعد فحص الجودة':`فحص الجودة الآلي (بنيوي): ${q.score}/100`}</strong>
  <p className="muted">{stale?'الفحص السابق يخص النسخة المولدة. راجع تعديلاتك قبل اعتماد المستند.':
   artifact.generationMeta?.mode==='mock'?'هذه نتيجة تجريبية. راجع ملاحظات الجودة قبل استخدام المستند.':(q.remainingWarnings.length||q.informationalFindings?.length)?'اكتملت الفحوص الآلية مع ملاحظات. ما زالت صحة المعنى والصياغة والتنسيق تحتاج إلى مراجعتك.':'اكتملت الفحوص البنيوية. النتيجة لا تثبت صحة المعنى؛ راجع المستند قبل اعتماده.'}</p>
  {!stale&&q.autoFixes.length>0&&<small>أصلحت {q.autoFixes.length} ملاحظات آلية مع الاحتفاظ بالنسخة الأصلية في السجل.</small>}
 </aside>;
}
