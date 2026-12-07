/* ============================================================
   Concept D — Refined Teacher Workspace
   Hybrid of B (Teacher Desk hero) + A (precision rail) + C (density)
   RTL rail on RIGHT edge: 72px collapsed → 220px overlay expansion.
   Workspace permanently reserves the 72px rail gutter.
   ============================================================ */

import { useState, useCallback } from "react";
import {
  House,
  BookOpen,
  LayoutGrid,
  History,
  Bookmark,
  Settings,
  GraduationCap,
  Moon,
  FileText,
  ClipboardList,
  ChevronLeft,
  ChevronRight,
  X,
} from "lucide-react";

const ICON_MAP: Record<string, React.ElementType> = {
  home: House,
  book: BookOpen,
  grid: LayoutGrid,
  clock: History,
  star: Bookmark,
  settings: Settings,
  brand: GraduationCap,
  worksheet: FileText,
  exam: ClipboardList,
  lesson: BookOpen,
};

const NAV_ITEMS = [
  { id: "home", label: "الرئيسية", icon: "home" },
  { id: "books", label: "كتبي", icon: "book" },
  { id: "tools", label: "أدوات الإنشاء", icon: "grid" },
  { id: "recent", label: "آخر الأعمال", icon: "clock" },
  { id: "saved", label: "المحفوظات", icon: "star" },
  { id: "settings", label: "الإعدادات", icon: "settings" },
] as const;

const RECENT_WORK = [
  {
    title: "ورقة عمل العلوم والحياة",
    meta: "الصف الثامن · الفصل الأول",
    date: "أمس · مسودة",
    icon: "worksheet",
  },
  {
    title: "اختبار شهر نوفمبر",
    meta: "العلوم والحياة · الثامن أساسي",
    date: "قبل 3 أيام · منشور",
    icon: "exam",
  },
  {
    title: "تحضير درس المجهر",
    meta: "العلوم والحياة · وحدة 2",
    date: "قبل أسبوع · مسودة",
    icon: "lesson",
  },
];

const TEACHING_MATERIALS = [
  { subject: "العلوم والحياة", grade: "الصف الثامن" },
  { subject: "الرياضيات", grade: "الصف السابع" },
  { subject: "اللغة العربية", grade: "الصف التاسع" },
];

function NavIcon({ name, size = 20 }: { name: string; size?: number }) {
  const Glyph = ICON_MAP[name] || GraduationCap;
  return (
    <Glyph size={size} strokeWidth={1.75} aria-hidden="true" focusable="false" />
  );
}

export function ConceptDeskD() {
  const [expanded, setExpanded] = useState(false);
  const [active, setActive] = useState("home");

  const toggle = useCallback(() => setExpanded((prev) => !prev), []);

  const activeItem = NAV_ITEMS.find((i) => i.id === active);

  return (
    <div className="concept-shell concept-d" dir="rtl">
      {/* ================= Main workspace (never resizes) ================= */}
      <main className="concept-main">
        {/* Topbar — compact 56px: product identity + utilities */}
        <header className="concept-d-topbar">
          <div className="concept-d-container concept-d-topbar-inner">
            <div className="concept-d-brandmark">
              <span className="concept-d-brand-name">منصة المعلم</span>
              <span className="concept-d-brand-context">
                {activeItem?.label ?? "الرئيسية"}
              </span>
            </div>

            <div className="concept-d-topbar-actions">
              <button
                className="concept-d-icon-btn"
                aria-label="تبديل السمة"
                type="button"
              >
                <Moon size={18} strokeWidth={1.75} aria-hidden="true" />
              </button>
              <button
                className="concept-d-icon-btn concept-d-expand-btn"
                onClick={toggle}
                aria-label={
                  expanded ? "طي الشريط الجانبي" : "توسيع الشريط الجانبي"
                }
                aria-expanded={expanded}
                type="button"
              >
                {expanded ? (
                  <ChevronRight size={18} strokeWidth={1.75} aria-hidden="true" />
                ) : (
                  <ChevronLeft size={18} strokeWidth={1.75} aria-hidden="true" />
                )}
              </button>
            </div>
          </div>
        </header>

        <div className="concept-d-container concept-d-body">
          {/* Hero / command center — single cohesive 180px surface */}
          <section className="concept-d-hero">
            <div className="concept-d-hero-surface">
              {/* One motif only: faint curriculum grid, very low opacity */}
              <span className="concept-d-hero-motif" aria-hidden="true" />

              {/* PRIMARY (leading side in RTL = right) */}
              <div className="concept-d-hero-primary">
                <div className="concept-d-hero-intro">
                  <span className="concept-d-hero-greeting">مرحبًا محمد</span>
                  <h1 className="concept-d-hero-title">
                    ماذا تريد أن تنجز اليوم؟
                  </h1>
                </div>

                <div className="concept-d-hero-current">
                  <span className="concept-d-hero-current-label">
                    الدرس الحالي
                  </span>
                  <span className="concept-d-lesson-subject">
                    العلوم والحياة
                  </span>
                  <span className="concept-d-lesson-meta">
                    الصف الثامن · درس المجاهر
                  </span>
                  <button className="concept-d-hero-btn" type="button">
                    متابعة الدرس
                    <ChevronLeft size={15} strokeWidth={2} aria-hidden="true" />
                  </button>
                </div>
              </div>

              {/* ACTIONS (trailing side in RTL = left) */}
              <div className="concept-d-hero-actions">
                <span className="concept-d-hero-section-label">إجراء جديد</span>
                <div className="concept-d-action-group">
                  <button
                    className="concept-d-action-btn concept-d-action-btn-primary"
                    type="button"
                  >
                    إنشاء ورقة عمل
                  </button>
                  <button
                    className="concept-d-action-btn concept-d-action-btn-secondary"
                    type="button"
                  >
                    إنشاء اختبار
                  </button>
                  <button
                    className="concept-d-action-btn concept-d-action-btn-secondary"
                    type="button"
                  >
                    تحضير درس
                  </button>
                </div>
              </div>
            </div>
          </section>

          {/* Recent work — compact rows, hairline separators */}
          <section className="concept-d-section">
            <div className="concept-d-section-header">
              <h2 className="concept-d-section-title">آخر الأعمال</h2>
              <button className="concept-d-text-btn" type="button">
                عرض الكل
                <ChevronLeft size={14} strokeWidth={2} aria-hidden="true" />
              </button>
            </div>

            <div className="concept-d-recent-list">
              {RECENT_WORK.map((item) => (
                <div key={item.title} className="concept-d-recent-row">
                  <span className="concept-d-recent-icon">
                    <NavIcon name={item.icon} size={17} />
                  </span>
                  <div className="concept-d-recent-main">
                    <span className="concept-d-recent-title">{item.title}</span>
                    <span className="concept-d-recent-meta">{item.meta}</span>
                  </div>
                  <span className="concept-d-recent-date">{item.date}</span>
                  <button className="concept-d-open-btn" type="button">
                    فتح
                  </button>
                </div>
              ))}
            </div>
          </section>

          {/* Teaching materials — compact 3-column grid */}
          <section className="concept-d-section">
            <div className="concept-d-section-header">
              <h2 className="concept-d-section-title">موادي التدريسية</h2>
            </div>
            <div className="concept-d-materials">
              {TEACHING_MATERIALS.map((m) => (
                <button
                  key={m.subject}
                  className="concept-d-material"
                  type="button"
                >
                  <span className="concept-d-material-icon">
                    <BookOpen
                      size={18}
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                  </span>
                  <span className="concept-d-material-text">
                    <span className="concept-d-material-subject">
                      {m.subject}
                    </span>
                    <span className="concept-d-material-grade">{m.grade}</span>
                  </span>
                </button>
              ))}
            </div>
          </section>
        </div>
      </main>

      {/* ================= Persistent rail — 72px, RIGHT edge ================= */}
      <aside className="concept-rail concept-d-rail" aria-label="التنقل الرئيسي">
        <div className="concept-brand">
          <button
            className="concept-brand-btn concept-d-brand-btn"
            aria-label="منصة المعلم"
            type="button"
          >
            <NavIcon name="brand" size={20} />
          </button>
        </div>

        <nav className="concept-d-rail-nav">
          {NAV_ITEMS.map((item) => (
            <button
              key={item.id}
              className={`concept-nav-item concept-nav-item-d ${
                active === item.id ? "concept-nav-item-active" : ""
              }`}
              aria-current={active === item.id ? "page" : undefined}
              aria-label={item.label}
              title={item.label}
              onClick={() => setActive(item.id)}
              type="button"
            >
              <span className="concept-nav-glyph concept-nav-glyph-d">
                <NavIcon name={item.icon} size={20} />
              </span>
            </button>
          ))}
        </nav>

        <div className="concept-d-rail-spacer" />

        <div className="concept-account concept-d-account">
          <button
            className="concept-avatar concept-avatar-d"
            aria-label="الملف الشخصي"
            type="button"
          >
            م
          </button>
        </div>
      </aside>

      {/* ================= Overlay panel — 220px, RIGHT edge, above rail ================= */}
      <aside
        className={`concept-overlay concept-d-overlay ${expanded ? "open" : ""}`}
        aria-hidden={!expanded}
      >
        <div className="concept-d-overlay-inner">
          <div className="concept-d-overlay-header">
            <span className="concept-d-overlay-title">التنقل</span>
            <button
              className="concept-d-icon-btn"
              onClick={() => setExpanded(false)}
              aria-label="طي الشريط الجانبي"
              type="button"
            >
              <X size={16} strokeWidth={2} aria-hidden="true" />
            </button>
          </div>

          <nav className="concept-d-overlay-nav">
            {NAV_ITEMS.map((item) => (
              <button
                key={item.id}
                className={`concept-nav-item concept-nav-item-d concept-d-overlay-nav-item ${
                  active === item.id ? "concept-nav-item-active" : ""
                }`}
                aria-current={active === item.id ? "page" : undefined}
                onClick={() => {
                  setActive(item.id);
                  setExpanded(false);
                }}
                type="button"
              >
                <span className="concept-nav-glyph concept-nav-glyph-d">
                  <NavIcon name={item.icon} size={20} />
                </span>
                <span className="concept-nav-label concept-nav-label-d">
                  {item.label}
                </span>
              </button>
            ))}
          </nav>

          <div className="concept-d-overlay-footer">
            <button
              className="concept-avatar concept-avatar-d"
              aria-label="الملف الشخصي"
              type="button"
            >
              م
            </button>
            <div className="concept-account-info">
              <span className="concept-account-name">محمد أحمد</span>
              <span className="concept-account-role">معلم مدرسة</span>
            </div>
          </div>
        </div>
      </aside>
    </div>
  );
}
