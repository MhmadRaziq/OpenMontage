import { createContext, forwardRef, useContext, useLayoutEffect, type CSSProperties, type ReactNode, type Ref } from "react";
import {createRoot} from "react-dom/client";
import * as jsxRuntime from "react/jsx-runtime";
import { originalAnimationComponents, originalModule } from "../teachpad-original/animation-runtime.js";

/* React host bridge: original animation components target the downloaded DOM.
 * It renders no replacement elements, so wrappers and geometry stay untouched.
 */
const Target = createContext<Element | null>(null);
type HostProps = { children?: ReactNode; style?: CSSProperties; [key: string]: unknown };
function assignRef(ref: Ref<Element> | undefined, element: Element | null) {
  if (typeof ref === "function") ref(element);
  else if (ref) ref.current = element;
}
const hosts = new Map<string, ReturnType<typeof forwardRef<Element, HostProps>>>();
function host(tag: string) {
  let component = hosts.get(tag);
  if (!component) {
    component = forwardRef<Element, HostProps>(function OriginalDomHost(props, ref) {
      const context = useContext(Target);
      const target = context?.tagName.toLowerCase() === tag ? context : context?.querySelector(tag) ?? null;
      useLayoutEffect(() => {
        assignRef(ref, target);
        return () => assignRef(ref, null);
      }, [target, ref]);
      useLayoutEffect(() => {
        if (target instanceof HTMLElement && props.style) Object.assign(target.style, props.style);
      }, [target, props.style]);
      useLayoutEffect(() => {
        if (!target) return;
        const events = ["onMouseEnter", "onMouseMove", "onMouseLeave"] as const;
        const listeners = events.flatMap(name => typeof props[name] === "function"
          ? [[name.slice(2).toLowerCase(), props[name] as EventListener] as const] : []);
        for (const [name, callback] of listeners) target.addEventListener(name, callback);
        return () => { for (const [name, callback] of listeners) target.removeEventListener(name, callback); };
      }, [target, props.onMouseEnter, props.onMouseMove, props.onMouseLeave]);
      return <>{props.children}</>;
    });
    hosts.set(tag, component);
  }
  return component;
}
const motion = originalModule(846932).motion;
const motionHosts = new Map<string, any>();
const attachedMotion = new Proxy({} as Record<string, any>, {
  get(_target, tag: string) {
    if (!motionHosts.has(tag)) motionHosts.set(tag, motion.create(host(tag), {type: ["svg", "path", "line"].includes(tag) ? "svg" : "html"}));
    return motionHosts.get(tag);
  },
});
const original = originalAnimationComponents({
  ...jsxRuntime,
  jsx(type: any, props: any, key: any) { return jsxRuntime.jsx(typeof type === "string" ? host(type) : type, props, key); },
  jsxs(type: any, props: any, key: any) { return jsxRuntime.jsxs(typeof type === "string" ? host(type) : type, props, key); },
}, attachedMotion);
function Bind({ target, kind, children, ...props }: { target: Element | null; kind: string; children?: ReactNode; [key: string]: unknown }) {
  if (!target) return null;
  const Component = original[kind] ?? attachedMotion[kind];
  return <Target.Provider value={target}><Component {...props}>{children}</Component></Target.Provider>;
}


// Values below are copied from 0m8jtt4fcy9wd-1c632c20.js, not a new animation design.
const schoolEase=[.16,1,.3,1];
export function mountPublicMotion(main:HTMLElement,page:string){
 const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
 if(reduced){main.querySelectorAll<HTMLElement>('[style]').forEach(e=>{if(e.style.opacity==='0'&&!e.matches('.se3-journey-panel')){e.style.opacity='1';e.style.transform='none';}});return()=>{};}
 const root=createRoot(document.createDocumentFragment());
 const bindings:ReactNode[]=[];
 function bind(selector:string,initial:Record<string,number>,duration:number,margin?:string,delay=0,immediate=false){
  main.querySelectorAll(selector).forEach((target,index)=>bindings.push(<Bind key={selector+index} target={target} kind={target.tagName.toLowerCase()} initial={reduced?undefined:initial} {...(immediate?{animate:{opacity:1,y:0,x:0,scale:1,rotate:0,rotateY:0}}:{whileInView:{opacity:1,y:0,x:0,scale:1,rotate:0,rotateY:0},viewport:{once:true,...(margin?{margin}: {})}})} transition={{duration,ease:schoolEase,delay:selector==='.se3-challenge-card'?.07*index:selector==='.se3-shift-row'?.07*index:selector==='.se3-deliverables article'?(index%5)*.055:delay}}/>));
 }
 if(page==='school-excellence'){
  bind('.se3-section',{opacity:0,y:34},.75,'-80px');
  bind('.se3-hero-copy',{opacity:0,y:32},.85,undefined,0,true);
  bind('.se3-challenge-card',{opacity:0,y:26},.65,'-60px');
  bind('.se3-diagnostic-art',{opacity:0,y:32,scale:.975},.9,'-90px');
  bind('.se3-priorities-art',{opacity:0,y:34,scale:.96},.85,'-80px');
  bind('.se3-shift-row',{opacity:0,y:16},.55);
  bind('.se3-dashboard-main',{opacity:0,x:-35,rotateY:5},.85,'-100px');
  bind('.se3-dashboard-side',{opacity:0,x:28,y:30},.8,'-100px',.15);
  bind('.se3-deliverables article',{opacity:0,y:20},.55);
  bind('.se3-continuous-art',{opacity:0,y:30,scale:.96},.9,'-80px',.1);
  bind('.se3-final-inner > div:first-child',{opacity:0,y:24},.8,'-80px');
  bind('.se3-final-emblem',{opacity:0,scale:.82,rotate:7},.9,undefined,.12);
 }else{
  // The public tool/pricing pages use the original shared RevealOnScroll component.
  main.querySelectorAll<HTMLElement>('[style*="width:100%"],[style*="width: 100%"]')
   .forEach((target,index)=>{if(target.style.opacity==='0'||target.style.transform.includes('translate'))bindings.push(<Bind key={index} target={target} kind="RevealOnScroll"/>);});
 }
 root.render(<>{bindings}</>);return()=>root.unmount();
}
