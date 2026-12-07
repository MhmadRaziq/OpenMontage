import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import {
  ArrowDown, ArrowLeft, BookOpen, Check, ChevronDown, ClipboardCheck, FileText,
  GraduationCap, Menu, Printer, School, UsersRound, X,
} from "lucide-react";
import { iconGlyphs } from "../icons";
import type { Task } from "../types";
import selectorCapture from "../assets/landing/selector.webp";
import worksheetCapture from "../assets/landing/worksheet.webp";
import examCapture from "../assets/landing/exam.webp";
import planCapture from "../assets/landing/lesson_plan.webp";
import toolsCapture from "../assets/landing/tools.webp";
import booksCapture from "../assets/landing/books.webp";
import { BookCover } from "./BookCover";
import {
  FloatingBadge, FloatingToolIcon, ProductMockupFrame, ProductShowcase, SoftBackgroundBlob,
} from "./ProductShowcase";
import { cards } from "./tool-identities";
import type { Shortcut, Tool } from "./tool-identities";
import "./landing.css";

const catalog: Tool[] = ["worksheet", "exam", "lesson_plan", "presentation", "notes", "activity", "writing"];
const core: Task[] = ["exam", "lesson_plan", "worksheet"];
const navigation = [
  ["#top", "الرئيسية"], ["#tools", "أدوات المعلم"], ["#workflow", "كيف تعمل؟"], ["#schools", "للمدارس"], ["/app?view=billing", "الأسعار"],
] as const;
const workspace = (tool?: Shortcut) => tool ? `/app?tool=${tool}` : "/login";
const toolCopy: Record<Tool, string> = {
  worksheet: "أنشئ تدريبات وأسئلة مرتبطة مباشرة بالدرس.",
  exam: "جهز اختباراً بعلامات وتغطية تحددها أنت.",
  lesson_plan: "أنشئ خطة منظمة للحصة قابلة للتعديل.",
  presentation: "حول الدرس إلى عرض منظم وواضح.",
  notes: "أنشئ ملخصاً منظماً لأهم أفكار الدرس.",
  activity: "اقترح نشاطاً مناسباً للدرس والصف.",
  writing: "اكتب الرسائل والإعلانات والملاحظات بسرعة.",
};
const previews: Record<Task, { image: string; summary: string }> = {
  worksheet: { image: worksheetCapture, summary: "ورقة مرتبطة بالدرس، مع نسخة الطالب ونموذج الإجابة وسلم التصحيح." },
  exam: { image: examCapture, summary: "راجع توزيع العلامات وأعد صياغة الأسئلة قبل طباعة الاختبار." },
  lesson_plan: { image: planCapture, summary: "عدل الأهداف والأنشطة والوقت المقترح لكل مرحلة من الحصة." },
};
const steps = [
  { title: "اختر الدرس", detail: "حدد الصف والمادة والفصل، ثم اختر الوحدة والدرس.", image: selectorCapture },
  { title: "اختر ما تريد إنشاءه", detail: "ابدأ بورقة عمل أو اختبار أو تحضير درس حسب حاجتك.", image: toolsCapture },
  { title: "راجع، عدل، واستخدم", detail: "عدل المسودة واحفظها، أو اطبع النسخة التي تحتاجها.", image: worksheetCapture },
];
const footerLinks = [
  ["المنصة", [["#tools", "أدوات المعلم"], ["#curriculum", "الكتب والمناهج"], ["/app?view=billing", "الأسعار"]]],
  ["الدعم", [["/contact", "تواصل معنا"], ["/faq", "الأسئلة الشائعة"]]],
  ["قانوني", [["/privacy", "الخصوصية"], ["/terms", "الشروط"]]],
] as const;

function Brand() {
  return <a className="lp-brand" href="#top" aria-label="منصة المعلم، أعلى الصفحة"><span><GraduationCap size={23} /></span>منصة المعلم</a>;
}

function SectionTitle({ label, title, children }: { label: string; title: ReactNode; children?: ReactNode }) {
  return <div className="lp-section-title">
    <p className="lp-section-label">{label}</p>
    <h2>{title}</h2>
    {children && <p className="lp-copy">{children}</p>}
  </div>;
}

function WebCTA({ href, secondary = false, children }: { href: string; secondary?: boolean; children: ReactNode }) {
  return <a className={`lp-cta ${secondary ? "lp-secondary" : "lp-primary"}`} href={href}>
    {children}{secondary && href.startsWith("#") ? <ArrowDown size={17} /> : <ArrowLeft size={17} />}
  </a>;
}

function Header() {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  return <header className="lp-header" data-section="navbar" onKeyDown={(event) => {
    if (event.key === "Escape" && open) {
      setOpen(false);
      trigger.current?.focus();
    }
  }}>
    <div className="lp-container lp-header-inner">
      <Brand />
      <button ref={trigger} className="lp-menu-button" aria-label={open ? "إغلاق القائمة" : "فتح القائمة"}
        aria-expanded={open} aria-controls="landing-nav" onClick={() => setOpen(!open)}>
        {open ? <X size={23} /> : <Menu size={23} />}
      </button>
      <nav id="landing-nav" className={open ? "lp-nav lp-nav-open" : "lp-nav"} aria-label="التنقل الرئيسي">
        {navigation.map(([href, label]) => href === "#tools" ? (
          <div className="lp-nav-tools" key={href}>
            <a href={href} onClick={() => setOpen(false)}>{label}<ChevronDown size={14} aria-hidden="true" /></a>
            <div className="lp-tool-menu">
              <a href="#tools" onClick={() => setOpen(false)}>كل الأدوات</a>
              {core.map((task) => <a key={task} href={workspace(task)}>{cards[task].title}</a>)}
            </div>
          </div>
        ) : <a key={href} href={href} onClick={() => setOpen(false)}>{label}</a>)}
      </nav>
      <div className="lp-header-actions">
        <a className="lp-login" href="/login">تسجيل الدخول</a>
        <a className="lp-header-cta" href={workspace()}>ابدأ مجاناً <ArrowLeft size={16} /></a>
      </div>
    </div>
  </header>;
}

function HeroArtwork() {
  return <div className="lp-hero-art">
    <SoftBackgroundBlob accent="violet" className="lp-hero-glow" />
    <SoftBackgroundBlob accent="blue" className="lp-hero-sky" />
    <div className="lp-screen">
      <ProductMockupFrame title="مساحة إعداد الموارد" tilt>
        <img src={selectorCapture} width={920} height={535} fetchPriority="high"
          alt="محدد المنهاج الفعلي في منصة المعلم، مع الصف والمادة والوحدة والدرس" />
      </ProductMockupFrame>
    </div>
    <div className="lp-hero-book" aria-hidden="true">
      <BookCover subject="math" label="الرياضيات" grade={7} />
      <BookCover subject="science" label="العلوم" grade={8} />
    </div>
    <div className="lp-hero-outputs" aria-hidden="true">
      {(["worksheet", "exam", "lesson_plan"] as const).map((task) => (
        <div className={`lp-hero-output accent-${cards[task].accent}`} key={task}>
          <strong>{cards[task].title}</strong>
          <img src={previews[task].image} width={800} height={465} alt="" />
        </div>
      ))}
    </div>
    <div className="lp-hero-tile lp-hero-sheet"><FloatingToolIcon icon={iconGlyphs.worksheet} accent="blue" size="lg" rotation={12} depth={5} /></div>
    <div className="lp-hero-tile lp-hero-exam"><FloatingToolIcon icon={ClipboardCheck} accent="indigo" rotation={-14} depth={4} /></div>
    <div className="lp-hero-tile lp-hero-plan"><FloatingToolIcon icon={iconGlyphs.plan} accent="violet" rotation={9} /></div>
    <FloatingBadge>نسخة جاهزة للمراجعة</FloatingBadge>
  </div>;
}

function ToolCard({ tool }: { tool: Tool }) {
  const item = cards[tool];
  const active = tool === "worksheet" || tool === "exam" || tool === "lesson_plan";
  return <a className={`lp-tool-card accent-${item.accent}`} href={workspace(tool)}>
    <div className="lp-tool-art" aria-hidden="true">
      {active ? <ProductShowcase task={tool} format="feature" /> : <>
        <SoftBackgroundBlob accent={item.accent} className="lp-tool-glow" />
        <span className="lp-preview-sheet lp-sheet-back" />
        <span className="lp-preview-sheet"><i /><i /><i /></span>
        <FloatingToolIcon icon={iconGlyphs[item.icon]} accent={item.accent} size="lg" rotation={-9} />
      </>}
    </div>
    <div className="lp-tool-details">
      <div className="lp-tool-title">
        <h3>{item.title}</h3>
        {!active && <span>قريباً</span>}
      </div>
      <p>{toolCopy[tool]}</p>
      <ArrowLeft className="lp-tool-arrow" size={19} aria-hidden="true" />
    </div>
  </a>;
}

function BookArtwork() {
  return <div className="lp-book-art" aria-hidden="true">
    <SoftBackgroundBlob accent="blue" className="lp-book-glow" />
    <div className="lp-book-spine lp-spine-second"><BookCover subject="science" label="العلوم" grade={8} /></div>
    <div className="lp-book-spine"><BookCover subject="math" label="الرياضيات" grade={7} /></div>
    <div className="lp-lesson-slip">
      <span><BookOpen size={18} /> الرياضيات · الصف السابع</span>
      <img src={booksCapture} alt="" width={950} height={161} loading="lazy" />
    </div>
  </div>;
}

function Checklist({ items }: { items: string[] }) {
  return <ul className="lp-checks">{items.map(item => <li key={item}><Check size={17} aria-hidden="true" />{item}</li>)}</ul>;
}

function OutputSection() {
  const [selected, setSelected] = useState<Task>("exam");
  return <section id="output" data-section="output-quality" className="lp-section">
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
          {core.map((task, index) => <button key={task} id={`output-tab-${task}`} role="tab"
            aria-selected={selected === task} aria-controls="landing-output-preview" tabIndex={selected === task ? 0 : -1}
            onClick={() => setSelected(task)} onKeyDown={event => {
              const key = event.key;
              if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(key)) return;
              event.preventDefault();
              const next = core[key === "Home" ? 0 : key === "End" ? core.length - 1 : (index + (key === "ArrowLeft" ? 1 : -1) + core.length) % core.length];
              setSelected(next);
              document.getElementById(`output-tab-${next}`)?.focus();
            }}>{cards[task].title}</button>)}
        </div>
        <p className="lp-tab-description" aria-live="polite">{previews[selected].summary}</p>
        <Checklist items={["مستندات عربية قابلة للتعديل", "نماذج إجابة منفصلة للمعلم", "طباعة أو حفظ بصيغة PDF"]} />
      </div>
    </div>
  </section>;
}

const schoolPoints = ["وقت أقل في التحضير", "موارد أكثر اتساقاً", "وصول أسرع للمناهج", "إعادة استخدام الموارد"];

export function Landing() {
  const landing = useRef<HTMLDivElement>(null);
  useEffect(() => {
    document.title = "منصة المعلم | حضر مواردك من الدرس";
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.animate([{ opacity: .86, translate: "0 5px" }, { opacity: 1, translate: "0 0" }],
          { duration: 240, easing: "ease-out" });
        observer.unobserve(entry.target);
      }
    }, { threshold: .12 });
    landing.current?.querySelectorAll(".lp-book-art, .lp-step-illustration, .lp-school-art").forEach(el => observer.observe(el));
    return () => observer.disconnect();
  }, []);
  return <div ref={landing} className="landing-page" id="top" dir="rtl" lang="ar">
    <a className="lp-skip" href="#landing-content">انتقل إلى المحتوى</a>
    <Header />
    <main id="landing-content" tabIndex={-1}>
      <section className="lp-hero" data-section="hero">
        <div className="lp-container">
          <h1>قدم درسك من كتابك المدرسي<br /><em>واترك التحضير للذكاء الاصطناعي</em></h1>
          <p className="lp-copy">تساعدك منصة المعلم على إعداد خطط الدروس وأوراق العمل والعروض التقديمية والملاحظات والأنشطة الصفية، مباشرة من الفصل الذي تدرسه في الكتاب.</p>
          <div className="lp-actions">
            <WebCTA href={workspace()}>ابدأ الإنشاء مجانا</WebCTA>
            <WebCTA href="#workflow" secondary>شاهد كيف تعمل</WebCTA>
          </div>
          <p className="lp-prototype">نسخة تجريبية بمحتوى توضيحي · العروض والملاحظات والأنشطة قريبا</p>
          <HeroArtwork />
        </div>
      </section>

      <section id="tools" data-section="ai-tools" className="lp-section">
        <div className="lp-container">
          <div className="lp-centered"><SectionTitle label="أدوات المعلم" title="ما الذي تحتاجه لحصتك؟">
            ابدأ بورقة عمل أو اختبار أو تحضير درس، واستكشف معاينات الأدوات الأخرى.
          </SectionTitle></div>
          <div className="lp-tools-grid">{catalog.map(tool => <ToolCard key={tool} tool={tool} />)}</div>
        </div>
      </section>

      <section id="curriculum" data-section="curriculum" className="lp-section lp-curriculum">
        <div className="lp-container lp-split">
          <div>
            <SectionTitle label="الكتب والمناهج" title={<>المنهاج هو الأساس<br /><em>والذكاء الاصطناعي يساعدك في التحضير</em></>}>
              اختر الصف والمادة والفصل والوحدة والدرس، والمنصة تعرف تلقائياً المصدر المرتبط بما تدرسه.
            </SectionTitle>
            <Checklist items={["لا حاجة لرفع الكتاب في كل مرة", "المحتوى مرتبط بالدرس الذي اخترته", "إضافة مصادر أخرى · قريباً"]} />
            <a className="lp-inline-link" href={workspace("books")}>تصفح الكتب التجريبية <ArrowLeft size={17} /></a>
          </div>
          <BookArtwork />
        </div>
      </section>

      <section id="workflow" data-section="how-it-works" className="lp-section">
        <div className="lp-container">
          <div className="lp-centered"><SectionTitle label="طريقة العمل" title={<>من الدرس إلى مورد<br />يمكنك استخدامه</>} /></div>
          <ol className="lp-steps">
            {steps.map(({ title, detail, image }, index) => <li key={title}>
              <div className="lp-step-illustration">
                <span aria-hidden="true">{(index + 1).toLocaleString("ar", { numberingSystem: "arab" })}</span>
                <ProductMockupFrame title={title} tilt>
                  <img src={image} alt="" loading="lazy" />
                </ProductMockupFrame>
                <div className="lp-step-glyph">
                  <FloatingToolIcon icon={index === 0 ? BookOpen : index === 1 ? ClipboardCheck : Printer}
                    accent={index === 0 ? "blue" : index === 1 ? "violet" : "cyan"} size="sm" rotation={8} />
                </div>
              </div>
              <h3>{title}</h3><p>{detail}</p>
            </li>)}
          </ol>
        </div>
      </section>

      <OutputSection />

      <section id="schools" data-section="schools" className="lp-section">
        <div className="lp-container lp-panel lp-schools">
          <div className="lp-school-art" aria-hidden="true">
            <SoftBackgroundBlob accent="indigo" className="lp-school-glow" />
            <span className="lp-school-orbit" />
            <div className="lp-campus">
              {[0, 1, 2].map(index => <span key={index}><i /><i /><i /></span>)}
            </div>
            <FloatingToolIcon icon={School} accent="indigo" size="lg" rotation={-7} depth={7} />
            <span className="lp-school-team"><FloatingToolIcon icon={UsersRound} accent="cyan" rotation={11} /></span>
          </div>
          <div>
            <SectionTitle label="للمدارس" title="امنح المعلمين أدوات أسرع للتحضير، مع موارد مرتبطة بالمنهاج." />
            <WebCTA href="/contact">تواصل معنا</WebCTA>
          </div>
          <Checklist items={schoolPoints} />
        </div>
      </section>

      <section data-section="proof-value" id="value" className="lp-section lp-value-section">
        <div className="lp-container lp-value">
          <SectionTitle label="ما يمكنك تجربته الآن" title="من الدرس إلى ملف قابل للطباعة">
            اختر درساً من الفهرس التجريبي، ثم راجع المورد قبل استخدامه.
          </SectionTitle>
          <div className="lp-facts">
            <div><BookOpen size={22} /><strong>اختيار مباشر للدرس</strong></div>
            <div><FileText size={22} /><strong>تعديل الناتج</strong></div>
            <div><ClipboardCheck size={22} /><strong>نسخة طالب ونموذج إجابة</strong></div>
            <div><Printer size={22} /><strong>طباعة وحفظ PDF</strong></div>
          </div>
        </div>
      </section>

      <section data-section="final-cta" className="lp-section lp-final-section">
        <div className="lp-container lp-panel lp-final">
          <div>
            <h2>اختر الدرس، واترك الباقي علينا</h2>
            <p className="lp-copy">ابدأ مجاناً وأنشئ أول مورد لك خلال دقائق.</p>
            <div className="lp-actions">
              <WebCTA href={workspace()}>ابدأ مجاناً</WebCTA>
              <WebCTA href={workspace("books")} secondary>تصفح الكتب</WebCTA>
            </div>
          </div>
          <div className="lp-final-art" aria-hidden="true">
            <SoftBackgroundBlob accent="violet" className="lp-final-glow" />
            <div className="lp-final-cover"><BookCover subject="math" label="الرياضيات" grade={7} /></div>
            <div className="lp-final-paper">
              <strong>ورقة عمل</strong>
              <img src={worksheetCapture} alt="" width={800} height={465} loading="lazy" />
            </div>
            <div className="lp-final-tile"><FloatingToolIcon icon={Printer} accent="blue" size="lg" rotation={9} /></div>
          </div>
        </div>
      </section>
    </main>
    <footer className="lp-footer" data-section="footer">
      <div className="lp-container lp-footer-inner">
        <Brand />
        <div className="lp-footer-links">
          {footerLinks.map(([title, links]) => <nav key={title} aria-label={title}>
            <strong>{title}</strong>
            {links.map(([href, label]) => <a key={href} href={href}>{label}</a>)}
          </nav>)}
        </div>
        <p>منصة المعلم · نموذج تجريبي</p>
      </div>
    </footer>
  </div>;
}
