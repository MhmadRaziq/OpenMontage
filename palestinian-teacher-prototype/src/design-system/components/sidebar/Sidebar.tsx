import { Icon, type IconName } from "../../../icons";

export type SidebarVariant = "expanded" | "compact";

export interface SidebarProps {
  variant?: SidebarVariant;
  "aria-label"?: string;
  "data-testid"?: string;
  className?: string;
}

export function Sidebar({ variant = "expanded", "aria-label": ariaLabel, "data-testid": testId, className }: SidebarProps) {
  const isExpanded = variant === "expanded";

  function NavLinks() {
    const navItems = [
      { id: "home", label: "الرئيسية", icon: "home" },
      { id: "books", label: "كتبي", icon: "book" },
      { id: "tools", label: "أدوات الإنشاء", icon: "grid" },
      { id: "recent", label: "آخر الأعمال", icon: "clock" },
      { id: "saved", label: "المحفوظات", icon: "star" },
      { id: "account", label: "الإعدادات", icon: "settings" },
    ];

    return (
      <nav className="sidebar-nav">
        {navItems.map((item) => (
          <button
            key={item.id}
            className="sidebar-nav-item"
            aria-current={undefined}
            onClick={() => {}}
          >
            <span className="nav-glyph w-4 h-4">
              <Icon name={item.icon as IconName} />
            </span>
            <span className="nav-label">{item.label}</span>
          </button>
        ))}
      </nav>
    );
  }

  function BrandSection() {
    return (
      <div className="sidebar-brand">
        <button className="sidebar-brand-btn" aria-label="منصة المعلم">
          <Icon name="brand" className="w-5 h-5" />
          <span className="sr-only">منصة المعلم</span>
        </button>
      </div>
    );
  }

  function BrandIcon() {
    return (
      <button className="sidebar-brand-btn" aria-label="منصة المعلم">
        <Icon name="brand" className="w-5 h-5" />
      </button>
    );
  }

  function CompactSidebar() {
    return (
      <div className="sidebar-compact">
        <BrandIcon />
        <NavLinks />
      </div>
    );
  }

  function ExpandedSidebar() {
    return (
      <div className="sidebar-expanded">
        <BrandSection />
        <NavLinks />
        <TrialSection />
        <FooterSection />
      </div>
    );
  }

  function TrialSection() {
    return (
      <div className="sidebar-trial-compact">
        <span className="trial-compact-label">⋙ 9 متبقي</span>
      </div>
    );
  }

  function FooterSection() {
    return (
      <div className="sidebar-footer">
        <span className="footer-text">مرحباً، المعلم</span>
        <button className="footer-settings" aria-label="الإعدادات">⚙️</button>
        <span className="footer-trial">خطة تجريبية</span>
      </div>
    );
  }

  return (
    <aside
      className={`sidebar sidebar-${variant} ${className || ""}`}
      aria-label={ariaLabel}
      data-testid={testId}
      role="navigation"
    >
      {isExpanded ? <ExpandedSidebar /> : <CompactSidebar />}
    </aside>
  );
}
