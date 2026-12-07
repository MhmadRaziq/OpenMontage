/* ============================================================
   Concept A — Precision Rail
   Swiss / quiet / high-density / architectural / professional
   84px RTL rail + 216px overlay expansion (no push)
   Hero: compact Teacher Command Center (≤164px)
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

export function ConceptRail() {
  const [expanded, setExpanded] = useState(false);
  const [active, setActive] = useState("home");

  const toggle = useCallback(() => setExpanded((prev) => !prev), []);

  const activeItem = NAV_ITEMS.find((i) => i.id === active);

  return (
    <div className="concept-shell concept-a" dir="rtl">
      {/* ================= Main workspace (never resizes) ================= */}
      <main className="concept-main">
        {/* Topbar */}
        <header className="concept-topbar">
          <span className="concept-breadcrumb">{activeItem?.label ?? "الرئيسية"}</span>
          <div className="concept-a-topbar-actions">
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

        {/* Hero / Command Center — compact, ≤164px */}
        <section className="concept-hero">
          <div className="concept-hero-inner">
            <div className="concept-hero-text">
              <span className="concept-hero-greeting">مرحباً محمد</span>
              <h1 className="concept-hero-title">ماذا تريد أن تنجز اليوم؟</h1>
              <p className="concept-hero-subtitle">
                العلوم والحياة · الصف الثامن · المجاهر
              </p>
            </div>
            <div className="concept-a-hero-actions">
              <button className="concept-btn concept-btn-primary">متابعة الدرس</button>
              <button className="concept-btn concept-btn-secondary">إنشاء جديد</button>
              <button className="concept-btn concept-btn-quiet">ورقة عمل</button>
              <button className="concept-btn concept-btn-quiet">اختبار</button>
            </div>
          </div>
        </section>

        {/* Recent work */}
        <section className="concept-section">
          <div className="concept-section-header">
            <h2 className="concept-section-title">آخر الأعمال</h2>
            <button className="concept-text-btn">عرض الكل <span className="concept-a-arrow">→</span></button>
          </div>
          <div className="concept-a-recent-list">
            {RECENT_WORK.map((item) => (
              <div
                key={item.title}
                className="concept-list-row"
                onClick={() => setActive("recent")}
              >
                <span className="concept-list-icon">
                  <NavIcon name={item.icon} />
                </span>
                <div className="concept-list-flex">
                  <span className="concept-list-title">{item.title}</span>
                  <span className="concept-list-meta">{item.meta}</span>
                </div>
              </div>
            ))}
          </div>
        </section>
      </main>

      {/* ================= Persistent rail (84px, right edge) ================= */}
      <aside className="concept-rail concept-a-rail" aria-label="التنقل الرئيسي">
        <div className="concept-brand">
          <button className="concept-brand-btn" aria-label="منصة المعلم">
            <NavIcon name="brand" />
          </button>
        </div>

        <nav className="concept-a-rail-nav">
          {NAV_ITEMS.map((item) => (
            <button
              key={item.id}
              className={`concept-nav-item ${active === item.id ? "concept-nav-item-active" : ""}`}
              aria-current={active === item.id ? "page" : undefined}
              onClick={() => setActive(item.id)}
              title={expanded ? undefined : item.label}
            >
              <span className="concept-nav-glyph">
                <NavIcon name={item.icon} />
              </span>
              {expanded ? (
                <span className="concept-nav-label">{item.label}</span>
              ) : (
                <span className="concept-nav-tooltip">{item.label}</span>
              )}
            </button>
          ))}
        </nav>

        <div style={{ flex: 1 }} />

        <div className="concept-account">
          {!expanded ? (
            <button className="concept-avatar" aria-label="الملف الشخصي">
              م
            </button>
          ) : (
            <div className="concept-account-expanded">
              <button className="concept-avatar" aria-label="الملف الشخصي">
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
        className={`concept-overlay concept-a-overlay ${expanded ? "open" : ""}`}
        aria-hidden={!expanded}
      >
        <div className="concept-a-overlay-inner">
          {NAV_ITEMS.map((item) => (
            <button
              key={item.id}
              className={`concept-nav-item ${active === item.id ? "concept-nav-item-active" : ""}`}
              aria-current={active === item.id ? "page" : undefined}
              onClick={() => {
                setActive(item.id);
                setExpanded(false);
              }}
            >
              <span className="concept-nav-glyph">
                <NavIcon name={item.icon} />
              </span>
              <span className="concept-nav-label">{item.label}</span>
            </button>
          ))}
        </div>
      </aside>
    </div>
  );
}
