export const roleLabels = {
  school_teacher: "معلم/ة مدرسة",
  private_teacher: "معلم/ة خصوصي",
  school_admin: "إدارة مدرسة",
  other: "أخرى",
} as const;
export type Role = keyof typeof roleLabels;

export const firstResourcePaths = {
  worksheet: "/app/create/worksheet",
  exam: "/app/create/exam",
  lesson_plan: "/app/create/lesson-plan",
  books: "/app/books",
} as const;
export type FirstResource = keyof typeof firstResourcePaths;

export type TeacherSetup = {
  role: Role | null;
  school: string;
  step: number;
  completed: boolean;
  resource: FirstResource | null;
  teachingPairs: string[];
};

export type TeacherAccount = {
  id: string;
  email: string;
  name: string;
  avatar: string;
  provider: "google" | "email" | "local";
  setup: TeacherSetup;
  activeScope?: string | null;
};

export type AuthSession = { id: string; provider: TeacherAccount["provider"] };
export type TeacherAuth = {
  passwordSignIn?(input:{email:string;password:string;name?:string},register:boolean):Promise<void>;
  localSignIn?(): Promise<void>;
  switchAccount?(id: string): Promise<void>;
  saveActiveScope?(scope: string): Promise<void>;
  curriculumHeaders(): Promise<HeadersInit>;
  session(): Promise<AuthSession | null>;
  subscribe(onChange: (session: AuthSession | null) => void): () => void;
  google(): Promise<void>;
  callback(code: string): Promise<void>;
  sendCode(email: string): Promise<void>;
  verifyCode(email: string, code: string): Promise<void>;
  load(session: AuthSession): Promise<TeacherAccount>;
  save(setup: TeacherSetup): Promise<void | { setup: TeacherSetup; activeScope: string | null }>;
  signOut(): Promise<void>;
};

export const emptySetup: TeacherSetup = {
  role: null, school: "", step: 1, completed: false, resource: null, teachingPairs: [],
};

export function workspaceDestination(value: string | null): string {
  if (!value || value.startsWith("//") || value.includes("\\")) return "/app";
  const pathname = value.split("?")[0];
  return pathname === "/app" || /^\/(?:app\/)?books(?:\/[a-zA-Z0-9-]+)?$/.test(pathname) || Object.values(firstResourcePaths).some((path) => path === pathname)
    ? value
    : "/app";
}
