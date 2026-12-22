import {createElement,useState,type ReactNode} from "react";
import {Source} from "./Source";
import {SectionFrame,SectionHeader,sections,nodes} from "./Sections";
import {Modal} from "../../components";
export function SourceSettings({profile,preferences,appearance,billing}:{profile:ReactNode;preferences:ReactNode;appearance:ReactNode|((back:()=>void)=>ReactNode);billing:()=>void}){
 const [panel,setPanel]=useState<"profile"|"preferences"|"appearance"|null>(null);
 const grid=sections.settingsGrid,items=nodes(grid);
 const labels=["الملف الشخصي والحساب","الأمان","التفضيلات التعليمية","دعوة المعلمين","المظهر والأصوات","الخطة والاستخدام"];
 const descriptions=["بياناتك وموادك الدراسية","إدارة بيانات الدخول — غير متاح حاليًا","صفوفك وموادك وتفضيلات التحضير","غير متاح حاليًا","الوضع الفاتح والداكن وأصوات الواجهة","عرض خطتك ورصيد الإنشاء"];
 if(panel==="appearance")return <SectionFrame name="settings"><SectionHeader name="settings"/>{typeof appearance==='function'?appearance(()=>setPanel(null)):appearance}</SectionFrame>;
 return <SectionFrame name="settings"><SectionHeader name="settings"/>
 <Source node={grid} render={(n,child,p)=>{
  if(n===grid)return createElement(n.tag,p,...items.map((item,index)=><Source key={index} node={item} render={(s,parts,r)=>{
   if(s===item){r.href=s.tag==="a"?(index===5?"/app?view=billing":"#"):undefined;r["data-settings-card"]=index;r["aria-disabled"]=index===1||index===3;if(index===1||index===3){r.disabled=true;r.title="غير متاح حاليًا";r["data-unavailable-reason"]="CAPABILITY_NOT_IMPLEMENTED";}r.onClick=(e:React.MouseEvent)=>{e.preventDefault();if(index===0)setPanel("profile");if(index===2)setPanel("preferences");if(index===4)setPanel("appearance");if(index===5)billing();};}
   if(s.tag==="h2"||s.tag==="h3")return createElement(s.tag,r,labels[index]);
   if(s.tag==="p")return createElement(s.tag,r,String(r.className).includes("font-extrabold")?labels[index]:descriptions[index]);
   return createElement(s.tag,r,...parts());
  }}/>));return createElement(n.tag,p,...child());
 }}/>
 {panel&&<Modal close={()=>setPanel(null)}><h2>{panel==="profile"?"الملف الشخصي":panel==="preferences"?"التفضيلات التعليمية":"مظهر المنصة"}</h2>{panel==="profile"?profile:preferences}</Modal>}
 </SectionFrame>;
}
