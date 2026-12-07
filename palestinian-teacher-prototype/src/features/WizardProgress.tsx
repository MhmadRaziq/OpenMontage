import { Icon } from '../icons';
/** Presentation only: the existing selector/config workflow has two steps. */
export function WizardProgress({current}:{current:1|2}) {
 return <div className="wizard-step tp-wizard-progress">
  <ol aria-label="تقدم الإعداد">{[1,2].map(step=><li key={step} aria-current={step===current?'step':undefined} data-complete={step<current}>
   <span aria-hidden="true">{step<current?<Icon name="check"/>:step}</span><span className="sr-only">الخطوة {step}{step<current?' مكتملة':step===current?' الحالية':''}</span>
  </li>)}</ol><span className="tp-wizard-step-label">الخطوة {current} من 2</span>
 </div>;
}
