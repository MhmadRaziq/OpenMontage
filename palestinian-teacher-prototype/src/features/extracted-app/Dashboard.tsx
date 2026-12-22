import {createElement,useState,type ReactNode} from "react";
import {Source,templates,type SourceNode,type Renderer} from "./Source";
import {ClipboardCheck} from "lucide-react";
import {firstResourcePaths} from "../auth/model";
import {documentToolRegistry} from "../../lib/document-tool-registry";
import {CapturedMotion} from "./Motion";
import {Icon} from "../../components";
import {cards,toolAccentStyle,type Shortcut} from "../tool-identities";
import type {Artifact} from "../../types";
import "./tool-grid.css";

function find(node:SourceNode,test:(n:Exclude<SourceNode,string>)=>boolean):Exclude<SourceNode,string>|undefined{
  if(typeof node==="string")return;
  if(test(node))return node;
  for(const child of node.children){const result=find(child,test);if(result)return result;}
}
function childrenOf(node:SourceNode){return typeof node==="string"?[]:node.children.filter((n):n is Exclude<SourceNode,string>=>typeof n!=="string");}

const stats=find(templates.dashboard,n=>n.binding==="stats")!;
const quick=find(templates.dashboard,n=>n.binding==="quick")!;
const recent=find(templates.dashboard,n=>n.binding==="recent")!;
const recentList=find(recent,n=>n.props.class==="space-y-2")!;
const recentRow=childrenOf(recentList)[0];
const quickGrid=find(quick,n=>String(n.props.class).includes("grid"))!;
const quickCards=childrenOf(quickGrid);

export function ExtractedDashboard({
  name,
  plan,
  remaining,
  counts,
  artifacts,
  open,
  go,
  billing,
  openArtifact,
  customize,
  children
}:{
  name:string;
  plan:string;
  remaining:number;
  counts:Record<string,number>;
  artifacts:Artifact[];
  open:(id:Shortcut)=>void;
  go:(id:"books"|"tools"|"resources"|"saved")=>void;
  billing:()=>void;
  openArtifact:(id:string)=>void;
  customize:()=>void;
  children?:ReactNode;
}){
  const [query,setQuery]=useState("");
  const statIds:Shortcut[]=["lesson_plan","worksheet","exam","books"];
  const render:Renderer=(node,renderChildren,props)=>{
    if(node.binding==="stats")return createElement(node.tag,props,...childrenOf(stats).map((card,i)=>{
      const id=statIds[i];let paragraph=0;
      return <Source key={id} node={card} render={(n,child,p)=>{
        if(n===card){p.href=id==="books"?"/app/books":`/app/create/${id.replace("_","-")}`;p.onClick=(event:React.MouseEvent)=>{event.preventDefault();id==="books"?go("books"):open(id);};p["aria-label"]=cards[id].title;}
        if(n.tag==="p"){const value=[cards[id].title,String(counts[id]??0),id==="books"?"مواد مسندة":"تم إنشاؤها"][paragraph++];return createElement(n.tag,p,value);}
        if(n.tag==="svg"&&i>1)return <Icon name={cards[id].icon} className={p.className}/>;
        return createElement(n.tag,p,...child());
      }}/>;
    }));
    if(node.binding==="recent")return <Source node={recent} render={(n,child,p)=>{
      if(n===recentList)return createElement(n.tag,p,artifacts.length?artifacts.slice(0,3).map(artifact=>{
        let paragraph=0;
        return <Source key={artifact.id} node={recentRow} render={(row,parts,r)=>{
          if(row===recentRow){r.href="#";r.onClick=(event:React.MouseEvent)=>{event.preventDefault();openArtifact(artifact.id);};}
          if(row.tag==="p")return createElement(row.tag,r,paragraph++===0?artifact.title:[artifact.scope.gradeLabel,artifact.scope.subjectLabel,...artifact.scope.lessonLabels].filter(Boolean).join(" · "));
          if(row.tag==="span")return createElement(row.tag,r,artifact.type==="exam"?"اختبار":artifact.type==="lesson_plan"?"تحضير درس":"ورقة عمل");
          return createElement(row.tag,r,...parts());
        }}/>;
      }):<div className="py-6 text-center text-sm text-teachpad-muted"><p>لا توجد أعمال بعد</p><button className="text-teachpad-blue" onClick={()=>go("books")}>اختر درسًا لإنشاء أول مورد</button></div>);
      if(n.tag==="a"){p.href="/app?view=resources";p.onClick=(event:React.MouseEvent)=>{event.preventDefault();go("resources");};}
      return createElement(n.tag,p,...child());
    }}/>;
    if(node.binding==="quick")return <Source node={quick} render={(n,child,p)=>{
      if(n===quickGrid)return createElement(n.tag,p,...quickCards.map((card,i)=>{
        const ids=["lesson_plan","worksheet","exam","books","tools"] as const;const id=ids[i];
        let paragraph=0;
        return <Source key={id} node={card} render={(c,parts,r)=>{
          if(c===card){r.href=id==="books"?"/app/books":"/app";r.onClick=(event:React.MouseEvent)=>{event.preventDefault();id==="tools"||id==="books"?go(id):open(id);};}
          if(c.tag==="p")return createElement(c.tag,r,paragraph++===0?(id==="tools"?"كل الأدوات":cards[id].title):(id==="tools"?"اختر أداة التحضير المناسبة":cards[id].desc));
          return createElement(c.tag,r,...parts());
        }}/>;
      }));
      if(n.tag==="button"){p.onClick=customize;}
      return createElement(n.tag,p,...child());
    }}/>;
    if(node.binding==="ask")return <Source node={node} render={(n,child,p)=>{
      if(n.tag==="input"&&p.type!=="file"){
        p.placeholder="ابحث في كتبك أو اختر أداة الإنشاء";p["aria-label"]="ابحث في كتبك";p.value=query;delete p.defaultValue;p.onChange=(event:React.ChangeEvent<HTMLInputElement>)=>setQuery(event.target.value);p.onKeyDown=(event:React.KeyboardEvent)=>{if(event.key==="Enter")go("books");};
      }
      if(n.tag==="button"){p.disabled=true;p.title="غير متاح حاليًا";}
      return createElement(n.tag,p,...child());
    }}/>;
    if(node.action==="billing")props.onClick=billing;
    if(node.tag==="a"&&node.action){props.href="/app?view=tools";props.onClick=(event:React.MouseEvent)=>{event.preventDefault();go("tools");};}
    return createElement(node.tag,props,...renderChildren());
  };
  return (
    <>
      <Source node={templates.dashboard} render={render} slots={{
        plan:<><strong>{plan}</strong><span className="font-medium text-teachpad-muted"> — متبقي {remaining} عمليات إنشاء</span></>,
        greeting:<>{name?`مرحباً ${name}`:"مرحبا بك"}<img className="h-10 w-10 shrink-0 object-contain sm:h-14 sm:w-14" src="/teachpad-app/assets/icons/greeting-evening.webp" alt=""/></>,
        outlet:<>{children}</>,
      }} />
      <CapturedMotion surface="dashboard"/>
    </>
  );
}

export function ExtractedTools({
  open,
  remaining,
  billing
}:{
  open:(id:Shortcut)=>void;
  remaining:number;
  billing:()=>void;
}){
  const grid=find(templates.tools,n=>n.binding==="toolGrid")!;
  const originals=childrenOf(grid);
  const identities=[
    {id:"worksheet",source:1,title:cards.worksheet.title,description:cards.worksheet.desc,capability:"worksheet"},
    {id:"exam",source:2,title:cards.exam.title,description:cards.exam.desc,capability:"daily_exam",glyph:ClipboardCheck},
    {id:"lesson_plan",source:0,title:cards.lesson_plan.title,description:cards.lesson_plan.desc,capability:"lesson_plan"},
    {id:"notes",source:3,title:"ملخص الدرس",description:"راجع أفكار الدرس ومفرداته"},
    {id:"activity",source:4,title:cards.activity.title,description:"خطّط لنشاط صفي وحدّد مواده"},
    {id:"writing",source:5,title:cards.writing.title,description:"صُغ رسائل للأهالي وملاحظات للطلبة"},
    {id:"presentation",source:2,title:cards.presentation.title,description:"نظّم أفكار الدرس في شرائح للحصة"},
  ] as const;
  return (
    <>
      <Source node={templates.tools} slots={{plan:<><strong>نسخة تجريبية</strong><span className="font-medium text-teachpad-muted"> — متبقي {remaining} عمليات إنشاء</span></>}} render={(node,child,p)=>{
        if(node.action==="billing")p.onClick=billing;
        if(node.binding==="toolGrid")return createElement(node.tag,p,...identities.map(item=>{
          const card=originals[item.source];
          const available="capability" in item&&documentToolRegistry[item.capability].enabled;
          const preview=["presentation","notes","activity","writing"].includes(item.id),navigable=available||preview;
          const icon=find(card,n=>n.tag==="svg");
          return <Source key={item.id} node={card} render={(n,parts,r)=>{
            if(n===card){r.href=preview?`/app/create/${item.id}`:available?firstResourcePaths[item.id as "worksheet"|"lesson_plan"|"exam"]:undefined;r.role="link";r.tabIndex=0;r["data-tool"]=item.id;r.style={...r.style,...toolAccentStyle(item.id)};r["aria-disabled"]=!navigable;r["data-tool-capability"]=preview?"PREVIEW":"GENERATE";r["data-unavailable-reason"]=available?undefined:"TOOL_NOT_IMPLEMENTED";
              r.onClick=(event:React.MouseEvent)=>{if(navigable&&(event.metaKey||event.ctrlKey||event.shiftKey||event.altKey))return;event.preventDefault();if(navigable)open(item.id);};
              r.onKeyDown=(event:React.KeyboardEvent)=>{if(event.key==="Enter"&&!navigable)event.preventDefault();};
            }
            if(n===icon){r["data-tool-icon"]=item.id;if("glyph" in item)return createElement(item.glyph,{...r,className:String(r.className).replace(/lucide-[\w-]+/g,"")});}
            if(n.tag==="h2")return createElement(n.tag,r,item.title);
            if(n.tag==="p")return createElement(n.tag,r,available?item.description:preview?`معاينة الخطوات — ${item.description}`:`غير متاح حاليًا — ${item.description}`);
            return createElement(n.tag,r,...parts());
          }}/>;
        }));
        return createElement(node.tag,p,...child());
      }}/>
      <CapturedMotion surface="tools"/>
    </>
  );
}