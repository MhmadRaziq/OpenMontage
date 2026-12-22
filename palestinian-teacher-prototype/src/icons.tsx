import {
  ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Atom, BookOpen, Bookmark,
  Calculator, CalendarDays, Check, ChevronDown, CircleCheck, ClipboardCheck, ClipboardList, Copy,
  CreditCard, Ellipsis, FileText, GraduationCap, History, House, Info,
  LayoutGrid, LogOut, Mic, Headphones, Paperclip, Minus, Moon, NotebookTabs, PencilLine, Plus,
  Presentation, Printer, Search, Settings, SlidersHorizontal, Sparkles, StickyNote,
  Sun, Trash2, UserRound, UsersRound,
} from "lucide-react";

export const iconGlyphs = {
  home: House, account: UserRound, book: BookOpen, arrow: ArrowLeft, back: ArrowRight,
  star: Bookmark, print: Printer, sheet: FileText, worksheet: ClipboardList, moon: Moon, brand: GraduationCap,
  spark: Sparkles, grid: LayoutGrid, clock: History, card: CreditCard, settings: Settings,
  more: Ellipsis, checklist: ClipboardCheck, plan: NotebookTabs, presentation: Presentation,
  calendar: CalendarDays,
  notes: StickyNote, activity: UsersRound, pencil: PencilLine, copy: Copy, sun: Sun,
  minus: Minus, plus: Plus, check: Check, valid: CircleCheck, info: Info,
  up: ArrowUp, down: ArrowDown, trash: Trash2, chevron: ChevronDown,
  math: Calculator, science: Atom, search: Search, adjust: SlidersHorizontal, logout: LogOut,
  paperclip: Paperclip, mic: Mic, headphones: Headphones, file: FileText,
} as const;
export type IconName = keyof typeof iconGlyphs;

export function Icon({ name, className }: { name: IconName; className?: string }) {
  const Glyph = iconGlyphs[name];
  return <Glyph size={22} strokeWidth={1.75} aria-hidden="true" focusable="false" className={className} />;
}
