/* ============================================================
   Concept B — Teacher Desk
   Warm / editorial / teacher-centric / distinctive / human
   Visual inspiration: teacher desk, lesson notebook, paper tabs,
   bookmarks, curriculum sheets. Modern, not cute.
   Hero composed like a desk/work-surface.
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

export function ConceptDesk() {
  const [expanded, setExpanded] = useState(false);
  const [active, setActive] = useState("home");

  const toggle = useCallback(() => setExpanded((prev) => !prev), []);

  const activeItem = NAV_ITEMS.find((i) => i.id === active);

  return (
    <div className="concept-shell concept-b" dir="rtl">
      {/* ================= Main workspace ================= */}
      <main className="concept-main">
        {/* Topbar */}
        <header className="concept-topbar">
          <span className="concept-breadcrumb">{activeItem?.label ?? "الرئيسية"}</span>
          <div className="concept-b-topbar-actions">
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

        {/* Hero — desk/work-surface composition */}
        <section className="concept-desk-hero">
          <div className="concept-desk-surface">
            <div className="concept-desk-item">
              <div className="concept-desk-badge">الدرس الحالي</div>
              <h2 className="concept-desk-title">العلوم والحياة · المجاهر</h2>
              <p className="concept-desk-meta">الصف الثامن · الفصل الدراسي الأول</p>
              <button className="concept-desk-btn">متابعة من حيث توقفت <span className="concept-b-arrow">→</span></button>
            </div>
            <div className="concept-desk-divider" />
            <div className="concept-desk-item concept-desk-actions">
              <div className="concept-desk-badge">إجراء جديد</div>
              <div className="concept-desk-action-group">
                <button className="concept-desk-btn concept-desk-btn-primary">ورقة عمل جديدة</button>
                <button className="concept-desk-btn concept-desk-btn-secondary">اختبار جديد</button>
              </div>
            </div>
          </div>
        </section>

        {/* Recent work — paper-tab surface */}
        <section className="concept-section">
          <div className="concept-section-header">
            <h2 className="concept-section-title">آخر الأعمال</h2>
            <button className="concept-text-btn">عرض الكل <span className="concept-b-arrow">→</span></button>
          </div>
          <div className="concept-b-recent-list">
            {RECENT_WORK.map((item) => (
              <div
                key={item.title}
                className="concept-desk-row"
                onClick={() => setActive("recent")}
              >
                <span className="concept-list-icon">
                  <NavIcon name={item.icon} />
                </span>
                <div className="concept-list-flex">
                  <span className="concept-list-title">{item.title}</span>
                  <span className="concept-list-meta">{item.meta}</span>
                </div>
                <span className="concept-desk-tab">افتتح</span>
              </div>
            ))}
          </div>
        </section>
      </main>

      {/* ================= Persistent rail (84px, right edge) ================= */}
      <aside className="concept-rail concept-b-rail" aria-label="التنقل الرئيسي">
        <div className="concept-brand">
          <button className="concept-brand-btn" aria-label="منصة المعلم">
            <NavIcon name="brand" />
          </button>
        </div>

        <nav className="concept-b-rail-nav">
          {NAV_ITEMS.map((item) => (
            <button
              key={item.id}
              className={`concept-nav-item ${active === item.id ? "concept-nav-item-active" : ""} concept-nav-item-desk`}
              aria-current={active === item.id ? "page" : undefined}
              onClick={() => setActive(item.id)}
              title={expanded ? undefined : item.label}
            >
              <span className="concept-nav-glyph concept-nav-glyph-desk">
                <NavIcon name={item.icon} />
              </span>
              {expanded ? (
                <span className="concept-nav-label concept-nav-label-desk">{item.label}</span>
              ) : (
                <span className="concept-nav-tooltip">{item.label}</span>
              )}
            </button>
          ))}
        </nav>

        <div style={{ flex: 1 }} />

        <div className="concept-account">
          {!expanded ? (
            <button className="concept-avatar concept-avatar-desk" aria-label="الملف الشخصي">
              م
            </button>
          ) : (
            <div className="concept-account-expanded">
              <button className="concept-avatar concept-avatar-desk" aria-label="الملف الشخصي">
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
        className={`concept-overlay concept-b-overlay ${expanded ? "open" : ""}`}
        aria-hidden={!expanded}
      >
        <div className="concept-b-overlay-inner">
          <div className="concept-b-rail-inner">
            {NAV_ITEMS.map((item) => (
              <button
                key={item.id}
                className={`concept-nav-item ${active === item.id ? "concept-nav-item-active" : ""} concept-nav-item-desk`}
                aria-current={active === item.id ? "page" : undefined}
                onClick={() => {
                  setActive(item.id);
                  setExpanded(false);
                }}
              >
                <span className="concept-nav-glyph concept-nav-glyph-desk">
                  <NavIcon name={item.icon} />
                </span>
                <span className="concept-nav-label concept-nav-label-desk">{item.label}</span>
              </button>
            ))}
          </div>
        </div>
      </aside>
    </div>
  );
}
