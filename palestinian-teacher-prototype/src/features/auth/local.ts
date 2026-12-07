import type { TeacherAccount, TeacherAuth, TeacherSetup } from "./model";

const changed = "teacher-local-session-change";
const announce = () => { try { localStorage.setItem(changed, String(Date.now())); } catch { /* The session cookie still works. */ } };
let expectedUser: string | undefined;

async function call(action: string, body?: object) {
  return fetch("/api/local/" + action, body === undefined ? undefined : {
    method: "POST", headers: { "Content-Type": "application/json", ...(expectedUser && { "X-Teacher-Context": expectedUser }) }, body: JSON.stringify(body),
  });
}

async function account() {
  const response = await call("session");
  if (response.status === 401) return null;
  if (!response.ok) throw Error("Local profile unavailable");
  const result = await response.json() as { account: TeacherAccount; activeScope: string | null };
  return { ...result.account, activeScope: result.activeScope };
}

async function update(action: string, input: object = {}) {
  const response = await call(action, input);
  if (!response.ok) throw Error("Local profile operation unavailable");
  return response;
}

export const localAuth: TeacherAuth = {
  async passwordSignIn(input,register){expectedUser=undefined;await update(register?'register':'session',input);announce();},
  async curriculumHeaders() { return expectedUser ? { "X-Teacher-Context": expectedUser } : new Headers(); },
  async session() {
    const current = await account();
    return current && { id: current.id, provider: current.provider };
  },
  subscribe(listener) {
    function observe(event: StorageEvent) {
      if (event.key !== changed) return;
      void account().then((current) => listener(current && { id: current.id, provider: current.provider }), () => listener(null));
    }
    addEventListener("storage", observe);
    return () => removeEventListener("storage", observe);
  },
  ...(import.meta.env.DEV ? { async localSignIn() { await update("session"); announce(); } } : {}),
  ...(import.meta.env.DEV && import.meta.env.VITE_LOCAL_ACCOUNT_SWITCHER === "1" ? {
    async switchAccount(id: string) { await update("switch", { id }); announce(); },
  } : {}),
  async saveActiveScope(scope) { await update("active-scope", { scope }); },
  async google() { throw Error("Local sign-in is enabled"); },
  async callback() { throw Error("Local sign-in is enabled"); },
  async sendCode() { throw Error("Local sign-in is enabled"); },
  async verifyCode() { throw Error("Local sign-in is enabled"); },
  async load(session) {
    const current = await account();
    if (!current || current.id !== session.id) throw Error("Local session changed");
    expectedUser = current.id;
    return current;
  },
  async save(setup) {
    const response = await update("profile", setup);
    const result = await response.json() as { account: { setup: TeacherSetup }; activeScope: string | null };
    return { setup: result.account.setup, activeScope: result.activeScope };
  },
  async signOut() { await update("logout"); expectedUser = undefined; announce(); },
};
