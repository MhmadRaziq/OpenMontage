import assert from 'node:assert/strict';
import {test,type TestContext} from 'node:test';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {migrateProfileDb,seedProfiles} from '../server/local/profile-db.ts';
import {subscriptionStore} from '../server/payments/store.ts';
import {FakePaymentAdapter} from '../server/payments/adapter.ts';
import {usageStore,type UsageConfig} from '../server/usage/store.ts';
import {initialState} from '../src/lib/storage.ts';

const teacher='local-teacher-1',config:UsageConfig={trialLimit:2,monthlyLimit:3,costCeiling:5000000,overrideIds:[]};
function setup(t:TestContext){const dir=mkdtempSync(join(tmpdir(),'subscription-lifecycle-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));const path=join(dir,'profiles.sqlite3');migrateProfileDb(path);seedProfiles(path);return path;}
async function paidCheckout(store:ReturnType<typeof subscriptionStore>,key:string,kind:'payment_succeeded'|'payment_failed'='payment_succeeded'){
 const checkout=await store.checkout(teacher,'teacher-monthly',key,{successUrl:'http://localhost/?ok',cancelUrl:'http://localhost/?cancel'});
 return store.event({id:'event_'+key,teacherId:teacher,checkoutId:checkout.checkout_id,kind,occurredAt:new Date().toISOString()});
}
test('trial and active entitlements are shared by usage and subscription store',async t=>{
 const path=setup(t),pay=subscriptionStore(path,new FakePaymentAdapter()),usage=usageStore(path,config);t.after(()=>{pay.close();usage.close()});
 assert.equal(usage.summary(teacher).subscriptionStatus,'trial');assert.equal(usage.summary(teacher).canGenerate,true);
 await paidCheckout(pay,'activate01');assert.equal(pay.current(teacher)?.status,'active');assert.equal(usage.summary(teacher).plan,'paid');assert.equal(usage.summary(teacher).canGenerate,true);
});
test('failed payment transitions past_due to grace and then expires',async t=>{
 const path=setup(t),now={value:new Date('2026-12-06T00:00:00Z')},pay=subscriptionStore(path,new FakePaymentAdapter(),()=>now.value),usage=usageStore(path,config,()=>now.value);t.after(()=>{pay.close();usage.close()});
 await paidCheckout(pay,'activate02');const failed=await pay.checkout(teacher,'teacher-monthly','failure02',{successUrl:'http://localhost/',cancelUrl:'http://localhost/'});
 await pay.event({id:'event_failure02',teacherId:teacher,checkoutId:failed.checkout_id,kind:'payment_failed',occurredAt:now.value.toISOString()});
 assert.equal(usage.summary(teacher).subscriptionStatus,'grace');assert.equal(usage.summary(teacher).canGenerate,true);
 now.value=new Date('2026-12-14T00:00:00Z');assert.equal(usage.summary(teacher).status,'expired');assert.equal(usage.summary(teacher).canGenerate,false);
});
test('expiry and scheduled cancellation block new generation but retain saved documents',async t=>{
 const path=setup(t),now={value:new Date('2026-12-06T00:00:00Z')},pay=subscriptionStore(path,new FakePaymentAdapter(),()=>now.value),usage=usageStore(path,config,()=>now.value);t.after(()=>{pay.close();usage.close()});
 await paidCheckout(pay,'activate03');usage.begin(teacher,'saved-document','fp');usage.finish(teacher,'saved-document',initialState().artifacts[0]);
 pay.cancelAtPeriodEnd(teacher);assert.equal(usage.summary(teacher).canGenerate,true);now.value=new Date(+now.value+31*86400000);
 assert.equal(usage.summary(teacher).subscriptionStatus,'cancelled');assert.equal(usage.summary(teacher).canGenerate,false);assert.ok(usage.begin(teacher,'saved-document','fp'));
 assert.throws(()=>usage.begin(teacher,'new-after-expiry','fp'),/TEACHER_PLAN_EXPIRED/);
});
test('webhook retry is idempotent and only confirmed renewal resets quota',async t=>{
 const path=setup(t),now={value:new Date('2026-12-06T00:00:00Z')},pay=subscriptionStore(path,new FakePaymentAdapter(),()=>now.value),usage=usageStore(path,config,()=>now.value);t.after(()=>{pay.close();usage.close()});
 await paidCheckout(pay,'activate04');usage.begin(teacher,'used-one','fp');usage.finish(teacher,'used-one',initialState().artifacts[0]);assert.equal(usage.summary(teacher).remaining,29);
 now.value=new Date(+now.value+31*86400000);assert.equal(usage.summary(teacher).subscriptionStatus,'grace');assert.equal(usage.summary(teacher).remaining,29);
 const renewal=await pay.checkout(teacher,'teacher-monthly','renewal04',{successUrl:'http://localhost/',cancelUrl:'http://localhost/'});
 const event={id:'renew_event04',teacherId:teacher,checkoutId:renewal.checkout_id,kind:'payment_succeeded' as const,occurredAt:now.value.toISOString()};
 assert.equal((await pay.event(event)).duplicate,false);assert.equal(usage.summary(teacher).remaining,30);assert.equal((await pay.event(event)).duplicate,true);
 assert.equal((await pay.event({...event,id:'different_provider_retry'})).duplicate,true);assert.equal(usage.summary(teacher).remaining,30);
});
test('expired legacy teacher_plans row cannot authorize provider calls or cost reservations',async t=>{
 const path=setup(t),now={value:new Date('2026-12-06T00:00:00Z')},pay=subscriptionStore(path,new FakePaymentAdapter(),()=>now.value),usage=usageStore(path,config,()=>now.value);t.after(()=>{pay.close();usage.close()});
 await paidCheckout(pay,'activate05');pay.cancelAtPeriodEnd(teacher);now.value=new Date(+now.value+31*86400000);
 let calls=0;const generate=()=>{usage.begin(teacher,'blocked','fp');calls++;};
 assert.throws(generate,/TEACHER_PLAN_EXPIRED/);assert.equal(calls,0);
 assert.throws(()=>usage.reserve(teacher,'blocked','hold','terra',1),/TEACHER_PLAN_EXPIRED/);assert.equal(calls,0);
});
test('unknown cost holds reconcile idempotently and preserve measured cost',t=>{
 const path=setup(t),pay=subscriptionStore(path,new FakePaymentAdapter()),usage=usageStore(path,config);t.after(()=>{pay.close();usage.close()});
 usage.begin(teacher,'uncertain-cost','fp');usage.reserve(teacher,'uncertain-cost','attempt-cost','terra',50);usage.settle(teacher,'attempt-cost');
 assert.deepEqual(pay.reconcile(teacher,'attempt-cost','confirm_cost',40,'dev-admin','confirmed fake cost'),{duplicate:false});
 assert.deepEqual(pay.reconcile(teacher,'attempt-cost','confirm_cost',40,'dev-admin','confirmed fake cost'),{duplicate:true});assert.equal(usage.totals(teacher).terra,40);
});
