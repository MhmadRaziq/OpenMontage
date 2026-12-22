import { useEffect, useRef, useState } from "react";
import {
  ArrowDown, ArrowLeft, BookOpen, Check, ChevronDown, Menu, Play, Printer, X,
} from "lucide-react";
import selectorCapture from "../assets/landing/selector.webp";
import worksheetCapture from "../assets/landing/worksheet.webp";
import examCapture from "../assets/landing/exam.webp";
import planCapture from "../assets/landing/lesson_plan.webp";
import toolsCapture from "../assets/landing/tools.webp";
import booksCapture from "../assets/landing/books.webp";
import { iconGlyphs } from "../icons";
import {
  FloatingToolIcon, ProductMockupFrame, ProductShowcase, SoftBackgroundBlob,
} from "./ProductShowcase";
import { BookCover } from "./BookCover";
import { cards } from "./tool-identities";
import type { Shortcut, Tool } from "./tool-identities";
import type { Task } from "../types";
import "./landing.css";

/* Only tools actually supported by the product. */
const catalog: Tool[] = ["worksheet", "exam", "lesson_plan"];
const core = ["worksheet", "exam", "lesson_plan"] as const;

const navigation = [
  ["#top", "الرئيسية"], ["#tools", "أدوات المعلم"], ["#workflow", "كيف تعمل؟"], ["#schools", "للمدارس"], ["/app?view=billing", "الأسعار"],
] as const;
const workspace = (tool?: Shortcut) => tool ? `/app?tool=${tool}` : "/login";

const toolCopy: Record<Tool, string> = {
  worksheet: "أنشئ تدريبات وأسئلة مرتبطة مباشرة بالدرس، مع إجابات ونموذج التصحيح.",
  exam: "جهز اختباراً بعلامات وتوزيع تحدده أنت.",
  lesson_plan: "أنشئ خطة منظمة للحصة قابلة للتعديل والطباعة.",
  presentation: "قريباً: رتب أفكار الدرس في شرائح.",
  notes: "قريباً: لخص الدرس في نقاط للمراجعة.",
  activity: "قريباً: خطط لنشاط فردي أو جماعي.",
  writing: "قريباً: جهز رسائل وملاحظات مدرسية.",
};

const previews = {
  worksheet: { image: worksheetCapture, summary: "ورقة عمل مرتبطة بالدرس، مع نسخة الطالب ونموذج الإجابة." },
  exam: { image: examCapture, summary: "اختبار مع توزيع علامات مراجعة قبل الطباعة." },
  lesson_plan: { image: planCapture, summary: "خطة درس مع أهداف وأنشطة ووقت مقترح لكل مرحلة." },
} as const;

const steps = [
  { title: "اختر الدرس", detail: "حدد الصف والمادة والفصل، ثم اختر الوحدة والدرس من المنهاج.", image: selectorCapture },
  { title: "اختر ما تريد إنشاؤه", detail: "ابدأ بورقة عمل أو اختبار أو تحضير درس حسب حاجتك.", image: toolsCapture },
  { title: "راجع، عدل، واستخدم", detail: "عدل المسودة واحفظها، أو اطبع النسخة التي تحتاجها.", image: worksheetCapture },
];

const footerLinks = [
  ["المنصة", [["#tools", "أدوات المعلم"], ["#curriculum", "الكتب والمناهج"], ["/app?view=billing", "الأسعار"]]],
  ["الدعم", [["/contact", "تواصل معنا"], ["/faq", "الأسئلة الشائعة"]]],
  ["قانوني", [["/privacy", "الخصوصية"], ["/terms", "الشروط"]]],
] as const;

const schoolPoints = ["وقت أقل في التحضير", "موارد أكثر اتساقاً", "التزام بالمنهاج الفلسطيني", "إعادة استخدام الموارد"];

function Brand() {
  return (
    <a className="lp-brand" href="#top" aria-label="منصة المعلم، أعلى الصفحة">
      <span><BookOpen size={20} /></span>منصة المعلم
    </a>
  );
}

function SectionTitle({ label, title, children }: { label: string; title: React.ReactNode; children?: React.ReactNode }) {
  return (
    <div className="lp-section-title">
      <p className="lp-section-label">{label}</p>
      <h2>{title}</h2>
      {children && <p className="lp-copy">{children}</p>}
    </div>
  );
}

function WebCTA({ href, secondary = false, children }: { href: string; secondary?: boolean; children: React.ReactNode }) {
  return (
    <a className={`lp-cta ${secondary ? "lp-secondary" : "lp-primary"}`} href={href}>
      {children}
    </a>
  );
}

function Header() {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  return (
    <header className="lp-header" data-section="navbar" onKeyDown={(event) => {
      if (event.key === "Escape" && open) {
        setOpen(false);
        trigger.current?.focus();
      }
    }}>
      <div className="lp-container lp-header-inner">
        <Brand />
        <nav id="landing-nav" className={open ? "lp-nav lp-nav-open" : "lp-nav"} aria-label="التنقل الرئيسي">
          {navigation.map(([href, label], index) => href === "#tools" ? (
            <div className="lp-nav-tools" key={href}>
              <a className="lp-nav-link" href={href} onClick={() => setOpen(false)}>
                {label}
                <ChevronDown className="lp-nav-chevron" size={14} aria-hidden="true" />
              </a>
              <div className="lp-tool-menu">
                <div className="lp-tool-menu-card">
                  <a className="lp-tool-menu-all" href={href} onClick={() => setOpen(false)}>
                    <span>
                      <span className="lp-tool-menu-all-title">كل الأدوات</span>
                      <span className="lp-tool-menu-all-sub">درس واحد. كل موارد الحصة.</span>
                    </span>
                    <span className="lp-tool-menu-all-icon"><ArrowLeft size={16} aria-hidden="true" /></span>
                  </a>
                  <div className="lp-tool-menu-list">
                    {core.map((task) => {
                      const Glyph = iconGlyphs[cards[task].icon];
                      return (
                        <a className="lp-tool-menu-item" key={task} href={workspace(task)} onClick={() => setOpen(false)}>
                          <span className="lp-tool-menu-icon"><Glyph size={20} aria-hidden="true" /></span>
                          <span className="lp-tool-menu-copy">
                            <span className="lp-tool-menu-title">{cards[task].title}</span>
                            <span className="lp-tool-menu-desc">{cards[task].desc}</span>
                          </span>
                          <ArrowLeft className="lp-tool-menu-arrow" size={16} aria-hidden="true" />
                        </a>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <a key={href} href={href} onClick={() => setOpen(false)} aria-current={index === 0 ? "page" : undefined}>{label}</a>
          ))}
          <div className="lp-nav-mobile-actions">
            <a href="/login" onClick={() => setOpen(false)}>تسجيل الدخول</a>
          </div>
        </nav>
        <div className="lp-header-actions">
          <a className="lp-login" href="/login">تسجيل الدخول</a>
          <a className="lp-header-cta" href={workspace()}>
            ابدأ مجاناً
            <ArrowLeft size={16} aria-hidden="true" />
          </a>
          <button
            ref={trigger}
            type="button"
            className="lp-menu-button"
            aria-label={open ? "إغلاق القائمة" : "فتح القائمة"}
            aria-expanded={open}
            aria-controls="landing-nav"
            onClick={() => setOpen(!open)}
          >
            {open ? <X size={20} aria-hidden="true" /> : <Menu size={20} aria-hidden="true" />}
          </button>
        </div>
      </div>
    </header>
  );
}

/*
 * Hero artwork — one real product capture, TeachPad's hero treatment:
 * centred blob glow + pointer parallax (max 3.5deg, perspective 1000px,
 * lerped) + 4s ambient float + delayed 800ms rise. All rAF/CSS, no
 * animation library, and fully inert under prefers-reduced-motion.
 */
function HeroArtwork() {
  const stage = useRef<HTMLDivElement>(null);
  const tilt = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const surface = stage.current;
    const target = tilt.current;
    if (!surface || !target) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const MAX_DEG = 3.5;
    let frame = 0;
    let targetX = 0;
    let targetY = 0;
    let currentX = 0;
    let currentY = 0;

    const settle = () => {
      currentX += (targetX - currentX) * 0.08;
      currentY += (targetY - currentY) * 0.08;
      target.style.transform = `perspective(1000px) rotateX(${currentY.toFixed(2)}deg) rotateY(${currentX.toFixed(2)}deg)`;
      if (Math.abs(targetX - currentX) > 0.01 || Math.abs(targetY - currentY) > 0.01) {
        frame = requestAnimationFrame(settle);
      } else {
        frame = 0;
      }
    };
    const kick = () => { if (!frame) frame = requestAnimationFrame(settle); };
    const onMove = (event: PointerEvent) => {
      const rect = surface.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      targetX = ((event.clientX - rect.left) / rect.width - 0.5) * MAX_DEG * 2;
      targetY = (0.5 - (event.clientY - rect.top) / rect.height) * MAX_DEG * 2;
      kick();
    };
    const onLeave = () => {
      targetX = 0;
      targetY = 0;
      kick();
    };

    surface.addEventListener("pointermove", onMove);
    surface.addEventListener("pointerleave", onLeave);
    return () => {
      surface.removeEventListener("pointermove", onMove);
      surface.removeEventListener("pointerleave", onLeave);
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);

  return (
    <div className="lp-hero-stage" ref={stage}>
      <div className="lp-hero-blob" aria-hidden="true" />
      <div className="lp-hero-tilt" ref={tilt}>
        <div className="lp-hero-rise">
          <div className="lp-hero-float">
            <div className="lp-hero-frame">
              <img
                className="lp-hero-shot"
                src={worksheetCapture}
                width={800}
                height={465}
                fetchPriority="high"
                alt="ورقة عمل عربية من منصة المعلم، مرتبطة بدرس من المنهاج الفلسطيني ومعها نموذج الإجابة"
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function ToolCard({ tool }: { tool: Tool }) {
  const item = cards[tool];
  const active = tool === "worksheet" || tool === "exam" || tool === "lesson_plan";
  return (
    <a className={`lp-tool-card accent-${item.accent}`} href={workspace(tool)}>
      <div className="lp-tool-art" aria-hidden="true">
        {active ? <ProductShowcase task={tool} format="feature" /> : <>
          <SoftBackgroundBlob accent={item.accent} className="lp-tool-glow" />
          <span className="lp-preview-sheet lp-sheet-back" />
          <span className="lp-preview-sheet"><i /><i /><i /></span>
          <FloatingToolIcon icon={iconGlyphs[item.icon]} accent={item.accent} size="lg" rotation={-9} />
        </>}
      </div>
      <div className="lp-tool-details">
        <h3>{item.title}</h3>
        <p>{toolCopy[tool]}</p>
        <ArrowLeft className="lp-tool-arrow" size={19} aria-hidden="true" />
      </div>
    </a>
  );
}

function BookArtwork() {
  return (
    <div className="lp-book-art" aria-hidden="true">
      <SoftBackgroundBlob accent="blue" className="lp-book-glow" />
      <div className="lp-book-spine lp-spine-second"><BookCover subject="science" label="العلوم" grade={8} /></div>
      <div className="lp-book-spine"><BookCover subject="math" label="الرياضيات" grade={7} /></div>
      <div className="lp-lesson-slip">
        <span><BookOpen size={18} /> الرياضيات · الصف السابع</span>
        <img src={booksCapture} alt="" width={950} height={161} loading="lazy" />
      </div>
    </div>
  );
}

function Checklist({ items }: { items: string[] }) {
  return (
    <ul className="lp-checks">{items.map(item => <li key={item}><Check size={17} aria-hidden="true" />{item}</li>)}</ul>
  );
}

function OutputSection() {
  const [selected, setSelected] = useState<Task>("worksheet");
  return (
    <section id="output" data-section="output-quality" className="lp-section lp-section-centered">
      <div className="lp-container lp-panel lp-output-layout">
        <div id="landing-output-preview" role="tabpanel" aria-labelledby={`output-tab-${selected}`} tabIndex={0} className="lp-output-preview">
          <ProductShowcase key={selected} task={selected} format="feature" />
          <span className="lp-screen-reader">معاينة {cards[selected].title} في محرر منصة المعلم</span>
        </div>
        <div className="lp-output-copy">
          <SectionTitle label="المخرجات" title="راجع الناتج وعدله قبل الحصة">
            افتح نسخة الطالب أو نموذج الإجابة أو سلم التصحيح. احفظ المورد للعودة إليه أو اطبعه من المحرر.
          </SectionTitle>
          <div className="lp-tabs" role="tablist" aria-label="أنواع المخرجات">
            {core.map((task, index) => (
              <button
                key={task}
                id={`output-tab-${task}`}
                role="tab"
                aria-selected={selected === task}
                aria-controls="landing-output-preview"
                tabIndex={selected === task ? 0 : -1}
                onClick={() => setSelected(task)}
                onKeyDown={(event) => {
                  const key = event.key;
                  if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(key)) return;
                  event.preventDefault();
                  const next = core[key === "Home" ? 0 : key === "End" ? core.length - 1 : (index + (key === "ArrowLeft" ? 1 : -1) + core.length) % core.length];
                  setSelected(next);
                  document.getElementById(`output-tab-${next}`)?.focus();
                }}
              >
                {cards[task].title}
              </button>
            ))}
          </div>
          <p className="lp-tab-description" aria-live="polite">{previews[selected].summary}</p>
          <Checklist items={["مستندات عربية قابلة للتعديل", "نماذج إجابة منفصلة للمعلم", "طباعة أو حفظ بصيغة PDF"]} />
        </div>
      </div>
    </section>
  );
}

export function Landing() {
  const landing = useRef<HTMLDivElement>(null);
  useEffect(() => {
    document.title = "منصة المعلم | حضر مواردك من الدرس";
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.animate([{ opacity: 0, translate: "0 24px" }, { opacity: 1, translate: "0 0" }],
          { duration: 650, easing: "cubic-bezier(.16, 1, .3, 1)", fill: "both" });
        observer.unobserve(entry.target);
      }
    }, { threshold: 0.1 });
    landing.current?.querySelectorAll(".lp-book-art, .lp-step, .lp-school-art, .lp-tool-card").forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={landing} className="landing-page" id="top" dir="rtl" lang="ar">
      <a className="lp-skip" href="#landing-content">انتقل إلى المحتوى</a>
      <Header />
      <main id="landing-content" tabIndex={-1}>
        {/* Hero — full width (1440px) */}
        <section className="lp-hero lp-full-width" data-section="hero">
          <div className="lp-hero-stage-container">
            <div className="lp-hero-inner">
              <div className="lp-hero-copy">
                <h1>
                  <span className="lp-h1-block">درّس من <span className="lp-accent">كتابك.</span></span>
                  <span className="lp-h1-block">ودع الذكاء الاصطناعي <span className="lp-accent">يحضّر لك.</span></span>
                </h1>
                <p className="lp-hero-lede">
                  اختر الصف والمادة والدرس من المنهاج الفلسطيني، وأنشئ أوراق عمل واختبارات
                  وخطط دروس تعتمد على صفحات كتابك.
                </p>
                <div className="lp-actions lp-hero-actions">
                  <WebCTA href={workspace()}>ابدأ مجاناً</WebCTA>
                  <a className="lp-cta lp-secondary" href="#workflow">
                    <span className="lp-play" aria-hidden="true"><Play size={14} /></span>
                    شاهد كيف تعمل
                  </a>
                </div>
              </div>
              <HeroArtwork />
            </div>
          </div>
        </section>

        {/* Tools — 1280px centered (x=80) */}
        <section id="tools" data-section="ai-tools" className="lp-section lp-section-centered">
          <div className="lp-container">
            <div className="lp-centered">
              <SectionTitle label="أدوات المعلم" title="ما تحتاجه لحصتك">
                ابدأ بورقة عمل أو اختبار أو تحضير درس، واستكشف معاينات الأدوات الأخرى.
              </SectionTitle>
            </div>
            <div className="lp-tools-grid">{catalog.map(tool => <ToolCard key={tool} tool={tool} />)}</div>
          </div>
        </section>

        {/* Textbook — full width (1440px), inner split 1280px centered */}
        <section id="curriculum" data-section="curriculum" className="lp-section lp-textbook lp-full-width">
          <div className="lp-container lp-split lp-section-centered">
            <div className="lp-textbook-copy">
              <SectionTitle label="الكتب والمناهج" title={<>الكتاب هو الأساس<br />والذكاء الاصطناعي يساعدك في التحضير</>}>
                اختر الصف والمادة والفصل والوحدة والدرس، وتعرف تلقائياً المصدر المرتبط بما تدرس.
              </SectionTitle>
              <Checklist items={["لا حاجة لرفع الكتاب في كل مرة", "المحتوى مرتبط بالدرس الذي اخترته", "إضافة مصادر أخرى · قريباً"]} />
              <a className="lp-inline-link" href={workspace("books")}>تصفح الكتب التجريبية <ArrowDown size={17} /></a>
            </div>
            <BookArtwork />
          </div>
        </section>

        {/* Workflow — full width (1440px), inner steps 1280px centered */}
        <section id="workflow" data-section="how-it-works" className="lp-section lp-full-width">
          <div className="lp-container">
            <div className="lp-centered">
              <SectionTitle label="طريقة العمل" title={<>من الدرس إلى مورد<br />يمكنك استخدامه فوراً</>} />
            </div>
          </div>
          <ol className="lp-steps lp-section-centered">
            {steps.map(({ title, detail, image }, index) => (
              <li key={title} className="lp-step">
                <div className="lp-step-number">{index + 1}</div>
                <div className="lp-step-illustration">
                  <ProductMockupFrame title={title} tilt>
                    <img src={image} alt="" loading="lazy" />
                  </ProductMockupFrame>
                </div>
                <h3>{title}</h3>
                <p>{detail}</p>
              </li>
            ))}
          </ol>
        </section>

        {/* Output — 1280px centered */}
        <OutputSection />

        {/* Schools — 1280px centered */}
        <section id="schools" data-section="schools" className="lp-section lp-section-centered">
          <div className="lp-container">
            <div className="lp-school-art" aria-hidden="true">
              <SoftBackgroundBlob accent="mint" className="lp-school-glow" />
              <span className="lp-school-orbit" />
              <div className="lp-campus">
                {[0, 1, 2].map(index => <span key={index}><i /><i /><i /></span>)}
              </div>
              <FloatingToolIcon icon={BookOpen} accent="mint" size="lg" rotation={-7} depth={7} />
              <span className="lp-school-team"><FloatingToolIcon icon={Check} accent="indigo" rotation={11} /></span>
            </div>
            <div>
              <SectionTitle label="للمدارس" title="تحضير أسرع وأكثر اتساقاً.">
                اجعل التحضير في مدرستك أسرع وأكثر اتساقاً، مع موارد مرتبطة مباشرة بالمنهاج الفلسطيني.
              </SectionTitle>
              <WebCTA href="/contact">اطلب تجربة للمدرسة</WebCTA>
            </div>
            <Checklist items={schoolPoints} />
          </div>
        </section>

        {/* Final CTA — 1280px centered */}
        <section data-section="final-cta" className="lp-section lp-section-centered">
          <div className="lp-container lp-panel lp-final">
            <div>
              <h2>ابدأ من كتابك.</h2>
              <p className="lp-copy">أنشئ أول مادة تعليمية من المنهاج الفلسطيني.</p>
              <div className="lp-actions">
                <WebCTA href={workspace()}>ابدأ مجاناً</WebCTA>
                <WebCTA href={workspace("books")} secondary>تصفح الكتب</WebCTA>
              </div>
            </div>
            <div className="lp-final-art" aria-hidden="true">
              <SoftBackgroundBlob accent="mint" className="lp-final-glow" />
              <div className="lp-final-cover"><BookCover subject="math" label="الرياضيات" grade={7} /></div>
              <div className="lp-final-paper">
                <strong>ورقة عمل</strong>
                <img src={worksheetCapture} alt="" width={800} height={465} loading="lazy" />
              </div>
              <div className="lp-final-tile"><FloatingToolIcon icon={Printer} accent="mint" size="lg" rotation={9} /></div>
            </div>
          </div>
        </section>
      </main>
      <footer className="lp-footer" data-section="footer">
        <div className="lp-footer-inner">
          <Brand />
          <div className="lp-footer-links">
            {footerLinks.map(([title, links]) => (
              <nav key={title} aria-label={title}>
                <strong>{title}</strong>
                {links.map(([href, label]) => <a key={href} href={href}>{label}</a>)}
              </nav>
            ))}
          </div>
          <p>منصة المعلم · نموذج تجريبي</p>
        </div>
      </footer>
    </div>
  );
}