import { useState, useEffect, useRef } from "react";
import { Icon } from "../components";
import type { Destination } from "./Shell";
import { destinations } from "./Shell";
import { ToolVisual } from "./ProductShowcase";
import type { TeacherAccount } from "./auth/model";
import type { Theme } from "../types";
// Production styles come from the extracted source shell, not the legacy recreation.

/* ---- AppHeader: TeachPad fixed header, 64px, glass, z-40 ---- */
export function AppHeader({
  account,
  onLogout,
  onNavigate,
  page,
  theme = "light",
  onThemeChange,
}: {
  account: TeacherAccount;
  onLogout: () => Promise<void>;
  onNavigate: (dest: Destination) => void;
  page: Destination;
  theme?: Theme;
  onThemeChange?: (theme: Theme) => void;
}) {
  const [openProfile, setOpenProfile] = useState(false);
  const profileRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function onClickOutside(e: MouseEvent) {
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) {
        setOpenProfile(false);
      }
    }
    document.addEventListener("pointerdown", onClickOutside);
    return () => document.removeEventListener("pointerdown", onClickOutside);
  }, []);

  const planLabel = account.setup?.step === 4 ? "حساب تجريبي" : "الخطة التجريبية";

  return (
    <header className="app-header" role="banner">
      <div className="app-header-inner">
        {/* Start (right in RTL): menu (mobile) + مساند wordmark */}
        <div className="app-header-left">
          <button
            className="app-header-menu-btn"
            aria-label="فتح القائمة"
            aria-expanded="false"
            aria-controls="app-rail"
            onClick={() => {}}
          >
            <Icon name="grid" />
          </button>
          <a className="app-header-brand" href="/app" aria-label="مساند، الرئيسية">
            <img src="/brand/musanid-logo.png" alt="مساند" width="88" height="29" />
          </a>
        </div>

        {/* End (left in RTL): nav pills, streak, theme switch, avatar */}
        <div className="app-header-right">
          <nav className="app-header-nav" aria-label="التنقل الرئيسي">
            <button
              type="button"
              className={`app-header-nav-link ${page === "tools" ? "active" : ""}`}
              aria-current={page === "tools" ? "page" : undefined}
              onClick={() => onNavigate("tools")}
            >
              <Icon name="spark" />
              <span>أدوات الإنشاء</span>
              <Icon name="chevron" className="app-header-nav-chevron" />
            </button>
            <button
              type="button"
              className={`app-header-nav-link ${page === "books" ? "active" : ""}`}
              aria-current={page === "books" ? "page" : undefined}
              onClick={() => onNavigate("books")}
            >
              <Icon name="book" />
              <span>الكتب</span>
            </button>
          </nav>

          {/* Streak pill — TeachPad orange gradient */}
          <button className="app-header-streak" aria-label="سلسلة التدريس">
            <span className="app-header-streak-icon">🔥</span>
            <span className="app-header-streak-text">ابدأ السلسلة</span>
          </button>

          {/* Theme toggle — TeachPad 58×44 switch, mirrored for RTL */}
          <button
            type="button"
            role="switch"
            aria-label={theme === "dark" ? "التبديل إلى الوضع الفاتح" : "التبديل إلى الوضع الداكن"}
            title={theme === "dark" ? "التبديل إلى الوضع الفاتح" : "التبديل إلى الوضع الداكن"}
            aria-checked={theme === "dark"}
            data-dark={theme === "dark"}
            className="app-header-theme-toggle"
            onClick={() => onThemeChange?.(theme === "dark" ? "light" : "dark")}
          >
            <span className="app-header-theme-track" aria-hidden="true">
              <span className="app-header-theme-thumb" />
            </span>
            <Icon name="sun" className="app-header-theme-icon sun" />
            <Icon name="moon" className="app-header-theme-icon moon" />
          </button>

          {/* Profile avatar dropdown */}
          <div className="app-header-profile" ref={profileRef}>
            <button
              className="app-header-avatar-btn"
              aria-label="قائمة الملف الشخصي"
              aria-expanded={openProfile}
              aria-haspopup="true"
              onClick={() => setOpenProfile(!openProfile)}
            >
              <span className="app-header-avatar">
                {account?.avatar ? (
                  <img src={account.avatar} alt="" />
                ) : (
                  <span>{account?.name?.[0] || "م"}</span>
                )}
              </span>
            </button>
            {openProfile && (
              <div className="app-header-profile-menu" role="menu">
                <div className="app-header-profile-info">
                  <span className="app-header-profile-name">{account?.name || "المعلم"}</span>
                  <span className="app-header-profile-email">{account?.email || ""}</span>
                  <span className="app-header-profile-plan">{planLabel}</span>
                </div>
                <hr className="app-header-profile-divider" />
                <button className="app-header-profile-item" role="button" onClick={() => { setOpenProfile(false); onNavigate("account"); }}>
                  <Icon name="account" />
                  <span>الحساب</span>
                </button>
                <button className="app-header-profile-item" role="button" onClick={() => { setOpenProfile(false); onNavigate("account"); }}>
                  <Icon name="settings" />
                  <span>الإعدادات</span>
                </button>
                <button className="app-header-profile-item" role="button" onClick={() => { setOpenProfile(false); onNavigate("billing"); }}>
                  <Icon name="card" />
                  <span>الفواتير</span>
                </button>
                <hr className="app-header-profile-divider" />
                <button className="app-header-profile-item danger" role="button" onClick={onLogout}>
                  <Icon name="logout" />
                  <span>تسجيل الخروج</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}

/* ---- AppRail: TeachPad floating rail ---- */
type RailItem = {
  id: Destination;
  label: string;
  icon: string;
};

const RAIL_ITEMS: RailItem[] = [
  { id: "home", label: "الرئيسية", icon: "home" },
  { id: "tools", label: "أدوات الإنشاء", icon: "grid" },
  { id: "books", label: "كتبي", icon: "book" },
  { id: "resources", label: "آخر الأعمال", icon: "clock" },
  { id: "saved", label: "المحفوظات", icon: "star" },
  { id: "billing", label: "الفواتير", icon: "card" },
  { id: "account", label: "الإعدادات", icon: "settings" },
];

export function AppRail({
  page,
  onNavigate,
  busy = false,
}: {
  page: Destination;
  onNavigate: (dest: Destination) => void;
  busy?: boolean;
}) {
  const railRef = useRef<HTMLElement>(null);
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    if (!expanded) return;
    const measure = () => {
      // Label width measurement for potential future use
      RAIL_ITEMS.forEach((item) => {
        const el = document.getElementById(`rail-label-${item.id}`);
        if (el) el.scrollWidth;
      });
    };
    measure();
    const ro = new ResizeObserver(measure);
    RAIL_ITEMS.forEach((item) => {
      const el = document.getElementById(`rail-label-${item.id}`);
      if (el) ro.observe(el);
    });
    return () => ro.disconnect();
  }, [expanded]);

  const handleKeyDown = (e: React.KeyboardEvent, index: number) => {
    let newIndex = index;
    if (e.key === "ArrowDown") newIndex = (index + 1) % RAIL_ITEMS.length;
    else if (e.key === "ArrowUp") newIndex = (index - 1 + RAIL_ITEMS.length) % RAIL_ITEMS.length;
    else if (e.key === "Home") newIndex = 0;
    else if (e.key === "End") newIndex = RAIL_ITEMS.length - 1;
    else return;
    e.preventDefault();
    const btn = document.getElementById(`rail-btn-${RAIL_ITEMS[newIndex].id}`) as HTMLButtonElement;
    btn?.focus();
  };

  return (
    <aside
      ref={railRef}
      id="app-rail"
      className={`app-rail ${expanded ? "expanded" : ""} ${busy ? "busy" : ""}`}
      aria-label="التنقل الرئيسي"
      onMouseEnter={() => setExpanded(true)}
      onMouseLeave={() => setExpanded(false)}
      onFocus={() => setExpanded(true)}
      onBlur={(e) => {
        if (!railRef.current?.contains(e.relatedTarget as Node)) {
          setExpanded(false);
        }
      }}
    >
      <nav className="app-rail-nav" role="navigation">
        {RAIL_ITEMS.map((item, index) => (
          <button
            key={item.id}
            id={`rail-btn-${item.id}`}
            type="button"
            className={`app-rail-link ${page === item.id ? "active" : ""}`}
            aria-current={page === item.id ? "page" : undefined}
            aria-label={item.label}
            title={item.label}
            disabled={busy}
            onClick={() => onNavigate(item.id)}
            onKeyDown={(e) => handleKeyDown(e, index)}
            style={{ "--rail-index": index, "--rail-label-delay": `${28 + index * 8}ms` } as React.CSSProperties}
          >
            <span className="app-rail-glyph">
              <Icon name={item.icon as any} />
            </span>
            <span id={`rail-label-${item.id}`} className="app-rail-label">
              {item.label}
            </span>
          </button>
        ))}
      </nav>

      {/* Collapsed brand icon at bottom */}
      <div className="app-rail-brand" aria-hidden="true">
        <button className="app-rail-brand-btn" aria-label="منصة المعلم">
          <Icon name="brand" />
        </button>
      </div>
    </aside>
  );
}

/* ---- MobileBottomNav: TeachPad 5-item fixed bottom nav ---- */
const MOBILE_ITEMS: { id: Destination | "more"; label: string; icon: string }[] = [
  { id: "home", label: "الرئيسية", icon: "home" },
  { id: "tools", label: "الأدوات", icon: "grid" },
  { id: "books", label: "المناهج", icon: "book" },
  { id: "resources", label: "أعمالي", icon: "clock" },
  { id: "more", label: "المزيد", icon: "more" },
];

const MORE_ITEMS: Destination[] = ["saved", "account"];

export function MobileBottomNav({
  page,
  onNavigate,
  busy = false,
}: {
  page: Destination;
  onNavigate: (dest: Destination) => void;
  busy?: boolean;
}) {
  const [moreOpen, setMoreOpen] = useState(false);

  return (
    <>
      <nav className="app-mobile-nav" aria-label="التنقل على الجوال" role="navigation">
        {MOBILE_ITEMS.map((item) => (
          <button
            key={item.id}
            type="button"
            className={`app-mobile-tab ${page === item.id ? "active" : ""}`}
            aria-current={page === item.id ? "page" : undefined}
            disabled={busy}
            onClick={() => {
              if (item.id === "more") {
                setMoreOpen(true);
              } else {
                onNavigate(item.id);
              }
            }}
          >
            <span className="app-mobile-tab-glyph">
              <Icon name={item.icon as any} />
            </span>
            <span className="app-mobile-tab-label">{item.label}</span>
          </button>
        ))}
      </nav>

      {moreOpen && (
        <div className="app-mobile-more-backdrop" onClick={() => setMoreOpen(false)} aria-hidden="true" />
      )}

      {moreOpen && (
        <div className="app-mobile-more-sheet" role="dialog" aria-modal="true" aria-labelledby="more-sheet-title">
          <div className="app-mobile-more-handle" aria-hidden="true" />
          <h2 id="more-sheet-title" className="app-mobile-more-title">المزيد</h2>
          <div className="app-mobile-more-links">
            {MORE_ITEMS.map((id) => (
              <button
                key={id}
                type="button"
                className={`app-mobile-more-link ${page === id ? "active" : ""}`}
                aria-current={page === id ? "page" : undefined}
                onClick={() => { setMoreOpen(false); onNavigate(id); }}
              >
                <span className="app-mobile-more-glyph">
                  <Icon name={destinations[id][1] as any} />
                </span>
                <span>{destinations[id][0]}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </>
  );
}

/* ---- DashboardHome: TeachPad dashboard content ---- */
interface DashboardHomeProps {
  recentArtifacts: any[];
  currentBook?: { title: string; lesson?: string; unit?: string };
  trialRemaining: number;
  onCreateWorksheet: () => void;
  onCreateExam: () => void;
  onCreateLessonPlan: () => void;
  onViewBooks: () => void;
}

export function DashboardHome({
  recentArtifacts,
  currentBook,
  trialRemaining,
  onCreateWorksheet,
  onCreateExam,
  onCreateLessonPlan,
  onViewBooks,
}: DashboardHomeProps) {
  const hasRecent = recentArtifacts.length > 0;
  const hasBook = !!currentBook;

  const hour = new Date().getHours();
  const timeGreeting = hour < 12 ? "صباح الخير" : hour < 18 ? "مساء الخير" : "مساء الخير";

  return (
    <main className="app-main" id="app-main" role="main">
      {/* Greeting Section */}
      <section className="dashboard-greeting" aria-labelledby="greeting-title">
        <div className="dashboard-greeting-inner">
          <div className="dashboard-greeting-content">
            <div className="dashboard-greeting-mascot" aria-hidden="true">
              <div className="dashboard-mascot-glow" />
              <Icon name="spark" className="dashboard-mascot-icon" />
            </div>
            <h1 id="greeting-title" className="dashboard-greeting-title">
              {timeGreeting}، {currentBook ? "أستاذ" : "أستاذ"}
            </h1>
            <p className="dashboard-greeting-subtitle">
              ماذا تريد أن تحضّر لحصتك اليوم؟
            </p>
          </div>

          {/* Ask Bar / Main Action */}
          <div className="dashboard-ask-bar" role="search">
            <div className="dashboard-ask-bar-aura" aria-hidden="true">
              <div className="dashboard-ask-aura-layer blue" />
              <div className="dashboard-ask-aura-layer green" />
              <div className="dashboard-ask-aura-layer yellow" />
              <div className="dashboard-ask-aura-layer pink" />
            </div>
            <div className="dashboard-ask-bar-inner">
              <button
                type="button"
                className="dashboard-ask-bar-attach"
                aria-label="إرفاق صور أو ملفات"
              >
                <Icon name="paperclip" />
              </button>
              <div className="dashboard-ask-bar-input-wrapper">
                <input
                  type="text"
                  className="dashboard-ask-bar-input"
                  placeholder="اسأل إلِف، أو اختر أداة…"
                  aria-label="سؤالك أو طلبك"
                  readOnly
                  onClick={onCreateWorksheet}
                />
                <div className="dashboard-ask-bar-actions">
                  <button
                    type="button"
                    className="dashboard-ask-bar-voice"
                    aria-label="الإملاء الصوتي"
                    disabled
                  >
                    <Icon name="mic" />
                  </button>
                  <button
                    type="button"
                    className="dashboard-ask-bar-handsfree"
                    aria-label="بدون استخدام اليدين"
                    disabled
                  >
                    <Icon name="headphones" />
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Quick Access / Prompt Cards */}
          <div className="dashboard-prompt-cards" role="list" aria-label="أدوات سريعة">
            {[
              { label: "إنشاء ورقة عمل", icon: "worksheet", onClick: onCreateWorksheet, tone: "mint" },
              { label: "تحضير درس", icon: "plan", onClick: onCreateLessonPlan, tone: "violet" },
              { label: "الكتب والمناهج", icon: "book", onClick: onViewBooks, tone: "blue" },
              { label: "آخر الأعمال", icon: "clock", onClick: () => {}, tone: "cyan" },
            ].map((card) => (
              <button
                key={card.label}
                type="button"
                className={`dashboard-prompt-card accent-${card.tone}`}
                role="listitem"
                onClick={card.onClick}
              >
                <ToolVisual task={card.icon as any} size="md" />
                <span className="dashboard-prompt-card-label">{card.label}</span>
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Stats Grid */}
      <section className="dashboard-stats" aria-labelledby="stats-title">
        <h2 id="stats-title" className="sr-only">إحصائياتك</h2>
        <div className="dashboard-stats-grid">
          {[
            { label: "المستندات", value: recentArtifacts.length, icon: "worksheet", tone: "mint" },
            { label: "المحفوظات", value: 0, icon: "star", tone: "violet" },
            { label: "هذا الأسبوع", value: 0, icon: "clock", tone: "blue" },
            { label: "آخر نشاط", value: hasRecent ? "اليوم" : "—", icon: "activity", tone: "cyan" },
          ].map((stat) => (
            <article key={stat.label} className={`dashboard-stat-card accent-${stat.tone}`}>
              <div className="dashboard-stat-icon">
                <Icon name={stat.icon as any} />
              </div>
              <div className="dashboard-stat-content">
                <span className="dashboard-stat-value">{stat.value}</span>
                <span className="dashboard-stat-label">{stat.label}</span>
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* Quick Access Section */}
      <section className="dashboard-quick-access" aria-labelledby="quick-title">
        <div className="dashboard-quick-access-header">
          <h2 id="quick-title" className="dashboard-quick-access-title">الوصول السريع</h2>
          <button
            type="button"
            className="dashboard-quick-access-customize"
            onClick={() => {}}
            aria-label="تخصيص الوصول السريع"
          >
            تخصيص
            <Icon name="chevron" />
          </button>
        </div>
        <div className="dashboard-quick-access-grid">
          {[
            { label: "إنشاء ورقة عمل", desc: "ورقة عمل مرتبطة بالدرس مع إجابات", icon: "worksheet", tone: "mint", onClick: onCreateWorksheet },
            { label: "تحضير درس", desc: "خطة درس منظمة قابلة للتعديل", icon: "plan", tone: "violet", onClick: onCreateLessonPlan },
            { label: "إنشاء اختبار", desc: "اختبار بعلامات وتوزيع مخصص", icon: "checklist", tone: "indigo", onClick: onCreateExam },
            { label: "الكتب والمناهج", desc: "تصفح كتبك واختر درساً", icon: "book", tone: "blue", onClick: onViewBooks },
            { label: "آخر الأعمال", desc: "عدّل واطبع مواردك السابقة", icon: "clock", tone: "cyan", onClick: () => {} },
          ].map((item) => (
            <button
              key={item.label}
              type="button"
              className={`dashboard-quick-card accent-${item.tone}`}
              onClick={item.onClick}
            >
              <div className="dashboard-quick-card-icon">
                <Icon name={item.icon as any} />
              </div>
              <div className="dashboard-quick-card-content">
                <strong className="dashboard-quick-card-title">{item.label}</strong>
                <span className="dashboard-quick-card-desc">{item.desc}</span>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* Recent Generations */}
      <section className="dashboard-recent" aria-labelledby="recent-title">
        <div className="dashboard-recent-header">
          <h2 id="recent-title" className="dashboard-recent-title">آخر الأعمال</h2>
          <a href="/app#resources" className="dashboard-recent-view-all">
            عرض الكل
            <Icon name="chevron" />
          </a>
        </div>
        <div className="dashboard-recent-list">
          {hasRecent ? (
            recentArtifacts.slice(0, 5).map((artifact) => (
              <article key={artifact.id} className="dashboard-recent-row">
                <div className="dashboard-recent-icon">
                  <Icon name={artifact.type === "exam" ? "checklist" : artifact.type === "lesson_plan" ? "plan" : "worksheet"} />
                </div>
                <div className="dashboard-recent-content">
                  <strong className="dashboard-recent-title">{artifact.title || "بدون عنوان"}</strong>
                  <span className="dashboard-recent-meta">
                    {artifact.subject || ""} · {artifact.grade || ""} · {artifact.type === "exam" ? "اختبار" : artifact.type === "lesson_plan" ? "تحضير درس" : "ورقة عمل"}
                  </span>
                </div>
                <span className="dashboard-recent-status">{artifact.status || "جديد"}</span>
              </article>
            ))
          ) : (
            <div className="dashboard-recent-empty">
              <Icon name="file" className="dashboard-recent-empty-icon" />
              <p className="dashboard-recent-empty-text">لا توجد أعمال حديثة بعد</p>
              <button type="button" className="dashboard-recent-empty-cta" onClick={onCreateWorksheet}>
                أنشئ أول ورقة عمل
                <Icon name="arrow" />
              </button>
            </div>
          )}
        </div>
      </section>

      {/* Books Context */}
      {hasBook && (
        <section className="dashboard-books" aria-labelledby="books-title">
          <div className="dashboard-books-header">
            <h2 id="books-title" className="dashboard-books-title">كتابك الحالي</h2>
          </div>
          <div className="dashboard-books-card">
            <div className="dashboard-books-cover" aria-hidden="true">
              <span className="dashboard-books-grade">٧</span>
              <span className="dashboard-books-subject">{currentBook?.title || "الرياضيات"}</span>
            </div>
            <div className="dashboard-books-info">
              <span className="dashboard-books-unit">{currentBook?.unit || "الوحدة الأولى"}</span>
              <span className="dashboard-books-lesson">{currentBook?.lesson || "الدرس الأول"}</span>
            </div>
            <button type="button" className="dashboard-books-continue" onClick={onViewBooks}>
              واصل التحضير
              <Icon name="arrow" />
            </button>
          </div>
        </section>
      )}

      {/* Trial Allowance */}
      <div className="dashboard-trial">
        <span className="dashboard-trial-label">الخطة التجريبية</span>
        <div className="dashboard-trial-progress" role="progressbar" aria-valuenow={trialRemaining} aria-valuemin={0} aria-valuemax={10}>
          <div className="dashboard-trial-bar" style={{ width: `${Math.min(trialRemaining * 10, 100)}%` }} />
        </div>
        <span className="dashboard-trial-remaining">{trialRemaining} عملية إنشاء متبقية</span>
      </div>
    </main>
  );
}

/* The production shell uses the extracted dashboard DOM. Legacy exported pieces
 * above remain available to existing isolated previews only. */
export { ExtractedShell as AppShell } from "./extracted-app/Shell";
