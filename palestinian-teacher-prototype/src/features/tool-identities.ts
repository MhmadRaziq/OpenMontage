import type { Task } from "../types";

export type FutureTool = "presentation" | "notes" | "activity" | "writing";
export type Tool = Task | FutureTool;
export type Shortcut = Tool | "books";

export const cards = {
  worksheet: {
    title: "ورقة عمل",
    desc: "أنشئ تدريبات وأسئلة مرتبطة بالدرس",
    icon: "worksheet",
    tone: "mint",
    accent: "mint",
  },
  exam: {
    title: "اختبار",
    desc: "حدد الدروس وتوزيع العلامات",
    icon: "checklist",
    tone: "indigo",
    accent: "indigo",
  },
  lesson_plan: {
    title: "تحضير درس",
    desc: "جهز خطة منظمة للحصة",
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
