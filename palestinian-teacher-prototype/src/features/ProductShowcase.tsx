import type { CSSProperties, ReactNode } from "react";
import { Bookmark, Calculator, Check, Clock3, FileText, Search, Sparkles, UsersRound } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { iconGlyphs } from "../icons";
import type { Task } from "../types";
import { marksPhrase } from "../document-engine/marks.ts";
import { DocumentVersions, PaperMetadata } from "./DocumentChrome";
import { cards, toolAccentStyle, type Tool } from "./tool-identities";
import type { ToolAccent } from "./tool-identities";

type FloatingToolIconProps = {
  icon: LucideIcon;
  accent: ToolAccent;
  tool?: Tool;
  size?: "sm" | "md" | "lg";
  rotation?: number;
  depth?: number;
};

export function FloatingToolIcon({ icon: Glyph, accent, tool, size = "md", rotation = 0, depth = 3 }: FloatingToolIconProps) {
  const style = {
    "--tile-angle": `${rotation}deg`,
    "--tile-depth": `${depth}px`,
    ...(tool && {
      ...toolAccentStyle(tool),
      "--tile-ink": "var(--tool-accent-ink)",
      "--tile-tint": "var(--tool-accent-soft)",
      "--tile-edge": "var(--tool-accent-border)",
      "--tile-start": "var(--theme-surface, var(--surface))",
    }),
  } as CSSProperties;
  return (
    <span aria-hidden="true" className={`dimensional-tile accent-${accent} tile-${size}`} style={style}>
      <Glyph strokeWidth={1.65} focusable="false" />
    </span>
  );
}

export function ToolVisual({ task, size = "md" }: { task: Task; size?: FloatingToolIconProps["size"] }) {
  const { icon, accent } = cards[task];
  return <FloatingToolIcon icon={iconGlyphs[icon]} accent={accent} tool={task} size={size} />;
}

export function SoftBackgroundBlob({ accent, className = "" }: { accent: ToolAccent; className?: string }) {
  return <span aria-hidden="true" className={`showcase-blob accent-${accent} ${className}`} />;
}

export function FloatingBadge({ children }: { children: ReactNode }) {
  return <span aria-hidden="true" className="showcase-badge"><Check size={15} />{children}</span>;
}

export function ProductMockupFrame({ title, children, tilt = false }: {
  title: string;
  children: ReactNode;
  tilt?: boolean;
}) {
  return (
    <div className={`mockup-frame ${tilt ? "mockup-tilt" : ""}`}>
      <div className="mockup-topbar">
        <span><span className="mockup-brand"><FileText /></span>{title}</span>
        <span className="mockup-dots"><i /><i /><i /></span>
      </div>
      {children}
    </div>
  );
}

const previewContent = {
  worksheet: {
    title: "كسور من سلة الزيتون",
    note: "في مثال تدريبي، ما ربع ١٢ ثمرة زيتون؟",
    badge: "نموذج الإجابة",
    support: "توزيع الأسئلة",
    rows: [["اختيار من متعدد", "٤"], ["صح أو خطأ", "٣"], ["أسئلة قصيرة", "٣"]],
  },
  exam: {
    title: "جمع بيانات من الصف",
    note: "جمع ثلاثة طلبة ٨ و٧ و٥ أوراق. احسب المجموع.",
    badge: marksPhrase(20),
    support: "توزيع العلامات",
    rows: [["اختيار من متعدد", "٥"], ["صح أو خطأ", "٥"], ["أسئلة قصيرة", "٤"], ["مسائل", "٦"]],
  },
  lesson_plan: {
    title: "الظل في ساحة المدرسة",
    note: "أن يسجّل الطالب موضع الظل ويصفه.",
    badge: "٤٥ دقيقة",
    support: "سير الحصة",
    rows: [["تمهيد", "٥ د"], ["نشاط رئيسي", "٢٠ د"], ["تطبيق ومراجعة", "٢٠ د"]],
  },
} satisfies Record<Task, { title: string; note: string; badge: string; support: string; rows: string[][] }>;

function MiniDocument({ task }: { task: Task }) {
  const preview = previewContent[task];
  const plan = task === "lesson_plan";
  return (
    <ProductMockupFrame title={cards[task].title} tilt>
      {plan ? <div className="mockup-plan-tab">خطة الحصة</div> : <DocumentVersions view={0} />}
      <div className="mockup-workspace">
        <article className="mockup-paper">
          <PaperMetadata />
          <strong className="mockup-title">{preview.title}</strong>
          <span className="mockup-meta">الصف السابع · {plan ? "العلوم والحياة" : "الرياضيات"}</span>
          <div className="mockup-question">
            <strong>{plan ? "الأهداف التعليمية" : "السؤال الأول"}</strong>
            <p>{preview.note}</p>
            {!plan && <bdi dir="ltr">{task === "exam" ? "8 + 7 + 5" : "12 ÷ 4"}</bdi>}
          </div>
          <div className="mockup-question">
            <strong>{plan ? "نشاط الحصة" : "السؤال الثاني"}</strong>
            <p>{plan ? "قارن ملاحظات الظل مع زميلك." : "بيّن طريقة الحل."}</p>
            <span className="mockup-rule" />
          </div>
        </article>
        <aside className="mockup-summary">
          <strong>{preview.support}</strong>
          <ul>{preview.rows.map(([label, value]) => <li key={label}><span>{label}</span><b>{value}</b></li>)}</ul>
        </aside>
      </div>
    </ProductMockupFrame>
  );
}

export function ProductShowcase({ task, format = "compact" }: { task: Task; format?: "compact" | "feature" }) {
  const accent = cards[task].accent;
  const Companion = task === "lesson_plan" ? Clock3 : Calculator;
  const Counterpoint = task === "lesson_plan" ? UsersRound : task === "exam" ? Check : FileText;
  return (
    <div aria-hidden="true" className={`product-showcase showcase-${task} showcase-${format} accent-${accent}`}>
      <SoftBackgroundBlob accent={accent} className="blob-main" />
      <SoftBackgroundBlob accent={task === "worksheet" ? "blue" : "violet"} className="blob-side" />
      <span className="showcase-orbit" />
      <div className="showcase-object"><MiniDocument task={task} /></div>
      <div className="float-main"><FloatingToolIcon icon={iconGlyphs[cards[task].icon]} accent={accent} tool={task} size="lg" rotation={-11} depth={6} /></div>
      <div className="float-side"><FloatingToolIcon icon={Companion} accent={task === "lesson_plan" ? "blue" : "violet"} size="md" rotation={12} /></div>
      <div className="float-back"><FloatingToolIcon icon={Counterpoint} accent={task === "exam" ? "mint" : "blue"} size="sm" rotation={9} depth={3} /></div>
      <FloatingBadge>{previewContent[task].badge}</FloatingBadge>
    </div>
  );
}

export function ToolCluster() {
  return <div className="tool-cluster" aria-hidden="true">
    <SoftBackgroundBlob accent="violet" className="blob-main" />
    <span className="cluster-orbit" />
    <FloatingToolIcon icon={iconGlyphs.plan} accent="violet" tool="lesson_plan" rotation={-15} />
    <FloatingToolIcon icon={iconGlyphs.worksheet} accent="mint" tool="worksheet" size="lg" rotation={-5} depth={5} />
    <FloatingToolIcon icon={iconGlyphs.checklist} accent="indigo" tool="exam" rotation={12} />
  </div>;
}

export function EmptyVisual({ kind }: { kind: "recent" | "saved" | "search" }) {
  const Glyph = kind === "recent" ? Clock3 : kind === "saved" ? Bookmark : Search;
  return <div className="empty-visual" aria-hidden="true">
    <FloatingToolIcon icon={FileText} accent="blue" size="sm" rotation={-18} />
    <FloatingToolIcon icon={Glyph} accent={kind === "saved" ? "violet" : "blue"} rotation={8} />
  </div>;
}

export function LoadingVisual({ task }: { task: Task }) {
  return <div className="loading-visual" aria-hidden="true">
    <SoftBackgroundBlob accent={cards[task].accent} className="blob-main" />
    <span className="loading-orbit" />
    <ToolVisual task={task} size="lg" />
    <span className="loading-spark"><FloatingToolIcon icon={Sparkles} accent="violet" size="sm" rotation={14} depth={2} /></span>
    <span className="loading-check"><FloatingToolIcon icon={Check} accent="mint" size="sm" rotation={-9} depth={2} /></span>
  </div>;
}
