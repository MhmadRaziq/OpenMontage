import {createElement,useEffect,useState} from "react";
import {Source,type SourceNode,type Renderer} from "./Source";
const source=import.meta.glob<SourceNode>("./assistant.json",{eager:true,import:"default"})["./assistant.json"];
export function ExtractedAssistant({onHome=()=>location.assign("/app"),onBooks=()=>location.assign("/app/books")}: {onHome?:()=>void;onBooks?:()=>void}){
 const [prompt,setPrompt]=useState("");const [notice,setNotice]=useState(false);const [history,setHistory]=useState(true);
 const [drawer,setDrawer]=useState(false);
 useEffect(()=>{const close=(event:KeyboardEvent)=>{if(event.key==="Escape")setDrawer(false);};const media=matchMedia("(min-width:1024px)");const resize=()=>setDrawer(false);document.addEventListener("keydown",close);media.addEventListener("change",resize);return()=>{document.removeEventListener("keydown",close);media.removeEventListener("change",resize);};},[]);
 const render:Renderer=(node,children,props)=>{
  if(node===source)return createElement("div",{...props,"data-extracted-assistant":true,"data-history-drawer":drawer},...children());
  if(node.props["data-rail"]!==undefined)props["data-rail"]=history?"open":"closed";
  // The capture contains a measured desktop width; the live flex pane owns this size.
  if(String(props.className).includes("composer-slot")){props["data-pinned"]="false";delete props.style;}
  if(node.tag==="textarea"||(node.tag==="input"&&props.type!=="file")){
   props.value=prompt;delete props.defaultValue;props.onChange=(event:React.ChangeEvent<HTMLTextAreaElement>)=>setPrompt(event.target.value);props.placeholder="مثال: اقترح نشاطًا لرصد الظل";props["aria-label"]="سؤالك";props["aria-describedby"]="assistant-preview-status";
   props.onKeyDown=(event:React.KeyboardEvent)=>{if(event.key==="Enter"&&!event.shiftKey){event.preventDefault();setNotice(true);}};
  }
  if(node.tag==="a"&&props["data-elif-action"]==="navigate_home"){props.href="/app";props["aria-label"]="العودة للرئيسية";props.title="العودة للرئيسية";props.onClick=(event:React.MouseEvent)=>{event.preventDefault();onHome();};}
  else if(node.tag==="a"){props["aria-label"]="محادثة جديدة";props.title="محادثة جديدة";props.href="/app?view=assistant";props.onClick=(event:React.MouseEvent)=>{event.preventDefault();setPrompt("");setNotice(false);};}
  if(node.tag==="button"){
   const action=props["data-elif-action"];
   if(action==="books_open"){props.onClick=onBooks;props["aria-label"]="كتبي";props.title="كتبي";}
   else if(action==="welcome_select")props.onClick=()=>{setPrompt(["اشرح لماذا يتغيّر ظل شجرة في ساحة المدرسة خلال النهار.","حضّر حصة عن الكسور باستخدام مثال تدريبي من قطف الزيتون.","لخّص أحداث الحكاية التي أقدّمها ورتّبها من البداية إلى النهاية.","اقترح نشاطًا لرصد أماكن الظل في ساحة المدرسة وتسجيلها في جدول."][Number(props["data-elif-position"])||0]);};
   else if(action==="history_toggle"){props.onClick=()=>setHistory(value=>!value);props["aria-expanded"]=history;props["aria-label"]=history?"إخفاء المحادثات":"إظهار المحادثات";props.title=props["aria-label"];}
   else if(action==="history_drawer_open"){props.onClick=()=>setDrawer(true);props["aria-expanded"]=drawer;props["aria-label"]="آخر المحادثات";}
   else if(node.props["data-theme-toggle"]!==undefined){props["aria-label"]="الوضع الداكن";const dark=document.documentElement.dataset.theme==="dark";props["aria-checked"]=dark;props["data-dark"]=String(dark);props.onClick=()=>document.querySelector<HTMLButtonElement>('[data-extracted-app] [data-theme-toggle]')?.click();}
   else if(action==="new_chat"){props.onClick=()=>{setPrompt("");setNotice(false);};}
   else if(action==="send"||action==="question_submit"){props.onClick=()=>setNotice(true);props.disabled=!prompt.trim();}
   else {props.disabled=true;props.title="غير متاح حاليًا";
    const labels:Record<string,string>={attachment_open:"إرفاق صورة",recording_start:"تسجيل السؤال",voice_toggle:"المحادثة الصوتية"};if(labels[action])props["aria-label"]=labels[action];}
  }
  if(node.tag==="aside"&&String(props.className).includes("rail")){
   props.hidden=!history&&!drawer;
   if(drawer){props.role="dialog";props["aria-modal"]=true;props["aria-label"]="آخر المحادثات";return <><button data-source-node className="jsx-db072ed9ebe86bc5 scrim" aria-label="إغلاق المحادثات" onClick={()=>setDrawer(false)}/>{createElement(node.tag,props,<button data-source-node className="jsx-4194053a8c1af842 fold" aria-label="إغلاق المحادثات" autoFocus onClick={()=>setDrawer(false)}>×</button>,...children())}</>;}
  }
  if(node.tag==="p"&&String(props.className).includes("jsx-13d8846688c30ecd")){props.id="assistant-preview-status";props.role=notice?"status":undefined;if(notice)return createElement(node.tag,props,"هذه معاينة للمساعد؛ المحادثة الذكية غير متاحة حاليًا. اختر كتابك لبدء التحضير.");}
  if(node.tag==="form"){props["aria-label"]="معاينة مساعد مساند";props.onSubmit=(event:React.FormEvent)=>{event.preventDefault();setNotice(true);};}
  return createElement(node.tag,props,...children());
 };
 return <Source node={source} render={render}/>;
}
