import { useEffect, useMemo, useState, type ReactNode } from "react";
import { LoaderCircle } from "lucide-react";
import { CurriculumSessionContext } from "./CurriculumSession";
import { Brand } from "./Brand";
import { Login } from "./Login";
import { OnboardingV1 } from "./OnboardingV1";
import { workspaceDestination, type AuthSession, type TeacherAccount, type TeacherAuth, type TeacherSetup } from "./model";
import "./auth.css";

const canSwitch = import.meta.env.DEV && import.meta.env.VITE_LOCAL_ACCOUNT_SWITCHER === "1";
const booksPath = /^\/(?:app\/)?books(?:\/|$)/;
const destinationKey = "teacher-login-destination";
const loginDestination = () => workspaceDestination(new URLSearchParams(location.search).get("next"));
const rememberedDestination = () => workspaceDestination(sessionStorage.getItem(destinationKey));
const loginPath = () => {
  const next = workspaceDestination(location.pathname + location.search);
  return next === "/app" ? "/login" : `/login?next=${encodeURIComponent(next)}`;
};

async function configureAuth() {
  if (import.meta.env.DEV && import.meta.env.VITE_AUTH_TEST_MODE === "1")
    return (await import("./fixture")).fixtureAuth;
  return (await import("./local")).localAuth;
}

export function AuthGate({ path, children }: {
  path: string;
  children: (account: TeacherAccount, save: (setup: TeacherSetup) => Promise<void>, logout: () => Promise<void>) => ReactNode;
}) {
  const [auth, setAuth] = useState<TeacherAuth | null>(null);
  const [account, setAccount] = useState<TeacherAccount | null>(null);
  const [waiting, setWaiting] = useState(true);
  const [problem, setProblem] = useState<"callback" | "profile" | "configuration" | null>(null);
  const callback = path === "/auth/callback";
  const [switchError, setSwitchError] = useState(false);

  const teacherId = account?.id;
  const activeScope = account?.activeScope;
  const curriculumVersion = account ? JSON.stringify([account.id, account.setup.teachingPairs]) : "";
  const curriculumSession = useMemo(() => auth && teacherId && curriculumVersion ? {
    teacherId, activeScope,
    saveActiveScope: auth.saveActiveScope && (async (scope: string) => {
      await auth.saveActiveScope!(scope);
      setAccount((current) => current?.id === teacherId ? { ...current, activeScope: scope } : current);
    }),
    request: async (url: RequestInfo | URL, init?: RequestInit) => {
      const headers = new Headers(init?.headers);
      new Headers(await auth.curriculumHeaders()).forEach((value, key) => headers.set(key, value));
      return fetch(url, { ...init, headers });
    },
  } : null, [auth, curriculumVersion, teacherId, activeScope]);

  useEffect(() => {
    let active = true;
    let unsubscribe: (() => void) | undefined;
    let currentId: string | undefined;
    let request = 0;

    async function resolveSession(client: TeacherAuth, session: AuthSession | null) {
      if (!active) return;
      const version = ++request;
      currentId = session?.id;
      if (!session) {
        setAccount(null);
        if (path !== "/login" && !callback) {
          location.replace(loginPath());
          return;
        }
        setWaiting(false);
        return;
      }
      setWaiting(true);
      try {
        const profile = await client.load(session);
        if (!active || version !== request) return;
        if (!profile.setup.completed && path !== "/onboarding" && !(import.meta.env.DEV && profile.provider === "local" && booksPath.test(path))) {
          location.replace("/onboarding");
        } else if (profile.setup.completed && (path === "/onboarding" || path === "/login" || callback)) {
          const next = path === "/login" ? loginDestination() : callback ? rememberedDestination() : "/app";
          sessionStorage.removeItem(destinationKey);
          location.replace(next);
        } else {
          setAccount(profile);
          setWaiting(false);
        }
      } catch {
        if (active && version === request) {
          setProblem("profile");
          setWaiting(false);
        }
      }
    }

    async function initialize() {
      try {
        const client = await configureAuth();
        if (!active) return;
        if (!client) {
          if (path !== "/login" && !callback) {
            location.replace(loginPath());
            return;
          }
          setProblem("configuration");
          setWaiting(false);
          return;
        }
        setAuth(client);
        if (callback) {
          const query = new URLSearchParams(location.search);
          const code = query.get("code");
          history.replaceState(null, "", path);
          try {
            if (!code || query.has("error")) throw new Error("OAuth callback missing code");
            await client.callback(code);
          } catch {
            if (active) setProblem("callback");
          }
        }
        const initialSession = await client.session();
        if (!active) return;
        const initialLoad = resolveSession(client, initialSession);
        unsubscribe = client.subscribe((session) => {
          if (session?.id === currentId) return;
          // Run SDK calls outside the auth event lock.
          setTimeout(() => void resolveSession(client, session), 0);
        });
        await initialLoad;
      } catch {
        if (!active) return;
        setProblem(callback ? "callback" : "profile");
        setWaiting(false);
      }
    }
    void initialize();
    return () => { active = false; unsubscribe?.(); };
  }, [path, callback]);

  if (waiting) return <main className="auth-page auth-centered"><div className="auth-status" role="status">
    <LoaderCircle className="auth-spin" size={29} /> جارٍ تجهيز حسابك...
  </div></main>;

  if ((path === "/login" || callback) && !account)
    return <Login auth={auth} problem={problem} onGoogle={async () => {
      sessionStorage.setItem(destinationKey, callback ? rememberedDestination() : loginDestination());
      await auth?.google();
    }} onLocal={auth?.localSignIn && (async () => {
      await auth.localSignIn!();
      location.replace(loginDestination());
    })} />;

  if (!account || !auth) return <main className="auth-page auth-centered"><section className="auth-status" role="alert">
    <Brand /><h1>تعذر تحميل حسابك</h1><button className="auth-primary" onClick={() => location.reload()}>إعادة المحاولة</button>
  </section></main>;

  async function save(setup: TeacherSetup) {
    const saved = await auth!.save(setup);
    setAccount((current) => current ? { ...current, ...(saved || { setup }) } : null);
  }
  async function logout() {
    await auth!.signOut();
    sessionStorage.removeItem(destinationKey);
    location.replace("/login");
  }
  return <CurriculumSessionContext.Provider value={curriculumSession}>
    {canSwitch && auth.switchAccount && <details className="local-account-switcher">
      <summary>DEV ONLY · {account.id}</summary>
      <div>{["local-teacher-1", "local-teacher-2", "local-teacher-3", "local-teacher-empty"].map((id) =>
        <button type="button" key={id} disabled={id === account.id} onClick={async () => {
          setSwitchError(false);
          setWaiting(true);
          try {
            await auth.switchAccount!(id);
            location.replace("/app/books");
          } catch {
            setWaiting(false);
            setSwitchError(true);
          }
        }}>{id}</button>)}
      {switchError && <p role="alert">تعذر تبديل الحساب المحلي.</p>}</div>
    </details>}
    {path === "/onboarding" ? <OnboardingV1 key={account.id} account={account} save={save} /> : children(account, save, logout)}
  </CurriculumSessionContext.Provider>;
}
