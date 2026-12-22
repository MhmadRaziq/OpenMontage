import { createContext, forwardRef, useContext, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode, type Ref, type RefObject } from "react";
import { createPortal } from "react-dom";
import * as jsxRuntime from "react/jsx-runtime";
import { originalAnimationComponents, originalModule } from "./animation-runtime.js";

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
const presets = originalModule(573945);
function Bind({ target, kind, children, ...props }: { target: Element | null; kind: string; children?: ReactNode; [key: string]: unknown }) {
  if (!target) return null;
  const Component = original[kind] ?? attachedMotion[kind];
  return <Target.Provider value={target}><Component {...props}>{children}</Component></Target.Provider>;
}

// Use the original Framer Motion interpolation for the original wait/exit/enter
// transition. React does not own the captured image host, so this replaces only
// AnimatePresence's host-mount coordination, not its animation algorithm.
function OutputImage({ image, selected }: { image: HTMLImageElement; selected: number }) {
  const first = useRef(true);
  useLayoutEffect(() => {
    const names = ["output-quality-presentation.webp", "beautiful-content-lesson-plan.webp", "worksheet-3d-v2.webp"];
    const { motionValue } = originalModule(486427);
    const { animateMotionValue } = originalModule(939011);
    const target = image.parentElement!;
    const value = motionValue(Number(target.style.opacity || 1));
    const unsubscribe = value.on("change", (opacity: number) => { target.style.opacity = String(opacity); });
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let active = true;
    const initial = first.current; first.current = false;
    const transition = {duration:.25,ease:presets.EASE_PREMIUM};
    void (async () => {
      if (!initial) await value.start(animateMotionValue("opacity",value,0,transition));
      if (!active) return;
      image.src = `/teachpad-original/${names[selected]}`;
      image.srcset = `${image.src} 1x, ${image.src} 2x`;
      image.alt = document.documentElement.lang === "en" ? ["Presentation output preview", "Lesson plan output preview", "Worksheet output preview"][selected] : ["عرض تعليمي", "تحضير درس", "ورقة عمل"][selected];
      value.set(reduced ? 1 : 0);
      await value.start(animateMotionValue("opacity",value,1,transition));
    })();
    return () => { active = false; value.stop(); unsubscribe(); };
  }, [image, selected]);
  return null;
}
export function OriginalAnimations({ main, selectedOutput }: { main: HTMLElement; selectedOutput: number }) {
  const content = main.querySelector("#main-content")!;
  const hero = content.querySelector("section")!;
  const heading = hero.querySelector("h1")!;
  const headingGroup = heading.parentElement!;
  const featureGrid = main.querySelector("#features > div:nth-child(2)");
  const process = [...main.querySelectorAll("#how-it-works article")];
  const outputImage = content.children[4].querySelector<HTMLImageElement>("img")!;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  useLayoutEffect(() => {
    const { originalGsap: gsap, originalScrollTrigger: ScrollTrigger } = originalModule(718426);
    // Original homepage scroll setup, copied without changes to values/selectors.
    const context = gsap.context(() => {
      if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      gsap.fromTo("[data-grounding-word]", { opacity: .28 }, { opacity: 1, stagger: .025, ease: "none", scrollTrigger: { trigger: "[data-grounding-copy]", start: "top 82%", end: "bottom 58%", scrub: .7 } });
      gsap.fromTo("[data-process-card]", { y: 28, opacity: .72, scale: .975 }, { y: 0, opacity: 1, scale: 1, stagger: .08, ease: "none", scrollTrigger: { trigger: "#how-it-works", start: "top 78%", end: "center 56%", scrub: .65 } });
    }, content);
    void document.fonts.ready.then(() => ScrollTrigger.refresh());
    return () => context.revert();
  }, [content]);
  return <>
    <OutputImage image={outputImage} selected={selectedOutput} />
    <Bind target={headingGroup} kind="div" initial={reduced ? "visible" : "hidden"} animate="visible" variants={presets.staggerContainer}>
      {[heading, hero.querySelector("h1 + p"), hero.querySelector("h1 + p + div")].map((target, index) =>
        <Bind key={index} target={target} kind={index === 0 ? "h1" : index === 1 ? "p" : "div"} variants={presets.staggerItem} />)}
    </Bind>
    <Bind target={hero.querySelector('[style*="perspective(1000px)"]')} kind="ParallaxTilt" maxDeg={3.5}>
      <Bind target={hero.querySelector(".hero-float")?.parentElement ?? null} kind="div" initial={reduced ? { opacity: 1, y: 0 } : { opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .8, ease: presets.EASE_PREMIUM, delay: .4 }} />
    </Bind>
    <Bind target={main.querySelector('#how-it-works svg[viewBox="0 0 1200 8"]')} kind="StrokeLine" />
    <Bind target={featureGrid} kind="StaggerGroup">
      {[...(featureGrid?.children ?? [])].map((target, index) => <Bind target={target} key={index} kind="StaggerScaleItem">
        <Bind target={target.firstElementChild} kind="Card3DTilt" showShadow={false} />
      </Bind>)}
    </Bind>
    {[...content.querySelectorAll('div[style*="width: 100%"]')].map((target, index) =>
      <Bind key={index} target={target} kind="RevealOnScroll" delay={target.querySelector('img[src*="textbook-grounded"]') ? .15 : target.parentElement?.id === "features" && index > 0 ? .3 : 0} />)}
    {process.map((target, index) => <Bind key={index} target={target} kind="article" initial={reduced ? "visible" : "hidden"} whileInView="visible" viewport={{ once: true, margin: "-60px" }} variants={index === 1 ? presets.slideFromRight : presets.slideFromLeft}>
      <Bind target={target.querySelector("[data-process-card] > div")} kind="div" initial={reduced ? { opacity: 1, scale: 1 } : { opacity: 0, scale: index === 2 ? .9 : .95 }} whileInView={{ opacity: 1, scale: 1 }} viewport={{ once: true }} transition={{ duration: presets.DURATION_REVEAL, ease: presets.EASE_PREMIUM, delay: .15 }} />
    </Bind>)}
    <Bind target={main.querySelector("#textbook-grounded ul")} kind="ul" initial={reduced ? "visible" : "hidden"} whileInView="visible" viewport={{ once: true, margin: "-40px" }} variants={presets.checklistContainer}>
      {[...main.querySelectorAll("#textbook-grounded li")].map((target, index) => <Bind key={index} target={target} kind="li" variants={presets.checklistItem} />)}
    </Bind>
    {[...main.querySelectorAll('svg[style="overflow: visible;"], svg[style="overflow:visible"]')].map((target, index) => <Bind key={index} target={target} kind="AnimatedCheckmark" />)}
  </>;
}

// The original conditional mobile-navigation template (271700), mechanically
// adapted to the captured navbar links; no new layout or CSS rules.
function MobileNavigation({ header, close }: { header: HTMLElement; close: () => void }) {
  const links = [...header.querySelectorAll<HTMLAnchorElement>('nav > a, nav > div > a')];
  const tools = [...header.querySelectorAll<HTMLAnchorElement>('nav [class~="group/item"]')];
  return <nav aria-label="التنقل على الهاتف" className="border-t border-slate-200 bg-white px-4 py-3 shadow-[0_18px_36px_rgba(15,23,42,0.08)] xl:hidden">
    <div className="mx-auto grid max-w-7xl gap-2">
      <div className="flex items-center justify-between px-3 py-2 sm:hidden"><span className="text-sm font-semibold">المظهر</span><div className="flex gap-2" onClick={event => {
        const button = (event.target as Element).closest("button");
        if (!button) return;
        const selector = button.hasAttribute("data-theme-toggle") ? "[data-theme-toggle]" : "[data-ui-sound]";
        const source = header.querySelector<HTMLButtonElement>(selector)!;
        source.click();
        for (const name of ["aria-checked", "data-dark", "data-ui-sound", "title"]) {
          if (source.hasAttribute(name)) button.setAttribute(name, source.getAttribute(name)!);
        }
      }} dangerouslySetInnerHTML={{ __html: [header.querySelector('[data-ui-sound]'), header.querySelector('[data-theme-toggle]')].map(button => button!.outerHTML.replace(" hidden sm:grid", "")).join("") }} /></div>
      <a href="/" aria-label="مساند الرئيسية" onClick={close} className="mb-2 inline-flex w-fit"><img className="landing-wordmark landing-mobile-wordmark h-auto w-44" src="/brand/musanid-logo.png" alt="مساند" /></a>
      {links.map((link, index) => <div key={index}>
        <a href={link.getAttribute("href")!} aria-current={index === 0 ? "page" : undefined} onClick={close} className={`flex items-center justify-between rounded-lg px-3 py-3 text-sm font-bold transition ${index === 0 ? "bg-blue-50 text-blue-600" : "text-slate-800 hover:bg-slate-50 hover:text-blue-600"}`}>{link.textContent}{index === 1 ? <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4"><path d="m6 9 6 6 6-6" /></svg> : null}</a>
        {index === 1 ? <div className="mt-1 grid gap-1 pl-3">{tools.map((tool, i) => <a key={i} href={tool.getAttribute("href")!} onClick={close} className="grid grid-cols-[34px_1fr] items-center gap-3 rounded-lg px-3 py-2 text-sm font-semibold text-slate-600 transition hover:bg-slate-50 hover:text-blue-600"><span className={`grid h-8 w-8 place-items-center rounded-lg ${tool.firstElementChild!.className.replace(/grid h-11 w-11 place-items-center rounded-xl transition /, "")}`} dangerouslySetInnerHTML={{__html: tool.firstElementChild!.innerHTML.replace("h-5 w-5", "h-4 w-4")}} /><span>{tool.querySelector('span.min-w-0 > span')?.textContent}</span></a>)}</div> : null}
      </div>)}
      <div className="mt-1 grid gap-2 border-t border-slate-200 pt-3"><a href="/login" onClick={close} className="flex items-center justify-between rounded-lg bg-blue-600 px-3 py-3 text-sm font-black text-white transition hover:bg-blue-700"><span>ابدأ مجانًا</span><svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-arrow-right h-4 w-4"><path d="M5 12h14"/><path d="m12 5 7 7-7 7"/></svg></a></div>
    </div>
  </nav>;
}
export function OriginalLandingBehavior({ mainRef }: { mainRef: RefObject<HTMLElement | null> }) {
  const [main, setMain] = useState<HTMLElement | null>(null);
  const [open, setOpen] = useState(false);
  const [selectedOutput, setSelectedOutput] = useState(0);
  useLayoutEffect(() => { setMain(mainRef.current); }, [mainRef]);
  useLayoutEffect(() => {
    if (!main) return;
    const toggle = main.querySelector<HTMLButtonElement>('header button[aria-expanded]')!;
    const click = () => setOpen(value => !value);
    const escape = (event: KeyboardEvent) => { if (event.key === "Escape") { setOpen(false); toggle.focus(); } };
    toggle.addEventListener("click", click);
    main.addEventListener("keydown", escape);
    const theme = main.querySelector<HTMLButtonElement>('[data-theme-toggle]')!;
    const applyTheme = () => {
      const root = document.documentElement;
      const dark = root.dataset.theme === "dark";
      root.classList.toggle("dark", dark);
      root.style.colorScheme = dark ? "dark" : "light";
      theme.dataset.dark = String(dark); theme.setAttribute("aria-checked", String(dark));
      theme.setAttribute("aria-label", "الوضع الداكن"); theme.title = dark ? "المظهر الفاتح" : "المظهر الداكن";
    };
    const changeTheme = () => {
      const root = document.documentElement;
      root.dataset.theme = root.dataset.theme === "dark" ? "light" : "dark";
      applyTheme();
      try { localStorage.setItem("musanid-landing-theme", root.dataset.theme!); }
      catch { /* The toggle still works when storage is unavailable. */ }
    };
    theme.addEventListener("click", changeTheme); applyTheme();
    const sound = main.querySelector<HTMLButtonElement>('[data-ui-sound]')!;
    sound.setAttribute("aria-label", "أصوات الواجهة");
    const changeSound = () => { const enabled = sound.getAttribute("aria-checked") !== "true"; sound.setAttribute("aria-checked", String(enabled)); sound.dataset.uiSound = enabled ? "on" : "off"; };
    sound.addEventListener("click", changeSound);
    const buttons = [...main.querySelectorAll<HTMLButtonElement>('#main-content section button')];
    const active = buttons[0].className, inactive = buttons[1].className;
    const select = (event: Event) => {
      const index = buttons.indexOf(event.currentTarget as HTMLButtonElement);
      buttons.forEach((button, i) => { button.className = i === index ? active : inactive; button.setAttribute("aria-pressed", String(i === index)); });
      setSelectedOutput(index);
    };
    buttons.forEach((button, i) => { button.setAttribute("aria-pressed", String(i === 0)); button.addEventListener("click", select); });
    return () => { toggle.removeEventListener("click", click); main.removeEventListener("keydown", escape); theme.removeEventListener("click", changeTheme); sound.removeEventListener("click", changeSound); buttons.forEach(button => button.removeEventListener("click", select)); };
  }, [main]);
  useLayoutEffect(() => {
    const toggle = main?.querySelector('header button[aria-expanded]');
    toggle?.setAttribute("aria-expanded", String(open)); toggle?.setAttribute("aria-label", open ? "إغلاق القائمة" : "فتح القائمة");
    const icon = toggle?.querySelector("svg");
    if (icon) {
      icon.setAttribute("class", `lucide lucide-${open ? "x" : "menu"} h-5 w-5`);
      icon.innerHTML = open ? '<path d="M18 6 6 18"></path><path d="m6 6 12 12"></path>' : '<line x1="4" x2="20" y1="12" y2="12"></line><line x1="4" x2="20" y1="6" y2="6"></line><line x1="4" x2="20" y1="18" y2="18"></line>';
    }
  }, [main, open]);
  return main ? <><OriginalAnimations main={main} selectedOutput={selectedOutput} />{open ? createPortal(<MobileNavigation header={main.querySelector("header")!} close={() => setOpen(false)} />, main.querySelector("header")!) : null}</> : null;
}
