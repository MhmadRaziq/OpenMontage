import {useLayoutEffect,type RefObject} from 'react';

/** Shared shell contract, not a route map. Preserve an outlet's intrinsic
 * gutter and supply only missing peek clearance. Expansion is handled in CSS.
 * Measure on route/viewport changes only, never in response to rail hover or
 * main resizing, so layout cannot feed back into pointer expansion. */
export function useRailSafeLayout(mainRef:RefObject<HTMLElement|null>,outlet:string){
 useLayoutEffect(()=>{
  const main=mainRef.current,rail=document.querySelector<HTMLElement>('.tp-rail');
  if(!main||!rail)return;
  let frame=0;
  const measure=()=>{
   main.style.setProperty('--shell-rail-base-inset','0px');
   if(!matchMedia('(min-width:1024px)').matches)return;
   const styles=getComputedStyle(rail);
   const peek=parseFloat(styles.getPropertyValue('--tp-rail-peek-w'));
   const gutter=parseFloat(styles.getPropertyValue('--tp-rail-gutter'));
   if(!Number.isFinite(peek)||!Number.isFinite(gutter))return;
   const rtl=getComputedStyle(main).direction==='rtl';
   const surfaces=[...main.children].filter(e=>!e.matches('header,dialog,.page-footnote,.toast-slot')&&getComputedStyle(e).display!=='none').map(e=>e.getBoundingClientRect()).filter(r=>r.width>0&&r.height>0);
   if(!surfaces.length)return;
   // Subtract the currently applied CSS hover inset to recover intrinsic
   // content clearance, even when navigation changed while the rail has focus.
   const currentInset=parseFloat(getComputedStyle(main).marginInlineStart)||0;
   const intrinsic=rtl?document.documentElement.clientWidth-Math.max(...surfaces.map(r=>r.right))-currentInset:Math.min(...surfaces.map(r=>r.left))-currentInset;
   const missing=Math.max(0,peek+2*gutter-intrinsic);
   main.style.setProperty('--shell-rail-base-inset',`${Math.round(missing*100)/100}px`);
  };
  const resize=()=>{cancelAnimationFrame(frame);frame=requestAnimationFrame(measure);};
  measure();window.addEventListener('resize',resize);
  return()=>{window.removeEventListener('resize',resize);cancelAnimationFrame(frame);};
 },[mainRef,outlet]);
}
