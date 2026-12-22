import { createElement, type ReactNode } from "react";
export type SourceNode = string | { tag:string; props:Record<string,any>; children:SourceNode[]; action?:string; binding?:string; slotChildren?:string; slotProps?:string; omit?:boolean; choiceTemplates?:{selected:SourceNode;idle:SourceNode} };
export type SourceMap = Record<string,SourceNode>;
export const templates = import.meta.glob<SourceMap>("./templates.json",{eager:true,import:"default"})["./templates.json"];
const aliases:Record<string,string>={class:"className",for:"htmlFor",tabindex:"tabIndex",srcset:"srcSet",viewbox:"viewBox",preserveaspectratio:"preserveAspectRatio",autocomplete:"autoComplete",autocapitalize:"autoCapitalize",autocorrect:"autoCorrect",spellcheck:"spellCheck",inputmode:"inputMode",maxlength:"maxLength",minlength:"minLength",readonly:"readOnly",autofocus:"autoFocus",crossorigin:"crossOrigin",fetchpriority:"fetchPriority",enterkeyhint:"enterKeyHint",'xlink:href':"xlinkHref",'xmlns:xlink':"xmlnsXlink",'gradientunits':"gradientUnits",'gradienttransform':"gradientTransform",'clippathunits':"clipPathUnits"};
const booleans=new Set(["disabled","checked","selected","required","multiple","hidden","open","autofocus","readonly","novalidate","muted","loop","autoplay"]);
export function sourceProps(raw:Record<string,any>):Record<string,any>{
 const props:Record<string,any>={};
 for(const [attribute,value] of Object.entries(raw)){
  if(attribute.startsWith("on"))continue;
  if(attribute==="style"){
   const style:Record<string,string>={};
   for(const declaration of String(value??"").split(";")){
    const colon=declaration.indexOf(":");if(colon<0)continue;
    let name=declaration.slice(0,colon).trim();if(!name.startsWith("--"))name=name.replace(/-([a-z])/g,(_,letter:string)=>letter.toUpperCase());
    style[name]=declaration.slice(colon+1).trim();
   }props.style=style;continue;
  }
  const name=aliases[attribute]??(attribute.includes("-")&&!attribute.startsWith("data-")&&!attribute.startsWith("aria-")?attribute.replace(/-([a-z])/g,(_,letter:string)=>letter.toUpperCase()):attribute);
  props[name]=booleans.has(attribute)?value!==false:value??"";
 }
 if(props.src?.startsWith("/_next/image?")) props.src=new URLSearchParams(props.src.split("?")[1]).get("url")??props.src;
 if(props.src&&props.src.startsWith("/")&&!props.src.startsWith("/brand/"))props.src="/teachpad-app"+props.src;
 if(props.srcSet)delete props.srcSet;
 if(props.value!==undefined){props.defaultValue=props.value;delete props.value;}
 return props;
}
const copy:Record<string,string>={
 "New chat":"محادثة جديدة","Conversations":"المحادثات","Elif 2.0":"مساند",
 "Ask me anything about the chapter you are teaching.":"كيف أستطيع مساعدتك في الدرس؟",
 "I read every answer out of the book your students hold. When the book does not cover something, I will say so.":"اختر الدرس من المنهاج الفلسطيني لتحضير مواردك التعليمية. المساعد الذكي معاينة تجريبية.",
 "Verify if the Class 10 Science textbook explains why the sky is blue.":"فسّر تغيّر ظل الشجرة",
 "Design a structured Class 12 Physics lesson plan on capacitors.":"حضّر حصة عن الكسور",
 "Compare heredity and evolution using textbook definitions for a board lesson.":"لخّص أحداث الحكاية",
 "Find the trigonometry warning on sin A misconceptions to fix in 5 mins.":"اقترح نشاطًا في ساحة المدرسة",
 "Listening…":"جارٍ الاستماع…","Listening":"الاستماع","Recent Chats":"آخر المحادثات","No recent chats":"لا توجد محادثات بعد",
 "Start a conversation with Elif and your threads will appear here.":"المساعد الذكي سيكون متاحًا في المرحلة القادمة.",
 "Home":"الرئيسية","Elif":"مساند","AI Tools":"أدوات الإنشاء","Books":"كتبي","Workshops":"ورش العمل",
 "Recent":"آخر الأعمال","Saved":"المحفوظات","Billing":"الخطة والاستخدام","Settings":"الإعدادات",
 "Main navigation":"التنقل الرئيسي","Primary navigation":"التنقل على الجوال","More":"المزيد",
 "Open navigation":"فتح القائمة","Open profile":"قائمة الملف الشخصي","Open account menu":"قائمة الملف الشخصي",
 "Dark mode":"الوضع الداكن","Switch to dark mode":"التبديل إلى الوضع الداكن","Switch to light mode":"التبديل إلى الوضع الفاتح",
 "Upgrade":"عرض الخطة","Free plan":"الخطة التجريبية","View All Tools":"كل الأدوات",
 "What are you teaching today? Ask Elif, or pick a tool.":"ماذا تريد أن تنجز اليوم؟ اختر درسك أو أداة الإنشاء.",
 "Choose the":"اختر","classroom tool":"أداة الإنشاء","you need.":"التي تحتاجها.",
 "Recent Generations":"آخر أعمالك","View All":"عرض الكل","Quick Access":"الوصول السريع","Customize":"تخصيص",
 "Total Created":"تم إنشاؤها","Lesson Planner":"تحضير الدروس","Lesson Plan Generator":"تحضير الدروس",
 "Worksheet Generator":"ورقة عمل","Presentation Generator":"عرض تعليمي","Notes Generator":"ملخص الدرس",
 "Continue with Google":"المتابعة باستخدام Google",
 "Welcome!":"مرحبا بك","Sign in and pick up your classroom work right where you left it.":"تابع مواردك التعليمية من حيث توقفت.",
 "Teaching":"التعليم","is the art of turning curiosity into confidence.”":"هو فن تحويل الفضول إلى ثقة.»",
 "Welcome to the workspace built to make every class easier to plan and brighter to teach.":"مساحتك لتحضير أسهل وتعليم أفضل.",
 "Your classroom workspace":"مساحتك التعليمية","Start streak":"استخدامك","🔥 Start streak":"عرض رصيدك",
};
export function arabic(value:string):string{const clean=value.trim();return copy[clean]?value.replace(clean,copy[clean]):value.replace(/Teach[Pp]ad(?:\.in)?/g,"مساند");}
export type Renderer = (node:Exclude<SourceNode,string>,children:()=>ReactNode[],props:Record<string,any>)=>ReactNode|undefined;
export function Source({node,render,slots={},translate=arabic}:{node:SourceNode;render?:Renderer;slots?:Record<string,ReactNode>;translate?:(value:string)=>string}){
 function visit(n:SourceNode,key:string):ReactNode{
  if(!n)return null;
  if(typeof n==="string")return translate(n);
  if(n.omit)return null;
  const props=sourceProps(n.props);props.key=key;props["data-source-node"]=true;
  if(n.tag==="button")props["data-source-control"]=true;
  for(const name of ["aria-label","title","alt","placeholder"])if(typeof props[name]==="string")props[name]=translate(props[name]);
  const children=()=>n.slotChildren&&n.slotChildren in slots?[slots[n.slotChildren]]:n.children?.map((c,i)=>visit(c,`${key}-${i}`))??[];
  if(render){const result=render(n,children,props);if(result!==undefined)return result;}
  return createElement(n.tag,props,...children());
 }
 return <>{visit(node,"source")}</>;
}
