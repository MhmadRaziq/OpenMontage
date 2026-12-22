import {createElement} from "react";
import {Source} from "./Source";
import {SectionFrame,SectionHeader,sections} from "./Sections";
export function SourceWorkshops({back}:{back:()=>void}){
 return <SectionFrame name="workshops"><SectionHeader name="workshops"/><Source node={sections.resourceEmpty} render={(n,child,p)=>{
  if(n===sections.resourceEmpty){p["data-unavailable-reason"]="WORKSHOPS_NOT_IMPLEMENTED";p.role="status";}
  if(n.binding==="emptyTitle")return createElement(n.tag,p,"ورش المعلمين غير متاحة حاليًا");
  if(n.binding==="emptyDescription")return createElement(n.tag,p,"ستظهر هنا الورش عند توفرها. يمكنك الآن استخدام أدوات التحضير وموادك التعليمية.");
  if(n.binding==="emptyActions")return createElement(n.tag,p,<button className="text-sm font-bold text-teachpad-blue" onClick={back}>العودة للأدوات</button>);
  return createElement(n.tag,p,...child());
 }}/></SectionFrame>;
}
