import { emptySetup, type AuthSession, type TeacherAccount, type TeacherAuth } from "./model";

const sessionKey = "teacher-auth-fixture";
const listeners = new Set<(session: AuthSession | null) => void>();
const read = (): TeacherAccount | null => JSON.parse(localStorage.getItem(sessionKey) || "null");

function write(account: TeacherAccount) {
  localStorage.setItem(sessionKey, JSON.stringify(account));
  localStorage.setItem(`${sessionKey}:${account.id}`, JSON.stringify(account));
}

function signIn(id: string, provider: TeacherAccount["provider"]) {
  const account: TeacherAccount = JSON.parse(localStorage.getItem(`${sessionKey}:${id}`) || "null") ?? {
    id, provider, email: id, name: provider === "google" ? "محمد أحمد" : "", avatar: "", setup: emptySetup,
  };
  write(account);
  for (const listener of listeners) listener(account);
}

export const fixtureAuth: TeacherAuth = {
  async curriculumHeaders() {
    const account = read();
    if (!account) throw new Error("Missing test session");
    return { "x-local-teacher-fixture": encodeURIComponent(JSON.stringify({ id: account.id, teachingPairs: account.setup.teachingPairs })) };
  },
  async session() { return read(); },
  subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); },
  async google() { location.assign("/auth/callback?code=fixture-google"); },
  async callback(code) {
    if (code !== "fixture-google") throw new Error("Invalid fixture code");
    signIn("teacher@example.test", "google");
  },
  async sendCode() {},
  async verifyCode(email, code) {
    if (code !== "123456") throw new Error("Invalid fixture code");
    signIn(email, "email");
  },
  async load() {
    const account = read();
    if (!account) throw new Error("Fixture session missing");
    return account;
  },
  async save(setup) {
    const account = read();
    if (!account) throw new Error("Fixture session missing");
    write({ ...account, setup });
  },
  async signOut() {
    localStorage.removeItem(sessionKey);
    for (const listener of listeners) listener(null);
  },
};
