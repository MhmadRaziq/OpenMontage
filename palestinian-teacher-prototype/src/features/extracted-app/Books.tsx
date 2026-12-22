import {createElement,type ReactNode} from "react";
import {Source} from "./Source";
import {SectionFrame,SectionHeader,sections,findNode} from "./Sections";
const filters=sections.bookFilters,selects:ReturnType<typeof findNode>[]=[];
const boardTabs=findNode(filters,n=>String(n.props.class).includes('mobile-filter-tabs'));
const boardButtons=boardTabs&&typeof boardTabs!=='string'?boardTabs.children.filter(n=>typeof n!=='string'&&n.tag==='button'):[];
const countNode=findNode(filters,n=>n.tag==='div'&&String(n.props.class).includes('text-teachpad-muted'));
const keyboardHint=findNode(filters,n=>n.tag==='span'&&n.children.includes('⌘K'));
function collect(n:typeof filters){if(typeof n==="string")return;if(n.tag==="select")selects.push(n);for(const c of n.children)collect(c);}
collect(filters);
export const sourceBookCard=sections.bookCard,sourceBookGrid=sections.bookGrid;
export function SourceBooks({children,query,setQuery,groups,active,setScope,subjects,subject,setSubject,periods,period,setPeriod,count,busy=false}:{
 children:ReactNode;query:string;setQuery:(q:string)=>void;groups:[string,string][];active:string|undefined;setScope:(s:string)=>void;subjects:{id:string;label:string}[];subject:string;setSubject:(s:string)=>void;periods:[string,string][];period:string;setPeriod:(s:string)=>void;count:number;busy?:boolean;
}){
 return <SectionFrame name="books"><SectionHeader name="books"/>
 <Source node={filters} render={(n,child,p)=>{
  if(n===keyboardHint)return null;
  if(n===countNode)return createElement(n.tag,{...p,role:'status'},count===1?'كتاب واحد':count===2?'كتابان':`${count} ${count>10?'كتابًا':'كتب'}`);
  if(n.tag==="input"){p.value=query;p["aria-label"]="البحث في كتبي";p.placeholder="ابحث بعنوان الكتاب أو المادة";p.onChange=(e:React.ChangeEvent<HTMLInputElement>)=>setQuery(e.target.value);p.style={...p.style,paddingInlineStart:'2.5rem',paddingInlineEnd:'3rem'};}
  if(n.tag==='svg'&&String(p.className).includes('lucide-search'))p.style={...p.style,left:'auto',right:'0.875rem'};
  if(n===selects[0]){p.value=active??"";p.disabled=busy;p["aria-label"]="صفوفي";p.onChange=(e:React.ChangeEvent<HTMLSelectElement>)=>setScope(e.target.value);return createElement(n.tag,p,...groups.map(([id,label])=><option key={id} value={id}>{label}</option>));}
  if(n===selects[1]){p.value=subject;p["aria-label"]="موادي";p.onChange=(e:React.ChangeEvent<HTMLSelectElement>)=>setSubject(e.target.value);return createElement(n.tag,p,<option value="">كل المواد</option>,...subjects.map(s=><option key={s.id} value={s.id}>{s.label}</option>));}
  if(n.tag==="button"){if(boardButtons.indexOf(n)>0)return null;p.disabled=true;return createElement(n.tag,p,"المنهاج الفلسطيني");}
  return createElement(n.tag,p,...child());
 }}/>
 {periods.length>1&&<div data-source-node className="flex flex-wrap gap-2" role="group" aria-label="الفصل الدراسي">{[["","كل الفصول"],...periods].map(([id,label])=><button data-source-node data-source-control key={id} className="rounded-control border border-teachpad-cardBorder bg-teachpad-input px-3.5 py-2 text-sm font-semibold text-teachpad-ink" aria-pressed={period===id} onClick={()=>setPeriod(id)}>{label}</button>)}</div>}
 {children}</SectionFrame>;
}
