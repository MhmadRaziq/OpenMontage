import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Readable } from "node:stream";
import { test } from "node:test";
import { DatabaseSync } from "node:sqlite";
import { booksHttp } from "../server/curriculum/books.ts";
import { defaultLimits } from "../server/curriculum/visual-pilot.ts";
import { visualDbPath } from "../server/local/visual-artifacts.ts";
import { defaultOpenAIModels, openAIResponses } from "../server/openai-responses.ts";
import { syntheticConfig, syntheticGrounding, syntheticPack, syntheticWorksheet } from "./fixtures/synthetic-success.ts";

import { migrateProfileDb, seedProfiles } from "../server/local/profile-db.ts";
import { usageStore } from "../server/usage/store.ts";
import { subscriptionStore } from "../server/payments/store.ts";
import { FakePaymentAdapter } from "../server/payments/adapter.ts";
import { randomUUID } from "node:crypto";
import { GenerationError } from "../src/lib/generation-contract.ts";

test("account-controlled route: first preparation, cache reuse, quota, paid plan, failure and replay use only fake transport", async (t) => {
  const dir=mkdtempSync(join(tmpdir(),"account-generation-"));t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const profileDb=join(dir,"profiles.sqlite3");migrateProfileDb(profileDb);seedProfiles(profileDb);
  const ppm=join(dir,"blank.ppm"),image=join(dir,"blank.webp");
  writeFileSync(ppm,Buffer.concat([Buffer.from("P6\n64 64\n255\n"),Buffer.alloc(64*64*3,255)]));execFileSync("cwebp",["-quiet",ppm,"-o",image]);const bytes=readFileSync(image);
  let fakeCalls=0,fail=false;
  const adapter=openAIResponses("fixture",async(_url,init)=>{
    fakeCalls++;const body=JSON.parse(String(init?.body));
    if(fail)throw new GenerationError('synthetic_failure');
    const output=body.text.format.name==='lesson_grounding_pack'?syntheticPack():syntheticWorksheet();
    return Response.json({status:'completed',model:body.model,output_text:JSON.stringify(output),output:[],usage:{input_tokens:100,input_tokens_details:{cached_tokens:0},output_tokens:20}});
  },{path:visualDbPath(profileDb),limitMicroUsd:5_000_000});
  const options={usageControl:true,usageConfig:{trialLimit:2,monthlyLimit:4,costCeiling:5_000_000,overrideIds:[]},profileDb,
    visual:{cachedOpenAI:{models:defaultOpenAIModels,adapter},allowUnreviewed:true,authorizedExternalUse:true,limits:defaultLimits},
    renderPage:async(_pdf:string,page:number,folder:string)=>{const p=join(folder,`${page}.webp`);writeFileSync(p,bytes);return p;},
    resolveGrounding:()=>({grounding:syntheticGrounding(),pdf:'synthetic-unused.pdf'})};
  const payload={task:'worksheet',selection:{assignmentId:'official-375efc827963afb6f9',gradeId:'grade-08',subjectId:'science',semester:1,unitId:'unit-01',lessonId:'lesson-01-01'},config:syntheticConfig};
  async function post(token=randomUUID(),body:unknown=payload,origin='http://127.0.0.1'){
    const req=Object.assign(Readable.from([JSON.stringify(body)]),{url:'/api/grounding/generate',method:'POST',socket:{remoteAddress:'127.0.0.1'},headers:{host:'127.0.0.1',origin,'content-type':'application/json','x-generation-request-id':token}}) as unknown as IncomingMessage;
    let status=0,result:Record<string,unknown>={};const res={writeHead(code:number){status=code;},end(value:string){result=JSON.parse(value);}} as unknown as ServerResponse;
    await booksHttp(req,res,()=>assert.fail('unhandled'),async()=>({id:'local-teacher-1',local:true,teachingPairs:['grade-08/science']}),options);return {status,result};
  }
  const teacher='local-teacher-1',s=usageStore(profileDb,options.usageConfig);t.after(()=>s.close());
  const diagnosticsDb=new DatabaseSync(profileDb);t.after(()=>diagnosticsDb.close());
  const diagnostic=(requestId:string)=>diagnosticsDb.prepare('SELECT * FROM teacher_generation_diagnostics WHERE teacher_id=? AND request_id=?').get(teacher,requestId) as Record<string,unknown>|undefined;
  const payments=subscriptionStore(profileDb,new FakePaymentAdapter());t.after(()=>payments.close());
  assert.equal((await post(randomUUID(),payload,'https://evil.test')).status,403);assert.equal(fakeCalls,0);
  const firstId=randomUUID(),first=await post(firstId);assert.equal(first.status,200,JSON.stringify(first.result));assert.equal(fakeCalls,2);assert.equal(s.summary(teacher).used,1);const terra=s.totals(teacher).terra;assert.ok(terra>0);
  assert.deepEqual({outcome:diagnostic(firstId)?.outcome,terraCalls:diagnostic(firstId)?.terra_calls,lunaCalls:diagnostic(firstId)?.luna_calls,artifactId:diagnostic(firstId)?.artifact_id},
    {outcome:'succeeded',terraCalls:1,lunaCalls:1,artifactId:first.result.id});
  assert.deepEqual(await post(firstId),first);assert.equal(fakeCalls,2);assert.equal(s.summary(teacher).used,1);
  assert.equal((await post(firstId,{...payload,task:'exam'})).status,409);
  const cachedId=randomUUID(),cached=await post(cachedId);assert.equal(cached.status,200,JSON.stringify(cached.result));assert.equal(fakeCalls,3);assert.equal(s.totals(teacher).terra,terra);assert.equal(s.summary(teacher).remaining,0);
  assert.equal(diagnostic(cachedId)?.terra_calls,0);assert.equal(diagnostic(cachedId)?.terra_cost_micro_usd,0);assert.equal(diagnostic(cachedId)?.luna_calls,1);
  const blockedId=randomUUID(),blocked=await post(blockedId);assert.equal(blocked.result.error,'TEACHER_QUOTA_EXHAUSTED');assert.equal(fakeCalls,3);
  assert.equal(diagnostic(blockedId)?.failure_reason,'TEACHER_QUOTA_EXHAUSTED');assert.equal(diagnostic(blockedId)?.terra_calls,0);assert.equal(diagnostic(blockedId)?.luna_calls,0);
  const checkout=await payments.checkout(teacher,'teacher-monthly','route-paid-checkout',{successUrl:'http://localhost/?ok',cancelUrl:'http://localhost/?cancel'});
  await payments.event({id:'route-paid-event',teacherId:teacher,checkoutId:checkout.checkout_id,kind:'payment_succeeded',occurredAt:new Date().toISOString()});
  assert.equal(s.summary(teacher).remaining,payments.plans[0].monthlyGenerations);fail=true;const failedId=randomUUID(),failed=await post(failedId);assert.notEqual(failed.status,200);assert.equal(s.summary(teacher).used,0);const afterFailure=fakeCalls;
  assert.equal(diagnostic(failedId)?.outcome,'failed');assert.equal(diagnostic(failedId)?.failure_reason,'NETWORK_ERROR');
  assert.equal(diagnostic(failedId)?.user_message,'تعذر إنشاء المستند الآن. حاول مرة أخرى.');
  assert.equal(JSON.stringify(failed.result).match(/openai|gpt-|api.?key|luna|terra/iu),null);
  assert.equal((await post(failedId)).result.error,'REPLACEMENT_ID_REQUIRED');assert.equal(fakeCalls,afterFailure);fail=false;
  const ceiling=s.totals(teacher).terra+s.totals(teacher).luna;
  s.setPlan(teacher,'cost-ceiling',{plan:'paid',status:'active',paidUntil:'2099-01-01T00:00:00Z',costCeiling:ceiling});
  assert.equal((await post()).result.error,'TEACHER_COST_LIMIT');assert.equal(fakeCalls,afterFailure);
  // Previously completed trial requests still replay after the paid account is blocked.
  assert.deepEqual(await post(firstId),first);assert.equal(s.summary(teacher).used,0);
});
