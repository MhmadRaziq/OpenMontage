import {useEffect,useRef,useState} from "react";
import manifest from "./manifest.json";
import {mountPublicBehavior} from "./behavior";
const titles:Record<string,string>={'school-excellence':'التميز المدرسي','ai-tools':'أدوات المعلم','lesson-plan-generator':'تحضير الدروس','worksheet-generator':'أوراق العمل','presentation-generator':'العروض التعليمية','notes-generator':'ملخصات الدروس','classroom-activity-generator':'الأنشطة الصفية',pricing:'الخطط',academy:'ورش المعلمين',contact:'تواصل معنا',privacy:'الخصوصية',terms:'شروط الاستخدام',refund:'الاسترداد والإلغاء'};
export function PublicPage({page,english=false}:{page:keyof typeof manifest;english?:boolean}){
 const [html,setHtml]=useState('');const host=useRef<HTMLDivElement>(null);
 useEffect(()=>{
  let live=true;const root=document.documentElement;root.lang=english?'en':'ar';root.dir=english?'ltr':'rtl';if(!english)root.dataset.publicAr='true';document.title=(english?page:titles[page])+' | '+(english?'TeachPad':'مساند');
  let theme=matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';try{theme=localStorage.getItem('musanid-landing-theme')??theme;}catch{/* Use system preference. */}
  root.dataset.theme=theme;root.classList.toggle('dark',theme==='dark');root.style.colorScheme=theme;
  const links=manifest[page].stylesheets.map(href=>{const link=document.createElement('link');link.rel='stylesheet';link.href=href;document.head.append(link);return link;});
  const localized=document.createElement('link');localized.rel='stylesheet';localized.href='/teachpad-public/public-localization.css';document.head.append(localized);links.push(localized);
  void Promise.all([fetch(`/teachpad-public/${page}.${english?'en':'ar'}.html`).then(r=>{if(!r.ok)throw Error('تعذر تحميل الصفحة');return r.text();}),...links.map(link=>new Promise<void>(resolve=>{link.onload=()=>resolve();link.onerror=()=>resolve();}))]).then(([text])=>{if(live)setHtml(text as string);});
  return()=>{live=false;links.forEach(link=>link.remove());delete root.dataset.publicAr;};
 },[page,english]);
 useEffect(()=>{if(!html||!host.current)return;return mountPublicBehavior(host.current,page,english);},[html,page,english]);
 return <div ref={host} data-public-host={page} dangerouslySetInnerHTML={{__html:html}}/>;
}
