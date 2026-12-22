import {createElement,type ReactNode} from "react";
import {Source,type Renderer} from "./Source";
import {SectionFrame,SectionHeader,sections,nodes,findNode} from "./Sections";
import {Icon} from "../../components";
import {cards,type Shortcut} from "../tool-identities";
import type {Artifact,Task} from "../../types";
const row=sections.resourceRow;
const empty=sections.resourceEmpty;
const recentFilters=nodes(sections.recentFilters);
const allClass=recentFilters[0].props.class,plainClass=recentFilters[1].props.class;
export function SourceResources({saved,artifacts,total,query,setQuery,type,setType,pair,setPair,pairs,open,save,home,actions}:{
 saved:boolean;artifacts:Artifact[];total:number;query:string;setQuery:(q:string)=>void;type:Shortcut|"";setType:(t:Shortcut|"")=>void;pair:string;setPair:(p:string)=>void;pairs:[string,string][];
 open:(id:string)=>void;save:(id:string)=>void;home:()=>void;actions:(a:Artifact)=>ReactNode;
}){
 const kinds:Task[]=["lesson_plan","worksheet","exam"];
 const renderRow=(artifact:Artifact)=>{const renderer:Renderer=(n,child,p)=>{
  if(n===row){p.href="#";p.onClick=(event:React.MouseEvent)=>{event.preventDefault();open(artifact.id);};p["data-artifact-id"]=artifact.id;}
  const values:Record<string,string>={artifactTitle:artifact.title,artifactType:cards[artifact.type].title,grade:artifact.scope.gradeLabel,subject:artifact.scope.subjectLabel,lessons:artifact.scope.lessonLabels.join("، "),artifactDate:new Date(artifact.createdAt).toLocaleDateString("ar-PS",{day:"numeric",month:"short"})};
  if(n.binding&&n.binding in values)return createElement(n.tag,p,values[n.binding]);
  if(n.binding==="artifactIcon")return createElement(n.tag,p,<Icon name={cards[artifact.type].icon} className="h-5 w-5"/>);
  if(n.action==="save"){p["aria-label"]=artifact.saved?`إلغاء حفظ ${artifact.title}`:`حفظ ${artifact.title}`;p.title=p["aria-label"];p["aria-pressed"]=artifact.saved;p.onClick=(event:React.MouseEvent)=>{event.preventDefault();event.stopPropagation();save(artifact.id);};return createElement(n.tag,p,<Icon name="star" className="h-4 w-4"/>);}
  if(n.tag==="div"&&n===nodes(row)[1])return createElement(n.tag,p,...child(),actions(artifact));
  return createElement(n.tag,p,...child());
 };return <Source key={artifact.id} node={row} render={renderer}/>;};
 const filters=<Source node={sections.savedFilters} render={(n,child,p)=>{
  if(n.tag==="input"){p.value=query;p.onChange=(e:React.ChangeEvent<HTMLInputElement>)=>setQuery(e.target.value);p["aria-label"]="ابحث في مواردي";p.placeholder="عنوان أو درس أو مادة";}
  if(n.tag==="select"){p.value=type;p["aria-label"]="نوع المورد";p.onChange=(e:React.ChangeEvent<HTMLSelectElement>)=>setType(e.target.value as Shortcut|"");return createElement(n.tag,p,<option value="">كل الأنواع</option>,...kinds.map(k=><option key={k} value={k}>{cards[k].title}</option>));}
  const pairShell=findNode(sections.savedFilters,x=>x.tag==="select");
  if(n.tag==="div"&&String(n.props.class).includes("mobile-library-filters"))return createElement(n.tag,p,...child(),<Source key="pair" node={pairShell!} render={(s,parts,r)=>{if(s===pairShell){r.value=pair;r["aria-label"]="الصف والمادة";r.onChange=(e:React.ChangeEvent<HTMLSelectElement>)=>setPair(e.target.value);return createElement(s.tag,r,<option value="">جميع الصفوف والمواد</option>,...pairs.map(([id,label])=><option key={id} value={id}>{label}</option>));}return createElement(s.tag,r,...parts());}}/>);
  return createElement(n.tag,p,...child());
 }}/>;
 return <SectionFrame name={saved?"saved":"recent"}><SectionHeader name={saved?"saved":"recent"}/>
 {!saved&&<Source node={sections.recentFilters} render={(n,child,p)=>n===sections.recentFilters?createElement(n.tag,{...p,role:"group","aria-label":"تصفية الأعمال"},...["",...kinds].map(k=><button data-source-node data-source-control className={type===k?allClass:plainClass} key={k} aria-pressed={type===k} onClick={()=>setType(k as Shortcut|"")}>{k?cards[k as Task].title:"الكل"}</button>)):createElement(n.tag,p,...child())}/>}
 {filters}<p data-source-node className="text-xs font-medium text-teachpad-muted" role="status">عدد الموارد المعروضة: {artifacts.length}</p>
 {artifacts.length?<Source node={sections.resourceGrid} render={(n,child,p)=>n===sections.resourceGrid?createElement(n.tag,p,...artifacts.map(renderRow)):createElement(n.tag,p,...child())}/>:<Source node={empty} render={(n,child,p)=>{
  if(n.binding==="emptyTitle")return createElement(n.tag,p,total?"لا توجد نتائج مطابقة":saved?"لا توجد موارد محفوظة بعد":"لا توجد أعمال بعد");
  if(n.binding==="emptyDescription")return createElement(n.tag,p,saved?"احفظ الموارد المهمة لتعود إليها بسرعة.":"ابدأ باختيار درس وإنشاء أول مورد.");
  if(n.binding==="emptyActions")return createElement(n.tag,p,<button className="text-sm font-bold text-teachpad-blue" onClick={()=>{if(total){setQuery("");setType("");setPair("");}else home();}}>{total?"مسح البحث والتصفية":"العودة للرئيسية"}</button>);
  return createElement(n.tag,p,...child());
 }}/>}</SectionFrame>;
}
