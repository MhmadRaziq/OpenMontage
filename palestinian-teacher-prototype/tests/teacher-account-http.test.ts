import assert from 'node:assert/strict';
import {test} from 'node:test';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {Readable} from 'node:stream';
import type {IncomingMessage,ServerResponse} from 'node:http';
import {localIdentity,secureAccountRequest,requestOrigin} from '../server/local/session.ts';
import {generationIntentKey,readPendingGeneration,rememberPendingGeneration} from '../src/lib/usage-request.ts';
test('account HTTP: cookie security, CSRF, context isolation and disabled fake payments',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'account-http-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const identity=localIdentity({dbPath:join(dir,'profiles.sqlite3'),allowLocalLogin:false,allowSwitch:false});
 async function call(action:string,body?:unknown,cookie?:string,origin='https://teacher.test',context?:string){
  const req=Object.assign(Readable.from(body===undefined?[]:[JSON.stringify(body)]),{url:'/api/local/'+action,method:body===undefined?'GET':'POST',socket:{encrypted:true,remoteAddress:'192.0.2.2'},headers:{host:'teacher.test',origin,cookie,'content-type':'application/json','x-teacher-context':context}}) as unknown as IncomingMessage;
  let status=0,value:Record<string,any>={};const headers:Record<string,string>={};
  const res={setHeader(k:string,v:string){headers[k]=v;},writeHead(n:number){status=n;},end(v:string){value=JSON.parse(v);}} as unknown as ServerResponse;
  await identity.localHttp(req,res,()=>assert.fail('unhandled'));return {status,value,headers};
 }
 assert.equal((await call('register',{email:'teacher@example.test',password:'valid-password-123',name:'معلم'},undefined,'https://evil.test')).status,403);
 const registered=await call('register',{email:'teacher@example.test',password:'valid-password-123',name:'معلم'});assert.equal(registered.status,200);assert.match(registered.headers['Set-Cookie'],/HttpOnly; SameSite=Strict/);assert.match(registered.headers['Set-Cookie'],/; Secure$/);
 const cookie=registered.headers['Set-Cookie'].split(';')[0];
 const session=await call('session',undefined,cookie);assert.equal(session.value.account.email,'teacher@example.test');
 assert.equal((await call('usage',undefined,cookie,'https://teacher.test','forged-teacher')).status,401);
 assert.equal((await call('simulate-plan',{eventId:crypto.randomUUID()},cookie)).status,404);
 assert.equal((await call('session',{})).status,403);assert.equal((await call('session',{email:'teacher@example.test',password:'wrong-password-123'})).status,400);
 assert.equal((await call('logout',{},cookie)).status,200);assert.equal((await call('session',undefined,cookie)).status,401);
 const login=await call('session',{email:'teacher@example.test',password:'valid-password-123'});assert.equal(login.status,200);
 assert.equal((await call('session',undefined,login.headers['Set-Cookie'].split(';')[0])).value.account.id,session.value.account.id);
});
test('LAN local sign-in is opt-in and limited to private-network clients',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'account-lan-login-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
 async function call(allowLanLogin:boolean,remoteAddress:string){
  const identity=localIdentity({dbPath:join(dir,`${allowLanLogin}-${remoteAddress.replaceAll('.','_')}.sqlite3`),allowLocalLogin:true,allowLanLogin});
  const host='192.168.1.3:5174';
  const req=Object.assign(Readable.from(['{}']),{url:'/api/local/session',method:'POST',socket:{remoteAddress},headers:{host,origin:`http://${host}`,'content-type':'application/json'}}) as unknown as IncomingMessage;
  let status=0;const headers:Record<string,string>={};
  const res={setHeader(k:string,v:string){headers[k]=v;},writeHead(n:number){status=n;},end(){}} as unknown as ServerResponse;
  await identity.localHttp(req,res,()=>assert.fail('unhandled'));return {status,headers};
 }
 assert.equal((await call(false,'192.168.1.8')).status,403);
 const allowed=await call(true,'192.168.1.8');assert.equal(allowed.status,200);assert.match(allowed.headers['Set-Cookie'],/teacher_local_session=/);
 assert.equal((await call(true,'198.51.100.8')).status,403);
});
test('uncertain generation key survives refresh, remains owner scoped, and clears on known completion',t=>{
 const original=Object.getOwnPropertyDescriptor(globalThis,'localStorage');const values=new Map<string,string>();
 Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:(k:string)=>values.get(k)??null,setItem:(k:string,v:string)=>values.set(k,v),removeItem:(k:string)=>values.delete(k)}});
 t.after(()=>{if(original)Object.defineProperty(globalThis,'localStorage',original);else Reflect.deleteProperty(globalThis,'localStorage');});
 const pending={intent:'synthetic-settings',id:crypto.randomUUID()};rememberPendingGeneration('teacher-a',pending);
 assert.deepEqual(readPendingGeneration('teacher-a'),pending);assert.equal(readPendingGeneration('teacher-b'),null);
 rememberPendingGeneration('teacher-a',null);assert.equal(readPendingGeneration('teacher-a'),null);
 values.set(generationIntentKey('teacher-a'),'{broken');assert.equal(readPendingGeneration('teacher-a'),null);
});

test('HTTPS proxy configuration trusts only the local terminator, never forwarded headers alone',()=>{
 const local={headers:{host:'internal.test','x-forwarded-proto':'https'},socket:{remoteAddress:'127.0.0.1'}} as unknown as IncomingMessage;
 assert.equal(secureAccountRequest(local,'https://teachers.example.test'),true);
 assert.equal(requestOrigin(local,'https://teachers.example.test'),'https://teachers.example.test');
 assert.equal(secureAccountRequest(local,''),false);
 const remote={...local,socket:{remoteAddress:'192.0.2.2'}} as unknown as IncomingMessage;
 assert.equal(secureAccountRequest(remote,'https://teachers.example.test'),false);
});
