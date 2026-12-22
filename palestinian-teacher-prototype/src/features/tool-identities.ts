import type { CSSProperties } from "react";
import type { Task } from "../types";

export type FutureTool = "presentation" | "notes" | "activity" | "writing";
export type Tool = Task | FutureTool;
export type Shortcut = Tool | "books";

const toolPalette = {
  worksheet: { base: "#047857", onDark: "#6EE7B7" },
  exam: { base: "#7C3AED", onDark: "#C4B5FD" },
  lesson_plan: { base: "#1D4ED8", onDark: "#93C5FD" },
  notes: { base: "#BE185D", onDark: "#F9A8D4" },
  activity: { base: "#0E7490", onDark: "#67E8F9" },
  writing: { base: "#B45309", onDark: "#FCD34D" },
  presentation: { base: "#C2410C", onDark: "#FDBA74" },
} as const satisfies Record<Tool, { base: string; onDark: string }>;

export function toolAccentStyle(tool: Tool): CSSProperties {
  const { base, onDark } = toolPalette[tool];

  return {
    "--tool-accent": base,
    "--tool-accent-ink": `light-dark(${base}, ${onDark})`,
    "--tool-accent-soft": "color-mix(in srgb, var(--tool-accent-ink) 12%, var(--theme-surface, var(--surface)))",
    "--tool-accent-border": "color-mix(in srgb, var(--tool-accent-ink) 30%, var(--teachpad-cardBorder, var(--border)))",
  } as CSSProperties;
}

export const cards = {
  worksheet: {
    title: "ورقة عمل",
    desc: "أنشئ تدريبات من الدرس المختار",
    icon: "worksheet",
    tone: "mint",
    accent: "mint",
  },
  exam: {
    title: "اختبار",
    desc: "اختر نوع الاختبار ووزّع العلامات",
    icon: "checklist",
    tone: "indigo",
    accent: "indigo",
  },
  lesson_plan: {
    title: "تحضير درس",
    desc: "حدّد نتاجات التعلّم وخطوات الحصة",
    icon: "plan",
    tone: "violet",
    accent: "violet",
  },
  presentation: {
    title: "عرض تقديمي",
    desc: "رتب أفكار الدرس في شرائح",
    icon: "presentation",
    tone: "rose",
    accent: "rose",
  },
  notes: {
    title: "ملاحظات",
    desc: "لخص الدرس في نقاط للمراجعة",
    icon: "notes",
    tone: "violet",
    accent: "violet",
  },
  activity: {
    title: "نشاط صفي",
    desc: "خطط لنشاط فردي أو جماعي",
    icon: "activity",
    tone: "cyan",
    accent: "cyan",
  },
  writing: {
    title: "مساعد الكتابة",
    desc: "جهز رسائل وملاحظات مدرسية",
    icon: "pencil",
    tone: "sand",
    accent: "amber",
  },
  books: {
    title: "الكتب والمناهج",
    desc: "تصفح كتبك واختر درساً",
    icon: "book",
    tone: "blue",
    accent: "blue",
  },
} as const;
export type ToolAccent = (typeof cards)[Shortcut]["accent"];
