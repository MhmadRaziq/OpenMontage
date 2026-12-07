/* ============================================================
   Dashboard Concepts — Comparison / Index page
   /dev/dashboard-concepts
   ============================================================ */

import { useState } from "react";

const CONCEPTS = [
  {
    id: "أ",
    key: "dashboard-concept-a",
    name: "المفهوم أ — شريط الدقة",
    character: "سويسري · هادئ · كثيف عالياً · معماري · مهني",
    hero: "مركز قيادة المعلم المضغوط (≤164 بكسل)",
    rail: "شريط RTL 84 بكسل · مؤشر نشط نحيف · تمرير محدود",
    expansion: "لوح توسع 216 بكسل من اليمين · مساحة العمل لا تتحرك",
    goal: "الأكثر مهنية · الأقل ظهوراً كأنظمة الذكاء الاصطناعي",
  },
  {
    id: "ب",
    key: "dashboard-concept-b",
    name: "المفهوم ب — مكتب المعلم",
    character: "دافئ · تحريري · محوري للمعلم · مميز · بشري",
    hero: "سطح مكتب: الدرس الحالي · الإجراء التالي · المستندات الحديثة",
    rail: "شريط RTL 84 بكسل · أسطح علامات ورق · تسلسل هادئ",
    expansion: "لوح توسع 216 بكسل من اليمين · مساحة العمل لا تتحرك",
    goal: "الشخصية العلامة التجارية الأكثر تميزاً",
  },
  {
    id: "ج",
    key: "dashboard-concept-c",
    name: "المفهوم ج — مساحة التركيز",
    character: "بسيط · מבוסס أوامر · سريع · حديث · محوري للإنتاجية",
    hero: "سطح أوامر: عناصر مجمعة · متابعة الدرس",
    rail: "شريط RTL 84 بكسل · مؤشر نشط نحيف متحرك · الأكثر هدوءاً",
    expansion: "لوح توسع 216 بكسل من اليمين · مساحة العمل لا تتحرك",
    goal: "أسرع سير عمل يومي · أعلى كثافة",
  },
];

export function ConceptsIndex() {
  const [view, setView] = useState<"grid" | "list">("grid");

  return (
    <div className="concept-shell concepts-index" dir="rtl">
      <header className="concepts-index-header">
        <h1 className="concepts-index-title">مفاهيم لوحة المعلم — مقارنة التصاميم</h1>
        <p className="concepts-index-desc">
          ثلاثة مفاهيم مختلفة للشاشة الرئيسية للمعلم. يُفتح كل مفهوم في مسار تطويري مستقل.
        </p>
      </header>

      <div className="concepts-index-view-toggle">
        <button
          onClick={() => setView("grid")}
          className={`concept-btn ${view === "grid" ? "concept-btn-primary" : "concept-btn-secondary"} concepts-index-view-btn`}
        >
          عرض شبكي
        </button>
        <button
          onClick={() => setView("list")}
          className={`concept-btn ${view === "list" ? "concept-btn-primary" : "concept-btn-secondary"} concepts-index-view-btn`}
        >
          عرض قائمة
        </button>
      </div>

      {view === "grid" ? (
        <div className="concepts-index-grid">
          {CONCEPTS.map((c) => (
            <article key={c.id} className="concepts-index-card">
              <h3 className="concepts-index-card-name">{c.name}</h3>
              <p className="concepts-index-card-char">{c.character}</p>
              <dl className="concepts-index-card-spec">
                <dt>البطولة</dt>
                <dd>{c.hero}</dd>
                <dt>الشريط الجانبي</dt>
                <dd>{c.rail}</dd>
                <dt>لوح التوسع</dt>
                <dd>{c.expansion}</dd>
              </dl>
              <button
                onClick={() => {
                  window.location.href = `/dev/${c.key}`;
                }}
                className="concept-btn concept-btn-primary concepts-index-card-btn"
              >
                افتح المفهوم
              </button>
            </article>
          ))}
        </div>
      ) : (
        <div className="concepts-index-list">
          {CONCEPTS.map((c) => (
            <article key={c.id} className="concepts-index-card-list">
              <div className="concepts-index-card-id">{c.id}</div>
              <div className="concepts-index-card-list-body">
                <h3 className="concepts-index-card-name">{c.name}</h3>
                <p className="concepts-index-card-char">{c.character}</p>
              </div>
              <div className="concepts-index-card-list-goal">
                <p className="concepts-index-card-goal">{c.goal}</p>
                <button
                  onClick={() => {
                    window.location.href = `/dev/${c.key}`;
                  }}
                  className="concept-btn concept-btn-primary"
                >
                  افتح
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      <footer className="concepts-index-footer">
        <p className="concepts-index-footer-note">جميع المفاهيم تعتمد على:</p>
        <ul className="concepts-index-footer-list">
          <li>الشريط المستمر 84 بكسل (RTL)</li>
          <li>لوح توسع 216 بكسل من اليمين (لا يدفع المحتوى)</li>
          <li>React 19 + CSS مخصص فقط (لا تبعيات جديدة)</li>
          <li>الحساب في الأسفل — بدون بطاقة تجريبية في الشريط</li>
        </ul>
      </footer>
    </div>
  );
}
