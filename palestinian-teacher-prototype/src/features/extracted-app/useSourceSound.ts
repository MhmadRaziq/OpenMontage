import { useEffect } from "react";
import { noteGesture, playCue } from "./original-sound";
export function useSourceSound(){
 useEffect(()=>{
  const gesture=()=>noteGesture();
  const click=(event:MouseEvent)=>{
   const control=(event.target as Element)?.closest('a[href],button,[role="button"]');
   if(!control||control.hasAttribute("disabled")||control.closest('[data-ui-sound="off"]'))return;
   noteGesture();playCue(control.closest("nav,aside")?"across":control.getAttribute("aria-haspopup")==="dialog"?"open":"section");
  };
  const change=(event:Event)=>{if(event.target instanceof HTMLSelectElement){noteGesture();playCue("section");}};
  window.addEventListener("pointerdown",gesture,{capture:true,passive:true});
  window.addEventListener("click",click,true);window.addEventListener("change",change,true);
  return()=>{window.removeEventListener("pointerdown",gesture,true);window.removeEventListener("click",click,true);window.removeEventListener("change",change,true);};
 },[]);
}
