import {createContext,createElement,useContext,type ReactNode} from "react";
import {Source,type SourceMap,type SourceNode} from "./Source";
import {CapturedMotion} from "./Motion";
import sectionsData from "./sections.json";
export const sections = sectionsData as SourceMap;
export type Node=Exclude<SourceNode,string>;
export function nodes(n:SourceNode):Node[]{return typeof n==="string"?[]:n.children.filter((c):c is Node=>typeof c!=="string");}
export function findNode(n:SourceNode,test:(node:Node)=>boolean):Node|undefined{if(typeof n==="string")return;if(test(n))return n;for(const c of n.children){const result=findNode(c,test);if(result)return result;}}
export const SourceSectionContext=createContext<{plan:string;remaining:number;billing:()=>void}|null>(null);
export const SourceSectionProvider=SourceSectionContext.Provider;
export function SectionHeader({name}:{name:string}){return <Source node={sections[name+"Header"]}/>;}
export function SectionFrame({name,children}:{name:string;children:ReactNode}){
 const usage=useContext(SourceSectionContext);
 return <><Source node={sections[name+"Frame"]} render={(n,child,p)=>{
  if(n.binding==="sectionBanner")return usage?<Source key="plan" node={sections.sectionBanner} render={(node,parts,r)=>{
   if(node.binding==="plan")return createElement(node.tag,r,usage.remaining?`${usage.plan} — متبقي ${usage.remaining} عمليات إنشاء`:"استُنفد رصيد الإنشاء — تبقى أعمالك السابقة متاحة");
   if(node.action==="billing"){r.onClick=(event:React.MouseEvent)=>{event.preventDefault();usage.billing();};r.href=node.tag==="a"?"/app?view=billing":undefined;return createElement(node.tag,r,"عرض الخطة",...parts().filter(p=>typeof p!=="string"));}
   return createElement(node.tag,r,...parts());
  }}/> : null;
  if(n.binding==="pageContent")return createElement(n.tag,p,children);
  return createElement(n.tag,p,...child());
 }}/><CapturedMotion surface="tools"/></>;
}
