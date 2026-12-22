import {createElement,type ReactNode} from "react";
import {Source} from "./Source";
import {SectionFrame,SectionHeader,sections,nodes} from "./Sections";
import {bindPlanBenefit} from "./billing-bindings";
export type BillingPlan={id:string;label:string;priceMinor:number|null;currency:string;monthlyGenerations:number;periodDays:number;current?:boolean};
export function SourceBilling({plans,busy=false,choose,children}:{plans:BillingPlan[];busy?:boolean;choose:(id:string)=>void;children:ReactNode}){
 const card=sections.planCard,c=nodes(card),price=nodes(c[1]),toggle=nodes(c[3])[0],included=nodes(c[5])[1],items=nodes(included);
 return <SectionFrame name="billing"><SectionHeader name="billing"/>
 <div data-source-node className="grid gap-5 md:grid-cols-2 plans-grid">{plans.map(plan=><Source key={plan.id} node={card} render={(n,child,p)=>{
  if(n===card){p["data-plan-id"]=plan.id;p.id=`plan-${plan.id}`;}
  if(n===c[0])return createElement(n.tag,p,plan.label);
  if(n===price[0])return createElement(n.tag,p,plan.priceMinor===null?"—":new Intl.NumberFormat("ar-PS",{maximumFractionDigits:2}).format(plan.priceMinor/100));
  if(n===price[1])return createElement(n.tag,p,plan.currency?`${plan.currency} / ${plan.periodDays} يومًا`:"الخطة الحالية");
  if(n===c[2])return createElement(n.tag,p,`${plan.monthlyGenerations} عمليات إنشاء في الفترة`);
  if(n===toggle)return createElement(n.tag,p,...nodes(toggle).map((t,index)=><Source key={index} node={t} render={(button,parts,r)=>{
   if(button===t){r.disabled=index===1;r["aria-pressed"]=index===0;r.title=index===1?"الخطة السنوية غير متاحة حاليًا":undefined;return createElement(button.tag,r,index===0?"الفترة الحالية":"سنوي — غير متاح");}return createElement(button.tag,r,...parts());
  }}/>));
  if(n.tag==="button"){p.disabled=busy||plan.current;p.onClick=()=>choose(plan.id);return createElement(n.tag,p,plan.current?"خطتك الحالية":"اختيار الخطة",...child().filter(c=>typeof c!=="string"));}
  if(n===nodes(c[5])[0])return createElement(n.tag,p,"تشمل الخطة");
  if(n===included)return createElement(n.tag,p,...["تحضير الدروس","أوراق العمل والاختبارات","مصادر من المنهاج الفلسطيني","مراجعة المستندات وتعديلها","الحفظ والطباعة بصيغة PDF"].map((label,index)=><Source key={index} node={bindPlanBenefit(items[index],label)}/>));
  return createElement(n.tag,p,...child());
 }}/>)}</div>
 <Source node={sections.billingInfo} render={(n,child,p)=>n===sections.billingInfo?createElement(n.tag,p,children):createElement(n.tag,p,...child())}/>
 </SectionFrame>;
}
