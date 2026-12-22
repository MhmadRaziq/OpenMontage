import {mountPublicMotion} from "./motion";
import {noteGesture,playCue,setSoundsEnabled,soundsEnabled} from "../extracted-app/original-sound";
import tools from "./tool-catalog.json";
export function mountPublicBehavior(host:HTMLElement,page:string,english:boolean){
 const motionCleanup=mountPublicMotion(host,page),cleanups:(()=>void)[]=[];
 const on=(el:EventTarget,type:string,fn:EventListener)=>{el.addEventListener(type,fn);cleanups.push(()=>el.removeEventListener(type,fn));};
 const theme=host.querySelector<HTMLButtonElement>('[data-theme-toggle]');
 const updateTheme=()=>{const dark=document.documentElement.dataset.theme==='dark';document.documentElement.classList.toggle('dark',dark);document.documentElement.style.colorScheme=dark?'dark':'light';theme?.setAttribute('aria-checked',String(dark));if(theme)theme.dataset.dark=String(dark);};
 if(theme)on(theme,'click',()=>{const root=document.documentElement;root.dataset.theme=root.dataset.theme==='dark'?'light':'dark';updateTheme();try{localStorage.setItem('musanid-landing-theme',root.dataset.theme);}catch{/* Device storage is optional. */}});updateTheme();
 const sound=host.querySelector<HTMLButtonElement>('button[aria-label="أصوات الواجهة"],button[aria-label="App sounds"]');
 if(sound){sound.setAttribute('aria-checked',String(soundsEnabled()));on(sound,'click',()=>{const next=!soundsEnabled();setSoundsEnabled(next);sound.setAttribute('aria-checked',String(next));if(next){noteGesture();playCue('menu');}});}
 on(host,'click',event=>{const target=(event.target as Element).closest('a,button');if(!target||target.hasAttribute('disabled')||target.closest('[data-ui-sound="off"]'))return;noteGesture();playCue('section');});
 host.querySelectorAll<HTMLFormElement>('form').forEach(form=>{if(english)return;form.dataset.unavailableReason='WORKSHOP_REGISTRATION_NOT_IMPLEMENTED';form.querySelectorAll<HTMLInputElement>('input,select,textarea').forEach(input=>input.disabled=true);const button=form.querySelector<HTMLButtonElement>('button[type="submit"]');if(button){button.disabled=true;button.textContent='التسجيل غير متاح حاليًا';}on(form,'submit',e=>e.preventDefault());});
 // The captured five panels already exist; change only the original active class/ARIA state.
 const tabs=[...host.querySelectorAll<HTMLButtonElement>('[role="tab"][aria-controls^="se3-phase-"]')];
 if(page==='school-excellence'&&!english)host.querySelectorAll<HTMLButtonElement>('button:not([role="tab"])').forEach(button=>{if(button.closest('header'))return;if(button.textContent?.includes('استكشف مسار'))on(button,'click',()=>host.querySelector('.se3-journey')?.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth',block:'start'}));else if(button.textContent?.includes('أولويات'))on(button,'click',()=>location.assign('/contact'));});
 tabs.forEach((tab,index)=>on(tab,'click',()=>{tabs.forEach((item,i)=>{item.setAttribute('aria-selected',String(i===index));item.classList.toggle('is-active',i===index);const panel=host.querySelector<HTMLElement>('#'+item.getAttribute('aria-controls'));if(panel){panel.classList.toggle('is-active',i===index);panel.setAttribute('aria-hidden',String(i!==index));panel.style.opacity=String(i===index?1:0);panel.style.transform=i===index?'translateY(0)':'translateY(18px)';if(i===index&&!matchMedia('(prefers-reduced-motion: reduce)').matches)panel.animate([{opacity:0,transform:'translateY(18px)'},{opacity:1,transform:'translateY(0)'}],{duration:450,easing:'cubic-bezier(.16,1,.3,1)'});}});}));
 if(page==='ai-tools'){
  const section=host.querySelector<HTMLElement>('#showcase > section'),stage=section?.firstElementChild as HTMLElement|null;
  const dots=[...section?.querySelectorAll<HTMLButtonElement>('button')??[]];const images=[...section?.querySelectorAll<HTMLImageElement>('img')??[]];
  const panel=section?.querySelector<HTMLElement>('[class*="animate-[fadeTool_"]');let active=-1,frame=0;
  const activeDot=dots[0]?.className,inactiveDot=dots[1]?.className;
  function select(index:number){if(active===index||!panel)return;active=index;const t=tools[index],copy=english?{title:t.shortName,description:t.description,bullets:t.bullets,cta:t.cta}:t.ar;
   dots.forEach((d,i)=>{d.className=i===index?activeDot:inactiveDot;d.setAttribute('aria-pressed',String(i===index));d.setAttribute('aria-label',(english?'Show ':'عرض ')+(english?tools[i].name:tools[i].ar.title));});
   images.forEach((img,i)=>{img.className=img.className.replace(/-translate-y-1\/2 scale-100 opacity-100|-translate-y-\[68%\] scale-95 opacity-0|-translate-y-\[34%\] scale-95 opacity-0/g,i===index?'-translate-y-1/2 scale-100 opacity-100':i<index?'-translate-y-[68%] scale-95 opacity-0':'-translate-y-[34%] scale-95 opacity-0');});
   const heading=panel.querySelector('h3'),description=panel.querySelector('p'),link=panel.querySelector('a'),badge=panel.querySelector('span');if(heading)heading.textContent=copy.title;if(description)description.textContent=copy.description;
   panel.querySelectorAll('li').forEach((li,i)=>{const leaf=li.lastChild;if(leaf)leaf.textContent=copy.bullets[i]??'';});
   if(badge?.lastChild)badge.lastChild.textContent=`${index+1} / ${tools.length}`;
   if(link){const leaf=[...link.childNodes].find(n=>n.nodeType===Node.TEXT_NODE);if(leaf)leaf.textContent=copy.cta;link.href=t.publicHref;}
   const animation=panel.className;panel.className='';void panel.offsetWidth;panel.className=animation;
  }
  // The pin state and scroll-index formula are copied from source module 372283.
  const update=()=>{frame=0;if(!section||!stage)return;const r=section.getBoundingClientRect(),span=Math.max(1,r.height-window.innerHeight),progress=Math.min(1,Math.max(0,-r.top/span)),index=Math.min(tools.length-1,Math.floor(progress*tools.length)),state=r.top>0?'before':r.bottom<=window.innerHeight?'after':'active';
   const placement=state==='active'?'fixed left-1/2 top-0 z-20 w-full max-w-7xl -translate-x-1/2':state==='after'?'absolute bottom-0 left-1/2 w-full max-w-7xl -translate-x-1/2':'absolute left-1/2 top-0 w-full max-w-7xl -translate-x-1/2';
   stage.className=stage.className.replace(/(?:fixed|absolute).*?(?=grid h-screen)/,placement+' ');select(index);
  };
  const schedule=()=>{if(!frame)frame=requestAnimationFrame(update);};on(window,'scroll',schedule);on(window,'resize',schedule);dots.forEach((dot,i)=>on(dot,'click',()=>select(i)));update();cleanups.push(()=>cancelAnimationFrame(frame));
 }
 // Keep the source navbar desktop links and source mobile menu geometry.
 const toggle=host.querySelector<HTMLButtonElement>('header button[aria-expanded]');let menu:HTMLElement|null=null;
 if(toggle){on(toggle,'click',()=>{const open=toggle.getAttribute('aria-expanded')!=='true';toggle.setAttribute('aria-expanded',String(open));if(menu){menu.remove();menu=null;}if(!open)return;menu=document.createElement('nav');menu.setAttribute('aria-label',english?'Mobile navigation':'التنقل على الهاتف');menu.className='border-t border-slate-200 bg-white px-4 py-3 shadow-[0_18px_36px_rgba(15,23,42,0.08)] xl:hidden';const grid=document.createElement('div');grid.className='mx-auto grid max-w-7xl gap-2';host.querySelectorAll<HTMLAnchorElement>('header nav > a,header nav > div > a').forEach(link=>{const a=link.cloneNode(true) as HTMLAnchorElement;a.className='flex items-center justify-between rounded-lg px-3 py-3 text-sm font-bold text-slate-800 hover:bg-slate-50 hover:text-blue-600';grid.append(a);});menu.append(grid);toggle.closest('header')!.append(menu);});on(host,'keydown',event=>{if((event as KeyboardEvent).key==='Escape'){menu?.remove();menu=null;toggle.setAttribute('aria-expanded','false');toggle.focus();}});}
 if(page==='pricing'&&!english){const buttons=[...host.querySelectorAll<HTMLButtonElement>('button[aria-pressed]')];buttons.forEach((button,i)=>{button.setAttribute('aria-pressed',String(i===0));if(i){button.disabled=true;button.dataset.unavailableReason='ANNUAL_PLAN_NOT_IMPLEMENTED';}});}
 // Unsupported public generators remain informational; their CTA goes to the explicit app preview.
 const unsupported:Record<string,string>={'presentation-generator':'presentation','notes-generator':'notes','classroom-activity-generator':'activity'};
 if(!english){host.querySelectorAll<HTMLAnchorElement>('a[href="/login"]').forEach(a=>{if(a.closest('header,footer'))return;if(unsupported[page]){a.href='/app/create/'+unsupported[page];a.setAttribute('data-capability','PREVIEW_ONLY');}else if(page==='pricing')a.href='/app?view=billing';});}
 return()=>{cleanups.forEach(fn=>fn());menu?.remove();motionCleanup();};
}
