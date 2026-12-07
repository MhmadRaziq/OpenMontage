import { curriculumFixtureMode } from "../data/current-curriculum";
import { useState, type CSSProperties, type ReactNode } from "react";
import { Icon, Modal } from "../components";
import { Button } from "../design-system/components/button/Button";
import type { Task } from "../types";
import { iconGlyphs, type IconName } from "../icons";
import { FloatingToolIcon } from "./ProductShowcase";
import { cards } from "./tool-identities";
export { cards };
import type { Shortcut, Tool } from "./tool-identities";
import { Sidebar } from "../design-system/components/sidebar/Sidebar";
import { Dashboard } from "../design-system/components/dashboard/Dashboard";

export const destinations = {
  home: ["الرئيسية", "home"],
  assistant: ["المساعد الذكي", "spark"],
  tools: [curriculumFixtureMode ? "أدوات المعلم" : "أدوات الإنشاء", "grid"],
  books: [curriculumFixtureMode ? "الكتب" : "كتبي", "book"],
  resources: ["آخر الأعمال", "clock"],
  saved: ["المحفوظات", "star"],
  account: ["الإعدادات", "settings"],
  billing: ["الفواتير", "card"],
} as const;
export type Destination = keyof typeof destinations | "billing";
export const defaultShortcuts: Shortcut[] = ["worksheet", "exam", "lesson_plan", "books"];

export type { FutureTool, Shortcut } from "./tool-identities";
export const isFunctional = (tool: Tool): tool is Task =>
  tool === "worksheet" || tool === "exam" || tool === "lesson_plan";

/** Creation Tools only; destinations and callbacks remain the existing production flows. */
export function ToolCatalog({ open, monthly, remaining, billing }: {
  open: (id: Shortcut) => void; monthly: () => void; remaining: number; billing: () => void;
}) {
  const tools: {id: Shortcut | "monthly"; title: string; description: string; icon: IconName; tone: string}[] = [
    {id:"lesson_plan",title:cards.lesson_plan.title,description:cards.lesson_plan.desc,icon:cards.lesson_plan.icon,tone:"blue"},
    {id:"worksheet",title:cards.worksheet.title,description:cards.worksheet.desc,icon:cards.worksheet.icon,tone:"mint"},
    {id:"exam",title:cards.exam.title,description:cards.exam.desc,icon:cards.exam.icon,tone:"rose"},
    {id:"monthly",title:"اختبار شهري",description:"اختبار مدرسي رسمي وفق المخطط المعتمد",icon:cards.exam.icon,tone:"pink"},
    {id:"books",title:"الكتب والمناهج",description:"تصفح كتبك واختر الدرس الذي تريد التحضير له",icon:"book",tone:"cyan"},
  ];
  return <div className="tp-tools">
    <div className="tp-tools-plan"><span className="tp-tools-plan-icon"><Icon name="spark" /></span>
      <p>نسخة تجريبية <span>— متبقي {remaining} عمليات إنشاء</span></p><button type="button" onClick={billing}>عرض الخطة</button></div>
    <header className="tp-tools-header"><h1><span>اختر</span><span><em>أداة الإنشاء</em> التي تحتاجها.</span></h1>
      <div className="tp-tools-art" aria-hidden="true"><span><Icon name="plan" /></span><span><Icon name="worksheet" /></span><span><Icon name="book" /></span></div>
    </header>
    <section className="tp-tools-grid" aria-label="أدوات الإنشاء">{tools.map(tool=><button type="button" key={tool.id}
      className={`tp-tool-card tp-tool-${tool.tone}`} data-tool={tool.id} onClick={()=>tool.id === "monthly" ? monthly() : open(tool.id)}>
      <span className="tp-tool-icon"><Icon name={tool.icon} /></span><span className="tp-tool-copy"><strong>{tool.title}</strong><p>{tool.description}</p></span>
      <span className="tp-tool-arrow"><Icon name="chevron" /></span>
    </button>)}</section>
  </div>;
}

export function ToolCards({
  items,
  open,
  compact = false,
}: {
  items: Shortcut[];
  open: (id: Shortcut) => void;
  compact?: boolean;
}) {
  return (
    <div className={compact ? "shortcut-grid" : "catalog-grid"}>
      {items.map((id) => {
        const card = cards[id];
        if (!card) {
          if (import.meta.env.DEV) {
            console.error(`[ToolCards] Missing card metadata for "${id}"`);
          }
          return null;
        }
        return (
          <button
            className={`catalog-card tone-${card.tone}`}
            key={id}
            onClick={() => open(id)}
          >
            <FloatingToolIcon icon={iconGlyphs[card.icon]} accent={card.accent} size="sm" depth={2} />
            <span className="catalog-copy">
              <strong>{card.title}</strong>
              <small>{card.desc}</small>
              {id !== "books" && !isFunctional(id) && (
                <small className="coming-tag">قريباً</small>
              )}
            </span>
            <span className="catalog-arrow">
              <Icon name="arrow" />
            </span>
          </button>
        );
      })}
    </div>
  );
}

const fixtureMobile = [
  ["home", "الرئيسية"],
  ["tools", "الأدوات"],
  ["books", "المناهج"],
  ["resources", "أعمالي"],
] as const;
const mobile = curriculumFixtureMode ? fixtureMobile : ([
  ["home", "الرئيسية"], ["tools", "الأدوات"], ["books", "كتبي"], ["resources", "أعمالي"],
] as const);
const moreItems: Destination[] = curriculumFixtureMode ? ["saved", "billing", "account"] : ["saved", "account"];
/* TeachPad floating rail (DASHBOARD-REBUILD-SPEC §2): vertically centered
   glass pill — 72px peek, 280px on hover/focus-within, 48×48 rows, 12px
   radius, staggered label reveal. Order maps TeachPad nav to our product:
   Home, AI Tools→أدوات الإنشاء, Books→كتبي, Recent→آخر الأعمال,
   Saved→المحفوظات, Billing→الفواتير, Settings→الإعدادات. */
const railItems: Destination[] = [
  "home",
  "tools",
  "books",
  "resources",
  "saved",
  "billing",
  "account",
];
export function Navigation({
  page,
  go,
  busy,
}: {
  page: Destination;
  go: (page: Destination) => void;
  busy: boolean;
}) {
  const [more, setMore] = useState(false);
  return (
    <>
      <aside className="tp-rail" aria-label="التنقل الرئيسي">
        <nav className="tp-rail-nav">
          {railItems.map((id, index) => (
            <button
              key={id}
              type="button"
              className="tp-rail-link"
              aria-current={page === id ? "page" : undefined}
              aria-label={destinations[id][0]}
              title={destinations[id][0]}
              style={{ "--rail-label-delay": `${28 + index * 8}ms` } as CSSProperties}
              disabled={busy}
              onClick={() => go(id)}
            >
              <span className="tp-rail-glyph"><Icon name={destinations[id][1] as IconName} /></span>
              <span className="tp-rail-label">{destinations[id][0]}</span>
            </button>
          ))}
        </nav>
      </aside>
      <nav className="tp-mobile-nav" aria-label="التنقل على الجوال">
        {mobile.map(([id, label]) => (
          <button
            key={id}
            type="button"
            className="tp-mobile-tab"
            aria-current={page === id ? "page" : undefined}
            disabled={busy}
            onClick={() => go(id as Destination)}
          >
            <span className="tp-rail-glyph"><Icon name={destinations[id as Destination][1]} /></span>
            <span>{label}</span>
          </button>
        ))}
        <button
          type="button"
          className="tp-mobile-tab"
          aria-current={moreItems.includes(page) ? "page" : undefined}
          aria-expanded={more}
          disabled={busy}
          onClick={() => setMore(true)}
        >
          <span className="tp-rail-glyph"><Icon name="more" /></span>
          <span>المزيد</span>
        </button>
      </nav>
      {more && (
        <Modal
          className="more-dialog"
          closeLabel="إغلاق"
          close={() => setMore(false)}
        >
          <h2 id="dialog-title">المزيد</h2>
          <div className="more-links">
            {moreItems.map(
              (id) => (
                <button
                  key={id}
                  aria-current={page === id ? "page" : undefined}
                  onClick={() => {
                    setMore(false);
                    go(id);
                  }}
                >
                  <Icon name={destinations[id][1] as IconName} />
                  {destinations[id][0]}
                </button>
              ),
            )}
          </div>
        </Modal>
      )}
    </>
  );
}

export function QuickAccess({
  shortcuts,
  save,
  close,
}: {
  shortcuts: Shortcut[];
  save: (items: Shortcut[]) => void;
  close: () => void;
}) {
  const [draft, setDraft] = useState(shortcuts);
  return (
    <Modal close={close} className="quick-dialog" closeLabel="إلغاء">
      <h2 id="dialog-title">تخصيص الوصول السريع</h2>
      <p className="muted">اختر حتى أربعة اختصارات. {draft.length} / 4</p>
      <div className="quick-options">
        {(Object.keys(cards) as Shortcut[]).map((id) => {
          const card = cards[id];
          if (!card) return null;
          return (
          <label className={`quick-option tone-${card.tone}`} key={id}>
            <span className="catalog-icon">
              <Icon name={card.icon} />
            </span>
            {card.title}
            <input
              type="checkbox"
              checked={draft.includes(id)}
              disabled={draft.length >= 4 && !draft.includes(id)}
              onChange={() =>
                setDraft((current) =>
                  current.includes(id)
                    ? current.filter((item) => item !== id)
                    : [...current, id],
                )
              }
            />
          </label>
          );
        })}
      </div>
      <button className="primary" onClick={() => save(draft)}>
        حفظ الاختصارات
      </button>
    </Modal>
  );
}

export function Shell({ page, children, onCreateWorksheet, onCreateExam, trialRemaining }: { page: Destination; initialTool?: Tool; initialView?: "home" | "billing"; initialScope?: any; children?: ReactNode; onCreateWorksheet?: () => void; onCreateExam?: () => void; trialRemaining?: number }) {

  return (
    <div className="app">
      <Sidebar variant="expanded" />
      <main className="main-content">
        <header className="topbar">
          <div className="topbar-container">
            <span className="topbar-breadcrumb">{destinations[page]?.[0] || "الرئيسية"}</span>
            <div className="topbar-actions">
              {onCreateWorksheet && (
                <Button variant="primary" size="sm" onClick={onCreateWorksheet}>
                  إنش ورقة عمل
                </Button>
              )}
              {onCreateExam && (
                <Button variant="secondary" size="sm" onClick={onCreateExam}>
                  إنش اختبار
                </Button>
              )}
            </div>
          </div>
        </header>
        {children}
        <Dashboard
          recentArtifacts={[]}
          currentBook={{ title: "رياضيات السابع" }}
          trialRemaining={trialRemaining ?? 10}
          onCreateWorksheet={onCreateWorksheet}
          onCreateExam={onCreateExam}
          onViewBooks={() => {}}
        />
      </main>
    </div>
  );
}

/* Home feature section removed - replaced by Dashboard above */
