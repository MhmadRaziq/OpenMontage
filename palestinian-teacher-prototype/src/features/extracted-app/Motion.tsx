import { useEffect } from "react";
import dashboard from "./dashboard-motion";
import tools from "./ai-tools-motion";
// Captured keyframes, durations and easing are used directly, including the 44s aura cycle.
export function CapturedMotion({surface}:{surface:"dashboard"|"tools"}) {
 useEffect(()=>{
  if(matchMedia("(prefers-reduced-motion: reduce)").matches)return;
  const source=surface==="dashboard"?dashboard:tools;
  const animations:Animation[]=[];
  for(const record of source){
   let elements:NodeListOf<HTMLElement>;
   try{elements=document.querySelectorAll<HTMLElement>(`[data-extracted-app] ${record.target}`);}catch{continue;}
   for(const element of elements){
    element.getAnimations().forEach(animation=>animation.cancel());
    const frames=record.keyframes.map(({computedOffset,...frame})=>({...frame,offset:computedOffset})) as Keyframe[];
    animations.push(element.animate(frames,{...record.timing,iterations:record.timing.iterations??Infinity} as KeyframeAnimationOptions));
   }
  }
  return()=>animations.forEach(animation=>animation.cancel());
 },[surface]);
 return null;
}
