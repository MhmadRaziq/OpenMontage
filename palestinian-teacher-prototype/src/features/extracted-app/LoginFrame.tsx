import {createElement,useLayoutEffect,useState,type ReactNode} from "react";
import {Source,templates,type Renderer} from "./Source";
import {soundsEnabled,setSoundsEnabled,noteGesture,playCue} from "./original-sound";
import {useSourceSound} from "./useSourceSound";
import "./original-scoped.css";
import "./arabic-adapter.css";
export function ExtractedLoginFrame({children}:{children:ReactNode}){
 const [dark,setDark]=useState(()=>document.documentElement.dataset.theme==="dark");
 const [sound,setSound]=useState(soundsEnabled);
 useSourceSound();
 useLayoutEffect(()=>{
  const html=document.documentElement;html.dataset.teachpadApp="true";html.lang="ar";html.dir="rtl";
  let saved:string|null=null;try{saved=localStorage.getItem("musanid-app-theme");}catch{/* System preference remains available. */}
  const next=saved?saved==="dark":matchMedia("(prefers-color-scheme: dark)").matches;
  setDark(next);html.dataset.theme=next?"dark":"light";html.classList.toggle("dark",next);html.style.colorScheme=next?"dark":"light";
  return()=>{delete html.dataset.teachpadApp;};
 },[]);
 const render:Renderer=(node,parts,p)=>{
  if(node===templates.login){p["data-extracted-login"]=true;}
  if(node.tag==="img"&&String(node.props.src).includes("teachpad-logo")){p.src="/brand/musanid-logo.png";p.alt="مساند";}
  if(node.action==="theme"){
   p["aria-label"]="الوضع الداكن";p["aria-checked"]=dark;p["data-dark"]=String(dark);
   p.onClick=()=>{const next=!dark;setDark(next);const h=document.documentElement;h.dataset.theme=next?"dark":"light";h.classList.toggle("dark",next);h.style.colorScheme=next?"dark":"light";try{localStorage.setItem("musanid-app-theme",next?"dark":"light");}catch{/* Toggle works without storage. */}};
  }
  if(node.props["data-ui-sound"]!==undefined){p["aria-label"]="أصوات الواجهة";p["aria-checked"]=sound;p["data-ui-sound"]="off";p.onClick=()=>{const next=!sound;setSound(next);setSoundsEnabled(next);if(next){noteGesture();playCue("menu");}};}
  if(node.tag==="a"){p.href="/";p["aria-label"]="مساند، الرئيسية";}
  return createElement(node.tag,p,...parts());
 };
 return <Source node={templates.login} slots={{login:children}} render={render}/>;
}

type Node = import("./Source").SourceNode;
function findNode(node:Node,test:(node:Exclude<Node,string>)=>boolean):Exclude<Node,string>|undefined{
 if(typeof node==="string")return;
 if(test(node))return node;
 for(const child of node.children){const result=findNode(child,test);if(result)return result;}
}
const sourceForm=findNode(templates.login,node=>node.tag==="form")!;
const sourceSubmit=findNode(sourceForm,node=>node.tag==="button"&&node.props.type==="submit")!;
export function CapturedSubmit({children,disabled}:{children:ReactNode;disabled?:boolean}){
 return <Source node={sourceSubmit} render={(node,parts,props)=>node===sourceSubmit?createElement(node.tag,{...props,disabled},children):createElement(node.tag,props,...parts())}/>;
}
export function CapturedField({name,label,value,onChange,type="text",required=true,autoComplete,minLength,maxLength,placeholder}:{name:string;label:string;value:string;onChange:(value:string)=>void;type?:string;required?:boolean;autoComplete?:string;minLength?:number;maxLength?:number;placeholder?:string}){
 const [visible,setVisible]=useState(false);
 const template=findNode(sourceForm,node=>node.tag==="label"&&!!findNode(node,child=>child.tag==="input"&&child.props.name===(type==="password"?"password":"email")))!;
 const originalInput=findNode(template,node=>node.tag==="input")!;
 return <Source node={template} render={(node,parts,props)=>{
  if(node===template)props.htmlFor=`auth-${name}`;
  if(node.tag==="span"&&node.children.every(child=>typeof child==="string"))return createElement(node.tag,props,label);
  if(node===originalInput){if(name==="code"){props.inputMode="numeric";props.autoFocus=true;}props.id=`auth-${name}`;props.name=name;props.type=type==="password"&&visible?"text":type;props.value=value;delete props.defaultValue;props.required=required;props.onChange=(event:React.ChangeEvent<HTMLInputElement>)=>onChange(event.target.value);props.autoComplete=autoComplete;props.minLength=minLength;props.maxLength=maxLength;props.placeholder=placeholder;props.dir=type==="email"||type==="password"?"ltr":"auto";}
  if(node.tag==="button"){props.onClick=()=>setVisible(v=>!v);props["aria-label"]=visible?"إخفاء كلمة المرور":"إظهار كلمة المرور";}
  return createElement(node.tag,props,...parts());
 }}/>;
}
const loginBody=findNode(templates.login,node=>node.slotChildren==="login")!;
const headingNode=loginBody.children.find((node):node is Exclude<Node,string>=>typeof node!=="string"&&node.tag==="div")!;
const googleNode=loginBody.children.find((node):node is Exclude<Node,string>=>typeof node!=="string"&&node.tag==="button")!;
export function CapturedAuthHeading({title,subtitle}:{title:string;subtitle:string}){
 return <Source node={headingNode} render={(node,parts,props)=>node.tag==="h1"?createElement(node.tag,props,title):node.tag==="p"?createElement(node.tag,props,subtitle):createElement(node.tag,props,...parts())}/>;
}
export function CapturedGoogle({disabled,onClick}:{disabled:boolean;onClick:()=>void}){
 return <Source node={googleNode} render={(node,parts,props)=>{if(node===googleNode){props.disabled=disabled;props.onClick=onClick;}return createElement(node.tag,props,...parts());}}/>;
}
