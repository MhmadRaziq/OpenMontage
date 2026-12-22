import {createElement,useLayoutEffect,useRef,useState,type ReactNode} from "react";
import {Source,templates,type Renderer} from "./Source";
import {soundsEnabled,setSoundsEnabled,noteGesture,playCue} from "./original-sound";
import {useSourceSound} from "./useSourceSound";
import type {TeacherAccount} from "../auth/model";
import type {Destination} from "../Shell";
import type {Theme} from "../../types";
import "./original-scoped.css";
import "./arabic-adapter.css";
import {sidebarEvent} from "./Appearance";

const destinations:Record<string,Destination>={
  "/dashboard":"home",
  "/elif":"assistant",
  "/dashboard/classroom-tools":"tools",
  "/dashboard/textbooks":"books",
  "/dashboard/workshops":"workshops",
  "/dashboard/recent-generations":"resources",
  "/dashboard/resources":"saved",
  "/dashboard/billing":"billing",
  "/dashboard/settings":"account",
  "/dashboard/profile":"account"
};

const hrefs:Record<string,string>={
  home:"/app",
  assistant:"/app?view=assistant",
  tools:"/app?view=tools",
  books:"/app/books",
  resources:"/app?view=resources",
  workshops:"/app?view=workshops",
  saved:"/app?view=saved",
  billing:"/app?view=billing",
  account:"/app?view=account"
};

export function ExtractedShell({
  account,
  page,
  onNavigate,
  onLogout,
  children,
  busy=false,
  theme="light",
  onThemeChange
}:{
  account:TeacherAccount;
  page:Destination;
  onNavigate:(page:Destination)=>void;
  onLogout:()=>Promise<void>;
  children:ReactNode;
  busy?:boolean;
  theme?:Theme;
  onThemeChange?:(theme:Theme)=>void;
}){
  const [expanded,setExpanded]=useState(false),[menu,setMenu]=useState<"account"|"mobile"|null>(null),[sound,setSound]=useState(soundsEnabled);
  const [pinned,setPinned]=useState(()=>localStorage.getItem('musanid-sidebar-style')==='expanded');
  const railOpen=expanded||pinned;
  const menuRef=useRef<HTMLDivElement>(null);
  useSourceSound();
  useLayoutEffect(()=>{
    document.documentElement.dataset.teachpadApp="true";
    const close=(event:PointerEvent)=>{if(menuRef.current&&!menuRef.current.contains(event.target as Node))setMenu(null);};
    const escape=(event:KeyboardEvent)=>{if(event.key==="Escape"){setMenu(null);setExpanded(false);}};
    document.addEventListener("pointerdown",close);document.addEventListener("keydown",escape);
    const sync=()=>setPinned(localStorage.getItem('musanid-sidebar-style')==='expanded');window.addEventListener(sidebarEvent,sync);
    const syncSound=()=>setSound(soundsEnabled());window.addEventListener('teachpad:sounds',syncSound);
    return()=>{delete document.documentElement.dataset.teachpadApp;document.removeEventListener("pointerdown",close);document.removeEventListener("keydown",escape);window.removeEventListener(sidebarEvent,sync);window.removeEventListener('teachpad:sounds',syncSound);};
  },[]);
  const render:Renderer=(node,children,props)=>{
    if(node.slotChildren==="outlet")return <>{outlet}</>;
    if(page==="assistant"&&typeof templates.shell!=="string"&&node===templates.shell.children[2])return null;
    if(node===templates.shell){
      props["data-extracted-app"]=true;
      props.dir="rtl";
      props.lang="ar";
      props.className = (props.className??"") + " teacher-shell";
      if(page==="assistant")props.className += " bg-transparent text-teachpad-ink max-w-full h-[var(--app-vv-h,100dvh)] overflow-clip";
      props.style={...props.style,"--app-rail-w":railOpen?"var(--rail-w)":"var(--rail-peek-w)"};
    }
    // Annotate chrome for print only; this attribute never hides it on screen.
    if(typeof templates.shell!=="string"&&templates.shell.children.includes(node)&&node.tag!=="main")props["data-shell-chrome"]=true;
    if(node.action==="rail"){
      props["data-extracted-rail"]=true;
      props.style={...props.style,width:railOpen?"var(--rail-w)":"var(--rail-peek-w)"};
      props.onMouseEnter=()=>setExpanded(true);
      props.onMouseLeave=(event:React.MouseEvent<HTMLElement>)=>setExpanded(event.currentTarget.contains(document.activeElement));
      props.onFocus=()=>setExpanded(true);
      props.onBlur=(event:React.FocusEvent)=>{if(!event.currentTarget.contains(event.relatedTarget))setExpanded(event.currentTarget.matches(":hover"));};
    }
    if(node.tag==="nav"&&String(props.className??"").includes("relative z-10 flex flex-col items-center")){
      props.style={...props.style,width:"calc(var(--rail-peek-w) - 12px)"};
    }
    if(String(props.className??"").includes("rail-label-floating")&&railOpen)props.className+=" rail-label-visible";
    if(node.slotProps==="avatar"&&account.avatar)props.src=account.avatar;
    if(node.action?.startsWith("href:")){
      const destination=destinations[node.action.slice(5)];
      if(destination){
        props.href=hrefs[destination];
        props.onClick=(event:React.MouseEvent)=>{event.preventDefault();if(!busy){setMenu(null);onNavigate(destination);}};
        props["aria-current"]=destination===page?"page":undefined;
        if(String(props.className).includes("rail-nav-link"))props.className=String(props.className).replace(/text-teachpad-(ink|muted)/g,destination===page?"text-teachpad-ink":"text-teachpad-muted");
      }else return null;
    }
    if(node.action==="theme"){
      props["aria-label"]="الوضع الداكن";
      props["aria-checked"]=theme==="dark";
      props["data-dark"]=String(theme==="dark");
      props.onClick=()=>onThemeChange?.(theme==="dark"?"light":"dark");
    }
    if(node.action==="account"){
      props["aria-label"]="قائمة الملف الشخصي";
      props["aria-expanded"]=menu==="account";
      props.onClick=()=>setMenu(menu==="account"?null:"account");
    }
    if(node.action==="tools"){props["aria-label"]="أدوات الإنشاء";props.onClick=()=>onNavigate("tools");}
    if(node.action==="books"){props["aria-label"]="كتبي";props.onClick=()=>onNavigate("books");}
    if(node.action==="quota"){props["aria-label"]="عرض الخطة والاستخدام";props.onClick=()=>onNavigate("billing");}
    if(node.action==="menu"||node.action==="more"){props.onClick=()=>setMenu(menu==="mobile"?null:"mobile");props["aria-expanded"]=menu==="mobile";}
    if(node.tag==="button"&&busy)props.disabled=true;
    return createElement(node.tag,props,...children());
  };
  const outlet=children;
  return (
    <>
      <Source node={templates.shell} render={render} slots={{}}/>
      {menu&&<div className="source-menu-backdrop" onClick={()=>setMenu(null)}><div ref={menuRef} className="source-menu rail-surface" role={menu==="account"?"menu":"dialog"} aria-label={menu==="account"?"قائمة الحساب":"التنقل"} onClick={event=>event.stopPropagation()}>
        <strong>{account.name||"مساند"}</strong>
        {(menu==="account"?[["account","الحساب"],["billing","الخطة والاستخدام"]]:[["home","الرئيسية"],["tools","أدوات الإنشاء"],["books","كتبي"],["resources","آخر الأعمال"],["saved","المحفوظات"],["account","الإعدادات"]]).map(([id,label])=><button key={id} role={menu==="account"?"menuitem":undefined} onClick={()=>{setMenu(null);onNavigate(id as Destination);}}>{label}</button>)}
        <button role="switch" aria-label="أصوات الواجهة" aria-checked={sound} data-ui-sound="off" onClick={()=>{const next=!sound;setSound(next);setSoundsEnabled(next);if(next){noteGesture();playCue("menu");}}}>أصوات الواجهة · {sound?"مفعّلة":"متوقفة"}</button>
        <button onClick={()=>onThemeChange?.(theme==="dark"?"light":"dark")}>المظهر {theme==="dark"?"الفاتح":"الداكن"}</button>
        <button role={menu==="account"?"menuitem":undefined} onClick={()=>void onLogout()}>تسجيل الخروج</button>
      </div></div>}
    </>
  );
}
