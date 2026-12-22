import {createElement,useEffect,useState} from "react";
import {Source,type SourceNode} from "./Source";
import {sections,type Node} from "./Sections";
import {soundsEnabled,setSoundsEnabled,noteGesture,playCue} from "./original-sound";
import type {Theme} from "../../types";
export const sidebarEvent="musanid:sidebar-style";
export function SourceAppearance({theme,change,back}:{theme:Theme;change:(t:Theme)=>void;back:()=>void}){
 const [sound,setSound]=useState(soundsEnabled),[pinned,setPinned]=useState(()=>localStorage.getItem('musanid-sidebar-style')==='expanded');
 useEffect(()=>{const sync=()=>setSound(soundsEnabled());window.addEventListener('teachpad:sounds',sync);return()=>window.removeEventListener('teachpad:sounds',sync);},[]);
 const radios:Node[]=[],buttons:Node[]=[],labels:Node[]=[];
 function collect(n:SourceNode){if(typeof n==='string')return;if(n.tag==='input'&&n.props.type==='radio')radios.push(n);if(n.tag==='label'&&n.props.class==='theme-option')labels.push(n);if(n.tag==='button')buttons.push(n);n.children.forEach(collect);}
 collect(sections.appearancePanel);
 return <><Source node={sections.appearanceBack} render={(n,child,p)=>{if(n.tag==='button')p.onClick=back;return createElement(n.tag,p,...child());}}/>
 <Source node={sections.appearancePanel} render={(n,child,p)=>{
  const radio=radios.indexOf(n),button=buttons.indexOf(n);
  if(labels.includes(n))p['data-selected']=String(theme===(['light','dark','system'] as Theme[])[labels.indexOf(n)]);
  if(radio>=0){const value=(['light','dark','system'] as Theme[])[radio];p.checked=theme===value;p.value=value;p.onChange=()=>change(value);}
  if(button===0||button===1){const active=button===1?pinned:!pinned;p['aria-pressed']=active;p.className=String(p.className).replace(/border-brand bg-brand\/5 shadow-sm|border-slate-200 bg-white hover:border-slate-300/g,active?'border-brand bg-brand/5 shadow-sm':'border-slate-200 bg-white hover:border-slate-300');p.onClick=()=>{const next=button===1;setPinned(next);localStorage.setItem('musanid-sidebar-style',next?'expanded':'floating');window.dispatchEvent(new Event(sidebarEvent));};}
  if(n.props.role==='switch'){p['aria-checked']=sound;p.onClick=()=>{const next=!sound;setSound(next);setSoundsEnabled(next);};return createElement(n.tag,p,...child().filter(c=>typeof c!=='string'),sound?'مفعّلة':'متوقفة');}
  if(button===3){p.disabled=!sound;p.onClick=()=>{noteGesture();playCue('complete');};}
  return createElement(n.tag,p,...child());
 }}/></>;
}
