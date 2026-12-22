import { existsSync } from "node:fs";
import { usageStore, usageConfig, type UsageConfig } from "../usage/store.ts";
import { subscriptionStore } from "../payments/store.ts";
import { FakePaymentAdapter } from "../payments/adapter.ts";
import { demoTeacherCatalog, demoTeacherId } from "./demo-catalog.ts";
import type { IncomingMessage, ServerResponse } from "node:http";
import { defaultProfileDb, migrateProfileDb, duration, InvalidProfile, localUsers, openProfileDb, readTeacherCatalog, vocationalFixture,
  type LocalUserId } from "./profile-db.ts";

const cookieName = "teacher_local_session";
const sessionToken = (req: { headers: IncomingMessage["headers"] }) =>
  /(?:^|;\s*)teacher_local_session=([a-f0-9]{64})(?:;|$)/.exec(req.headers.cookie ?? "")?.[1];
type RequestIdentity = Pick<IncomingMessage, "headers"> & { socket: { remoteAddress?: string } };

export function isLocal(req: RequestIdentity) {
  return /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(req.headers.host ?? "") &&
    ["127.0.0.1", "::ffff:127.0.0.1", "::1"].includes(req.socket.remoteAddress ?? "");
}
function isPrivateNetworkAddress(address = "") {
  const mappedIpv4 = address.startsWith("::ffff:") ? address.slice(7) : address;
  const octets = mappedIpv4.split(".").map(Number);
  if (octets.length === 4 && octets.every((octet) => Number.isInteger(octet) && octet >= 0 && octet <= 255)) {
    return octets[0] === 10 || octets[0] === 192 && octets[1] === 168 ||
      octets[0] === 172 && octets[1] >= 16 && octets[1] <= 31 ||
      octets[0] === 169 && octets[1] === 254;
  }
  const ipv6 = address.toLowerCase().split("%")[0];
  return ipv6.startsWith("fc") || ipv6.startsWith("fd") || /^fe[89ab]/.test(ipv6);
}
type Options = { dbPath?: string; allowSwitch?: boolean; allowDemo?: boolean; allowLocalLogin?:boolean; allowLanLogin?:boolean; usage?:UsageConfig; publicOrigin?:string };
/** An explicit HTTPS origin permits a TLS terminator on this machine; forwarded headers alone are never trusted. */
export function secureAccountRequest(req:Pick<IncomingMessage,"headers"|"socket">,publicOrigin=process.env.TEACHER_PUBLIC_ORIGIN) {
  if((req.socket as {encrypted?:boolean}).encrypted)return true;
  return !!publicOrigin&&new URL(publicOrigin).protocol==='https:'&&['127.0.0.1','::ffff:127.0.0.1','::1'].includes(req.socket.remoteAddress??'');
}
export const requestOrigin = (req:Pick<IncomingMessage,"headers"|"socket">,publicOrigin=process.env.TEACHER_PUBLIC_ORIGIN) =>
  publicOrigin&&secureAccountRequest(req,publicOrigin)?new URL(publicOrigin).origin:((req.socket as {encrypted?:boolean}).encrypted?'https://':'http://')+req.headers.host;

function catalogFor(userId: string, allowSwitch?: boolean, allowDemo?: boolean) {
  const tree = readTeacherCatalog();
  if (allowDemo && userId === demoTeacherId) return demoTeacherCatalog(tree).tree;
  return allowSwitch && userId === "local-teacher-3" ? vocationalFixture(tree).tree : tree;
}

async function readBody(req: IncomingMessage) {
  if (req.headers["content-type"]?.split(";")[0] !== "application/json") throw new InvalidProfile();
  let body = "";
  req.setEncoding("utf8");
  for await (const chunk of req) {
    body += chunk;
    if (Buffer.byteLength(body) > 32768) throw new InvalidProfile();
  }
  return JSON.parse(body) as unknown;
}

export function localIdentity({ dbPath = defaultProfileDb, allowSwitch, allowDemo, allowLocalLogin=process.env.NODE_ENV!=="production", allowLanLogin=false, usage=usageConfig(), publicOrigin=process.env.TEACHER_PUBLIC_ORIGIN }: Options = {}) {
  if(publicOrigin){const origin=new URL(publicOrigin);if(origin.protocol!=='https:'||origin.origin!==publicOrigin)throw Error('TEACHER_PUBLIC_ORIGIN must be a canonical HTTPS origin');}
  if(existsSync(dbPath))migrateProfileDb(dbPath);
  allowDemo = allowDemo && process.env.NODE_ENV !== "production";
  const matchesContext = (req: RequestIdentity, id: string) =>
    req.headers["x-teacher-context"] === undefined || req.headers["x-teacher-context"] === id;
  function authenticate(req: RequestIdentity) {
    const token = sessionToken(req);
    if (!token) return null;
    const db = openProfileDb(dbPath);
    try {
      const user = db.getCurrentUser(token);
      const profile = user && db.getCurrentTeacherProfile(user);
      if (!user || !profile || !matchesContext(req, user.id)) return null;
      return { id: user.id, ...(isLocal(req)?{local:true as const}:{}), school: profile.account.setup.school, teachingPairs: profile.account.setup.teachingPairs, activeScope: profile.activeScope,
        catalog: allowDemo && user.id === demoTeacherId ? catalogFor(user.id, allowSwitch, true) : allowSwitch && user.id === "local-teacher-3" ? catalogFor(user.id, true) : undefined };
    } finally {
      db.close();
    }
  }

  async function localHttp(req: IncomingMessage, res: ServerResponse, next: () => void) {
    const path = new URL(req.url ?? "/", "http://localhost").pathname;
    if (!path.startsWith("/api/local/")) return next();
    const send = (status: number, body: unknown) => {
      res.writeHead(status, { "Cache-Control": "no-store", "Content-Type": "application/json; charset=utf-8" });
      res.end(JSON.stringify(body));
    };

    const action = path.slice("/api/local/".length);
    const post = req.method === "POST";
    if (post && req.headers.origin !== requestOrigin(req,publicOrigin)) return send(403, { error: "invalid_origin" });
    if (!(action === "session" && (post || req.method === "GET")) &&
        !(req.method === "GET" && action === "usage") &&
        !(post && ["register", "simulate-plan", "logout", "profile", "active-scope", "checkout", "fake-payment", "cancel-subscription", "reconcile-cost"].includes(action)) &&
        !(post && action === "switch" && allowSwitch)) return send(404, { error: "not_found" });
    try {
      const body = post ? await readBody(req) : undefined;
      migrateProfileDb(dbPath);
      const db = openProfileDb(dbPath);
      try {
        const token = sessionToken(req);
        const user = db.getCurrentUser(token);
        if(post&&(action==='register'||action==='session')&&body&&typeof body==='object'&&'email' in body){
          if(process.env.NODE_ENV==='production'&&!secureAccountRequest(req,publicOrigin))return send(403,{error:'secure_connection_required'});
          const issued=await db.credentials(body,action==='register',token);
          res.setHeader('Set-Cookie',`${cookieName}=${issued}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${duration}${secureAccountRequest(req,publicOrigin)?'; Secure':''}`);
          return send(200,{ok:true});
        }
        if (post && action === "session" && user) return send(200, { ok: true });
        if (post && (action === "session" || action === "switch")) {
          const localLoginRequest = isLocal(req) || allowLanLogin && isPrivateNetworkAddress(req.socket.remoteAddress);
          if(!localLoginRequest||!allowLocalLogin||process.env.NODE_ENV==='production')return send(403,{error:"sign_in_required"});
          const id = action === "session" ? "local-teacher-1" : (body as { id?: unknown } | null)?.id;
          if (typeof id !== "string" || !Object.hasOwn(localUsers, id)) return send(400, { error: "invalid_profile" });
          const issued = db.signIn(id as LocalUserId, token);
          res.setHeader("Set-Cookie", `${cookieName}=${issued}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${duration}`);
          return send(200, { ok: true });
        }
        if (action === "logout") {
          db.signOut(token);
          res.setHeader("Set-Cookie", `${cookieName}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0`);
          return send(200, { ok: true });
        }
        if (!user || !matchesContext(req, user.id)) return send(401, { error: "sign_in_required" });
        if(['usage','simulate-plan','checkout','fake-payment','cancel-subscription'].includes(action)){
          const store=usageStore(dbPath,usage);
          const payments=subscriptionStore(dbPath,new FakePaymentAdapter());
          try {
            const fakeAllowed=!!allowSwitch&&isLocal(req)&&process.env.NODE_ENV!=='production';
            if(action==='simulate-plan'){
              if(!fakeAllowed)return send(404,{error:'not_found'});
              const event=(body as {eventId?:unknown})?.eventId;
              if(typeof event!=='string'||!/^[0-9a-f-]{36}$/i.test(event))return send(400,{error:'invalid_request'});
              // Fake payment never resets consumed usage or lifts the monthly cost ceiling.
              const until=new Date();until.setUTCMonth(until.getUTCMonth()+1);
              store.setPlan(user.id,event,{plan:'paid',status:'active',paidUntil:until.toISOString().slice(0,10)+'T23:59:59.999Z'});
            }
            if(action==='checkout'){
              if(!fakeAllowed)return send(404,{error:'not_found'});
              const input=body as {planId?:unknown;idempotencyKey?:unknown};
              if(typeof input?.planId!=='string'||typeof input.idempotencyKey!=='string')return send(400,{error:'invalid_request'});
              const origin=requestOrigin(req,publicOrigin);
              const checkout=await payments.checkout(user.id,input.planId,input.idempotencyKey,{successUrl:origin+'/?payment=fake',cancelUrl:origin+'/?payment=cancelled'});
              return send(200,{checkoutId:checkout.checkout_id,redirectUrl:checkout.redirectUrl});
            }
            if(action==='fake-payment'){
              if(!fakeAllowed)return send(404,{error:'not_found'});
              const input=body as {checkoutId?:unknown;eventId?:unknown;kind?:unknown};
              if(typeof input?.checkoutId!=='string'||typeof input.eventId!=='string'||!['payment_succeeded','payment_failed'].includes(String(input.kind)))return send(400,{error:'invalid_request'});
              const dbCheck=await payments.event({id:input.eventId,teacherId:user.id,checkoutId:input.checkoutId,kind:input.kind,occurredAt:new Date().toISOString()});
              return send(200,{ok:true,...dbCheck});
            }
            if(action==='cancel-subscription'){
              const subscription=payments.cancelAtPeriodEnd(user.id);
              return send(200,{ok:true,subscriptionStatus:subscription?.status,cancelAtPeriodEnd:!!subscription?.cancel_at_period_end});
            }
            if(action==='reconcile-cost'){
              if(!fakeAllowed)return send(404,{error:'not_found'});
              const input=body as {teacherId?:unknown;attemptId?:unknown;action?:unknown;actual?:unknown;operator?:unknown;note?:unknown};
              if(typeof input?.teacherId!=='string'||typeof input.attemptId!=='string'||!['confirm_cost','release_no_cost'].includes(String(input.action))||typeof input.operator!=='string'||typeof input.note!=='string')return send(400,{error:'invalid_request'});
              const result=payments.reconcile(input.teacherId,input.attemptId,input.action as 'confirm_cost'|'release_no_cost',Number(input.actual??0),input.operator,input.note);
              return send(200,{ok:true,...result});
            }
            return send(200,{...store.summary(user.id),canSimulatePayment:fakeAllowed,plans:payments.plans});
          } finally{store.close();payments.close();}
        }
        if (action === "session") return send(200, db.getCurrentTeacherProfile(user));
        if (action === "profile") return send(200, db.replaceProfile(user, body, catalogFor(user.id, allowSwitch, allowDemo)));
        const scope = db.selectScope(user, (body as { scope?: unknown } | null)?.scope);
        return send(200, { scope });
      } finally {
        db.close();
      }
    } catch (error) {
      return error instanceof InvalidProfile || error instanceof SyntaxError
        ? send(400, { error: "invalid_profile" }) : send(503, { error: "local_profiles_unavailable" });
    }
  }
  return { authenticate, localHttp };
}
