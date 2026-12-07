import {DatabaseSync} from 'node:sqlite';
import {randomUUID} from 'node:crypto';
import {migrateProfileDb} from '../local/profile-db.ts';
import type {PaymentAdapter,PaymentPlan,PaymentEvent} from './adapter.ts';
import {resolveSubscription} from './lifecycle.ts';
export const paymentPlans=(env:Record<string,string|undefined>=process.env):PaymentPlan[]=>[
 {id:'teacher-monthly',label:'خطة المعلم الشهرية',priceMinor:Number(env.PLAN_TEACHER_PRICE_MINOR??1500),currency:env.PLAN_CURRENCY??'ILS',monthlyGenerations:Number(env.TEACHER_MONTHLY_GENERATIONS??30),periodDays:30},
 {id:'teacher-plus',label:'خطة المعلم بلس',priceMinor:Number(env.PLAN_PLUS_PRICE_MINOR??2500),currency:env.PLAN_CURRENCY??'ILS',monthlyGenerations:Number(env.TEACHER_PLUS_GENERATIONS??60),periodDays:30},
];
export function subscriptionStore(path:string,adapter:PaymentAdapter,clock=()=>new Date()){
 migrateProfileDb(path);const db=new DatabaseSync(path);db.exec('PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000');
 const tx=<T>(fn:()=>T):T=>{db.exec('BEGIN IMMEDIATE');try{const v=fn();db.exec('COMMIT');return v}catch(e){db.exec('ROLLBACK');throw e}};
 const shift=(value:string,days:number)=>new Date(Date.parse(value)+days*86400000).toISOString();
 const current=(teacher:string)=>resolveSubscription(db,teacher,clock());
 return {close:()=>db.close(),plans:paymentPlans(),current,
 async checkout(teacher:string,planId:string,key:string,urls:{successUrl:string;cancelUrl:string}){
  if(!/^[\w-]{8,160}$/.test(key))throw Error('invalid_idempotency_key');const plan=paymentPlans().find(p=>p.id===planId);if(!plan)throw Error('unknown_plan');
  let c:any=tx(()=>{const p=db.prepare('SELECT * FROM payment_checkouts WHERE teacher_id=? AND idempotency_key=?').get(teacher,key) as any;if(p){if(p.plan_id!==planId)throw Error('checkout_conflict');return p}const id=randomUUID();db.prepare("INSERT INTO payment_checkouts VALUES(?,?,?,?,'pending',NULL,?)").run(id,teacher,key,planId,clock().toISOString());return db.prepare('SELECT * FROM payment_checkouts WHERE checkout_id=?').get(id)});
  if(!c.provider_session){const made=await adapter.createCheckout({teacherId:teacher,plan,idempotencyKey:key,...urls});tx(()=>db.prepare("UPDATE payment_checkouts SET provider_session=?,state='open' WHERE checkout_id=? AND provider_session IS NULL").run(made.providerSessionId,c.checkout_id));c=db.prepare('SELECT * FROM payment_checkouts WHERE checkout_id=?').get(c.checkout_id)}return {...c,redirectUrl:urls.successUrl,fake:true};
 },
 async event(raw:unknown,signature?:string){const e:PaymentEvent=await adapter.verifyEvent(raw,signature);return tx(()=>{
  if(db.prepare('SELECT 1 FROM payment_events WHERE provider_event_id=?').get(e.id))return {duplicate:true};
  const c=db.prepare('SELECT * FROM payment_checkouts WHERE checkout_id=? AND teacher_id=?').get(e.checkoutId,e.teacherId) as any;if(!c)throw Error('checkout_not_found');
  if(c.state==='payment_succeeded')return {duplicate:true};
  const now=clock(),iso=now.toISOString();let s=current(e.teacherId),sid:string=s?.subscription_id??'';
  if(e.kind==='payment_succeeded'){
   const p=paymentPlans().find(x=>x.id===c.plan_id)!;
   let cycleStart=iso;
   if(s&&s.status==='active'&&Date.parse(s.period_end)>+now){cycleStart=s.period_end;const end=shift(s.period_end,p.periodDays);db.prepare('UPDATE subscription_records SET plan_id=?,period_start=?,period_end=?,cancel_at_period_end=0,updated_at=? WHERE subscription_id=?').run(p.id,cycleStart,end,iso,sid)}
   else{if(s)db.prepare("UPDATE subscription_records SET status='expired',updated_at=? WHERE subscription_id=?").run(iso,sid);sid=randomUUID();db.prepare("INSERT INTO subscription_records VALUES(?,?,?,'active',?,?,0,NULL,?)").run(sid,e.teacherId,p.id,cycleStart,shift(cycleStart,p.periodDays),iso)}
   // A confirmed payment alone advances the usage period and resets quota.
   db.prepare("UPDATE teacher_plans SET plan='paid',status='active',monthly_limit=?,paid_until=?,updated_at=? WHERE teacher_id=?").run(p.monthlyGenerations,shift(s?.period_end&&Date.parse(s.period_end)>+now?s.period_end:iso,p.periodDays),iso,e.teacherId);
  }
  if(e.kind==='payment_failed'&&s){db.prepare("UPDATE subscription_records SET status='past_due',updated_at=? WHERE subscription_id=?").run(iso,sid);db.prepare("UPDATE teacher_plans SET status='expired',updated_at=? WHERE teacher_id=?").run(iso,e.teacherId)}
  if(e.kind==='subscription_cancelled'&&s)db.prepare('UPDATE subscription_records SET cancel_at_period_end=1,updated_at=? WHERE subscription_id=?').run(iso,sid);
  db.prepare('INSERT INTO payment_events VALUES(?,?,?,?,?,?,?)').run(randomUUID(),e.id,e.teacherId,sid,e.kind,JSON.stringify(e),iso);db.prepare('UPDATE payment_checkouts SET state=? WHERE checkout_id=?').run(e.kind,c.checkout_id);return {duplicate:false,subscriptionId:sid};
 })},
 cancelAtPeriodEnd(teacher:string){return tx(()=>{const s=current(teacher);if(!s)throw Error('subscription_inactive');db.prepare('UPDATE subscription_records SET cancel_at_period_end=1,updated_at=? WHERE subscription_id=?').run(clock().toISOString(),s.subscription_id);return current(teacher)})},
 reconcile(teacher:string,attempt:string,action:'confirm_cost'|'release_no_cost',actual:number,operator:string,note:string){return tx(()=>{const existing=db.prepare('SELECT action,actual,operator,note FROM cost_hold_reconciliations WHERE teacher_id=? AND attempt_id=?').get(teacher,attempt) as any;if(existing){if(existing.action!==action||existing.actual!==(action==='confirm_cost'?actual:null)||existing.operator!==operator||existing.note!==note)throw Error('reconciliation_conflict');return {duplicate:true};}const hold=db.prepare("SELECT state,reserved FROM teacher_cost_usage WHERE teacher_id=? AND attempt_id=?").get(teacher,attempt) as any;if(!hold||hold.state!=='uncertain')throw Error('cost_hold_not_uncertain');if(action==='confirm_cost'&&(!Number.isSafeInteger(actual)||actual<0))throw Error('invalid_actual');db.prepare('INSERT INTO cost_hold_reconciliations VALUES(?,?,?,?,?,?,?,?)').run(randomUUID(),teacher,attempt,action,action==='confirm_cost'?actual:null,operator,note,clock().toISOString());db.prepare("UPDATE teacher_cost_usage SET state='settled',actual=? WHERE teacher_id=? AND attempt_id=?").run(action==='confirm_cost'?actual:0,teacher,attempt);return {duplicate:false};});}
 };
}
