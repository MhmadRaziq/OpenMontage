/* ============================================================
   Concept C — Focus Workspace
   Minimal / command-driven / fast / modern / productivity-first
   Hero = command surface with grouped controls.
   Even quieter rail, thin moving active marker.
   Compact list/table-like surfaces for recent work & books.
   84px RTL rail + 216px overlay expansion (no push)
   ============================================================ */

import { useState, useCallback } from "react";
import {
  House, BookOpen, LayoutGrid, History, Bookmark, Settings, GraduationCap,
} from "lucide-react";

const ICON_MAP: Record<string, React.ElementType> = {
  home: House,
  book: BookOpen,
  grid: LayoutGrid,
  clock: History,
  star: Bookmark,
  settings: Settings,
  brand: GraduationCap,
};

const NAV_ITEMS = [
  { id: "home", label: "الرئيسية", icon: "home" },
  { id: "books", label: "كتبي", icon: "book" },
  { id: "tools", label: "أدوات الإنشاء", icon: "grid" },
  { id: "recent", label: "آخر الأعمال", icon: "clock" },
  { id: "saved", label: "المحفوظات", icon: "star" },
  { id: "account", label: "الإعدادات", icon: "settings" },
] as const;

const RECENT_WORK = [
  { title: "ورقة عمل العلوم والحياة", meta: "الصف الثامن · الفصل الأول", icon: "worksheet" },
  { title: "اختبار شهر نوفمبر", meta: "العلوم والحياة · الثامن أساسي", icon: "exam" },
  { title: "تحضير درس المجهر", meta: "العلوم والحياة · وحدة 2", icon: "lesson_plan" },
];

function NavIcon({ name }: { name: string }) {
  const Glyph = ICON_MAP[name] || GraduationCap;
  return <Glyph size={18} strokeWidth={1.75} aria-hidden="true" focusable="false" />;
}

export function ConceptFocus() {
  const [expanded, setExpanded] = useState(false);
  const [active, setActive] = useState("home");

  const toggle = useCallback(() => setExpanded((prev) => !prev), []);

  const activeItem = NAV_ITEMS.find((i) => i.id === active);

  return (
    <div className="concept-shell concept-c" dir="rtl">
      {/* ================= Main workspace ================= */}
      <main className="concept-main">
        {/* Topbar */}
        <header className="concept-topbar">
          <span className="concept-breadcrumb">{activeItem?.label ?? "الرئيسية"}</span>
          <div className="concept-c-topbar-actions">
            <button
              className="concept-btn concept-btn-quiet"
              onClick={toggle}
              aria-label={expanded ? "طي الشريط الجانبي" : "توسيع الشريط الجانبي"}
              aria-expanded={expanded}
            >
              {expanded ? "‹" : "›"}
            </button>
            <button className="concept-btn concept-btn-primary">إنش ورقة عمل</button>
            <button className="concept-btn concept-btn-secondary">إنش اختبار</button>
          </div>
        </header>

        {/* Hero — command surface */}
        <section className="concept-command-hero">
          <div className="concept-command-inner">
            <div className="concept-command-text">
              <h1 className="concept-command-title">ماذا تريد أن تنجز؟</h1>
              <p className="concept-command-subtitle">أنشئ موارد تعليمية مرتبطة بدروسك.</p>
            </div>
            <div className="concept-command-group">
              <button className="concept-command-btn concept-command-btn-primary">ورقة عمل</button>
              <button className="concept-command-btn concept-command-btn-secondary">اختبار</button>
              <button className="concept-command-btn concept-command-btn-secondary">تحضير درس</button>
            </div>
          </div>
          <div className="concept-command-continue">
            <span className="concept-command-label">متابعة:</span>
            <span className="concept-command-current">العلوم والحياة · المجاهر</span>
            <button className="concept-command-btn concept-command-btn-quiet">افتح <span className="concept-c-arrow">→</span></button>
          </div>
        </section>

        {/* Recent work — compact table-like surface */}
        <section className="concept-section">
          <div className="concept-section-header">
            <h2 className="concept-section-title">آخر الأعمال</h2>
            <button className="concept-text-btn">عرض الكل <span className="concept-c-arrow">→</span></button>
          </div>
          <div className="concept-c-table">
            {RECENT_WORK.map((item) => (
              <div
                key={item.title}
                className="concept-table-row"
                onClick={() => setActive("recent")}
              >
                <span className="concept-list-icon">
                  <NavIcon name={item.icon} />
                </span>
                <div className="concept-list-flex">
                  <span className="concept-list-title concept-table-title">{item.title}</span>
                  <span className="concept-list-meta concept-table-meta">{item.meta}</span>
                </div>
                <span className="concept-table-date">الأمس</span>
              </div>
            ))}
          </div>
        </section>
      </main>

      {/* ================= Persistent rail (84px, right edge) ================= */}
      <aside className="concept-rail concept-c-rail" aria-label="التنقل الرئيسي">
        <div className="concept-brand">
          <button className="concept-brand-btn" aria-label="منصة المعلم">
            <NavIcon name="brand" />
          </button>
        </div>

        <nav className="concept-c-rail-nav">
          {NAV_ITEMS.map((item) => (
            <button
              key={item.id}
              className={`concept-nav-item ${active === item.id ? "concept-nav-item-active" : ""} concept-nav-item-focus`}
              aria-current={active === item.id ? "page" : undefined}
              onClick={() => setActive(item.id)}
              title={expanded ? undefined : item.label}
            >
              <span className="concept-nav-glyph concept-nav-glyph-focus">
                <NavIcon name={item.icon} />
              </span>
              {expanded ? (
                <span className="concept-nav-label concept-nav-label-focus">{item.label}</span>
              ) : (
                <span className="concept-nav-tooltip">{item.label}</span>
              )}
            </button>
          ))}
        </nav>

        <div style={{ flex: 1 }} />

        <div className="concept-account">
          {!expanded ? (
            <button className="concept-avatar concept-avatar-focus" aria-label="الملف الشخصي">
              م
            </button>
          ) : (
            <div className="concept-account-expanded">
              <button className="concept-avatar concept-avatar-focus" aria-label="الملف الشخصي">
                م
              </button>
              <div className="concept-account-info">
                <span className="concept-account-name">محمد أحمد</span>
                <span className="concept-account-role">معلم مدرسة</span>
              </div>
            </div>
          )}
        </div>
      </aside>

      {/* ================= Overlay panel (216px, overlays workspace) ================= */}
      <aside
        className={`concept-overlay concept-c-overlay ${expanded ? "open" : ""}`}
        aria-hidden={!expanded}
      >
        <div className="concept-c-overlay-inner">
          <div className="concept-c-rail-inner">
            {NAV_ITEMS.map((item) => (
              <button
                key={item.id}
                className={`concept-nav-item ${active === item.id ? "concept-nav-item-active" : ""} concept-nav-item-focus`}
                aria-current={active === item.id ? "page" : undefined}
                onClick={() => {
                  setActive(item.id);
                  setExpanded(false);
                }}
              >
                <span className="concept-nav-glyph concept-nav-glyph-focus">
                  <NavIcon name={item.icon} />
                </span>
                <span className="concept-nav-label concept-nav-label-focus">{item.label}</span>
              </button>
            ))}
          </div>
        </div>
      </aside>
    </div>
  );
}
