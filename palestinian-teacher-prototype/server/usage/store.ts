import { DatabaseSync } from 'node:sqlite';
import { migrateProfileDb } from '../local/profile-db.ts';
import { GenerationError } from '../../src/lib/generation-contract.ts';
import type { Artifact } from '../../src/types.ts';
import type { TeacherUsage } from '../../src/data/teacher-usage.ts';
import {hasGenerationEntitlement,resolveSubscription} from '../payments/lifecycle.ts';
import {paymentPlans} from '../payments/store.ts';
export type UsageConfig = { trialLimit:number; monthlyLimit:number; costCeiling:number; overrideIds:string[]; betaOverrideEnabled?:boolean; betaQuotaOverrideIds?:string[] };
export type GenerationDiagnostic = {
  requestId:string; task:string; documentType?:string; startedAt:string;
  outcome:'succeeded'|'failed'; failureReason?:string; validationReason?:string;
  userMessage?:string; artifactId?:string;
};
export function usageConfig(env:Record<string,string|undefined>=process.env):UsageConfig {
  const number=(key:string,fallback:number,min:number,max=1_000_000_000)=>{
    const n=Number(env[key]??fallback);if(!Number.isSafeInteger(n)||n<min||n>max)throw Error('Invalid '+key);return n;
  };
  return { trialLimit:number('TEACHER_TRIAL_GENERATIONS',2,1,3),monthlyLimit:number('TEACHER_MONTHLY_GENERATIONS',30,1),
    costCeiling:number('TEACHER_MONTHLY_COST_MICROUSD',5_000_000,0),overrideIds:(env.TEACHER_USAGE_OVERRIDE_IDS??'').split(',').map(s=>s.trim()).filter(Boolean),
    betaOverrideEnabled:env.NODE_ENV!=='production'&&env.TEACHER_BETA_QUOTA_OVERRIDE_ENABLED==='true',
    betaQuotaOverrideIds:(env.TEACHER_BETA_QUOTA_OVERRIDE_IDS??'').split(',').map(s=>s.trim()).filter(Boolean) };
}
type Plan={plan:'free'|'paid';status:'active'|'expired';trial_limit:number;monthly_limit:number;cost_ceiling:number;paid_until:string|null};
export function usageStore(path:string,config=usageConfig(),clock=()=>new Date()) {
  migrateProfileDb(path);const db=new DatabaseSync(path);db.exec('PRAGMA busy_timeout=5000; PRAGMA foreign_keys=ON');
  function tx<T>(fn:()=>T):T{db.exec('BEGIN IMMEDIATE');try{const v=fn();db.exec('COMMIT');return v;}catch(e){db.exec('ROLLBACK');throw e;}}
  const period=()=>clock().toISOString().slice(0,7);
  const renewsAt=()=>new Date(Date.UTC(clock().getUTCFullYear(),clock().getUTCMonth()+1,1)).toISOString();
  function plan(id:string):Plan {
    if(!db.prepare('SELECT 1 FROM teacher_profiles WHERE user_id=?').get(id))throw new GenerationError('sign_in_required');
    db.prepare(`INSERT OR IGNORE INTO teacher_plans VALUES (?,'free','active',?,?,?,NULL,?)`).run(id,config.trialLimit,config.monthlyLimit,config.costCeiling,clock().toISOString());
    if(!db.prepare('SELECT 1 FROM subscription_records WHERE teacher_id=?').get(id)){
      const now=clock(),start=now.toISOString(),end=new Date(+now+30*86400000).toISOString();
      db.prepare("INSERT INTO subscription_records(subscription_id,teacher_id,plan_id,status,period_start,period_end,updated_at) VALUES (?,?,?,'trial',?,?,?)").run('trial_'+id,id,'trial',start,end,start);
    }
    resolveSubscription(db,id,clock());
    return db.prepare('SELECT * FROM teacher_plans WHERE teacher_id=?').get(id) as unknown as Plan;
  }
  function totals(id:string) {
    const rows=db.prepare(`SELECT kind,SUM(CASE WHEN state='settled' THEN actual ELSE reserved END) AS cost FROM teacher_cost_usage WHERE teacher_id=? AND period=? GROUP BY kind`).all(id,period());
    return {terra:Number(rows.find(r=>r.kind==='terra')?.cost??0),luna:Number(rows.find(r=>r.kind==='luna')?.cost??0)};
  }
  function isBetaQuotaOverride(id:string){return config.betaOverrideEnabled===true&&!!config.betaQuotaOverrideIds?.includes(id);}
  function summary(id:string):TeacherUsage {
    const p=plan(id);
    const live=resolveSubscription(db,id,clock());
    const sub=live??db.prepare("SELECT * FROM subscription_records WHERE teacher_id=? ORDER BY updated_at DESC LIMIT 1").get(id) as any;
    const paid=!!sub&&sub.plan_id!=='trial';
    const entitlementPlan=paymentPlans().find(item=>item.id===sub?.plan_id);
    // Trial is lifetime, including documents made before upgrading. It never resets on login/month rollover.
    const cycle=String(sub?.period_start??'');
    const count=db.prepare(`SELECT state,COUNT(*) AS count FROM teacher_document_usage WHERE teacher_id=? AND (state='pending' OR (state='succeeded' AND (?=0 OR quota_cycle=?))) GROUP BY state`).all(id,paid?1:0,cycle);
    const used=Number(count.find(r=>r.state==='succeeded')?.count??0),pending=Number(count.find(r=>r.state==='pending')?.count??0);
    const limit=paid?(entitlementPlan?.monthlyGenerations??p.monthly_limit):p.trial_limit;const costs=totals(id);
    const inactive=!hasGenerationEntitlement(live);
    const status=inactive?'expired':costs.terra+costs.luna>=p.cost_ceiling?'cost_limit':used+pending>=limit?'quota_exhausted':'active';
    return {plan:paid?'paid':'free',status,remaining:Math.max(0,limit-used-pending),limit,used,pending,period:period(),renewsAt:sub?.period_end??renewsAt(),trialLimit:p.trial_limit,monthlyLimit:entitlementPlan?.monthlyGenerations??p.monthly_limit,
      canGenerate:config.overrideIds.includes(id)||(!inactive&&(status==='active'||(status==='quota_exhausted'&&isBetaQuotaOverride(id)))),betaOverride:isBetaQuotaOverride(id),canSimulatePayment:false,
      subscriptionStatus:sub?.status??'expired', renewalDate:sub?.period_end??p.paid_until, cancelAtPeriodEnd:!!sub?.cancel_at_period_end, planId:sub?.plan_id??null};
  }
  function assertAllowed(id:string) {
    const s=summary(id);if(s.canGenerate)return;
    throw new GenerationError(s.status==='expired'?'TEACHER_PLAN_EXPIRED':s.status==='cost_limit'?'TEACHER_COST_LIMIT':'TEACHER_QUOTA_EXHAUSTED');
  }
  function assertEntitled(id:string){
    plan(id);
    if(config.overrideIds.includes(id)||hasGenerationEntitlement(resolveSubscription(db,id,clock())))return;
    throw new GenerationError('TEACHER_PLAN_EXPIRED');
  }
  return {close:()=>db.close(),summary,totals,
    begin(id:string,key:string,fingerprint:string){return tx(()=>{
      const prior=db.prepare('SELECT * FROM teacher_document_usage WHERE teacher_id=? AND request_id=?').get(id,key);
      if(prior){
        if(prior.fingerprint!==fingerprint)throw new GenerationError('GENERATION_REQUEST_ID_CONFLICT');
        if(prior.state==='succeeded')return JSON.parse(String(prior.artifact)) as Artifact;
        throw new GenerationError(prior.state==='pending'?'REQUEST_ALREADY_IN_PROGRESS':'REPLACEMENT_ID_REQUIRED');
      }
      assertAllowed(id);
      const p=plan(id);
      const subscription=resolveSubscription(db,id,clock());
      db.prepare("INSERT INTO teacher_document_usage(teacher_id,request_id,fingerprint,period,plan,state,artifact,created_at,quota_cycle) VALUES (?,?,?,?,?,'pending',NULL,?,?)").run(id,key,fingerprint,period(),p.plan,clock().toISOString(),subscription?.period_start??'');
      return null;
    });},
    releaseNoWork(id:string,key:string){return tx(()=>db.prepare("DELETE FROM teacher_document_usage WHERE teacher_id=? AND request_id=? AND state='pending' AND NOT EXISTS (SELECT 1 FROM teacher_cost_usage WHERE teacher_id=? AND request_id=?)").run(id,key,id,key).changes===1);},
    finish(id:string,key:string,artifact?:Artifact){return tx(()=>{
      const prior=db.prepare('SELECT state FROM teacher_document_usage WHERE teacher_id=? AND request_id=?').get(id,key);
      if(!prior)throw Error('missing_usage_request');
      if(prior.state!=='pending')return;
      db.prepare('UPDATE teacher_document_usage SET state=?,artifact=? WHERE teacher_id=? AND request_id=?').run(artifact?'succeeded':'failed',artifact?JSON.stringify(artifact):null,id,key);
    });},
    reserve(id:string,key:string,attempt:string,kind:'terra'|'luna',amount:number){tx(()=>{
      assertEntitled(id);
      if(!Number.isSafeInteger(amount)||amount<1)throw new GenerationError('PILOT_COST_ESTIMATE_UNAVAILABLE');
      const request=db.prepare("SELECT state FROM teacher_document_usage WHERE teacher_id=? AND request_id=?").get(id,key);
      if(request?.state!=='pending')throw new GenerationError('REPLACEMENT_ID_REQUIRED');
      if(db.prepare('SELECT 1 FROM teacher_cost_usage WHERE teacher_id=? AND attempt_id=?').get(id,attempt))throw new GenerationError('REQUEST_ALREADY_COMPLETED');
      const p=plan(id),t=totals(id);
      if(!config.overrideIds.includes(id)&&t.terra+t.luna+amount>p.cost_ceiling)throw new GenerationError('TEACHER_COST_LIMIT');
      db.prepare("INSERT INTO teacher_cost_usage VALUES (?,?,?,?,?,?,NULL,'reserved')").run(id,attempt,key,period(),kind,amount);
    });},
    settle(id:string,attempt:string,actual?:number){const exceeded=tx(()=>{
      const row=db.prepare('SELECT reserved,state FROM teacher_cost_usage WHERE teacher_id=? AND attempt_id=?').get(id,attempt);
      if(!row||row.state!=='reserved')return;
      if(actual!==undefined&&(!Number.isSafeInteger(actual)||actual<0))throw Error('invalid_actual_cost');
      // Unknown provider outcomes remain conservatively charged at the reservation, including process crashes.
      db.prepare('UPDATE teacher_cost_usage SET state=?,actual=? WHERE teacher_id=? AND attempt_id=?').run(actual===undefined?'uncertain':'settled',actual??null,id,attempt);
      return actual!==undefined&&actual>Number(row.reserved);
    });if(exceeded)throw new GenerationError('TEACHER_COST_LIMIT');},
    reserveProviderAttempt(id:string,input:{logicalRequestId:string;groundingAttemptId?:string;providerAttemptId:string;provider:'terra'|'luna';reservation:number}){tx(()=>{
      assertEntitled(id);
      if(!Number.isSafeInteger(input.reservation)||input.reservation<1)throw new GenerationError('PILOT_COST_ESTIMATE_UNAVAILABLE');
      const request=db.prepare("SELECT state FROM teacher_document_usage WHERE teacher_id=? AND request_id=?").get(id,input.logicalRequestId);
      if(request?.state!=='pending')throw new GenerationError('REPLACEMENT_ID_REQUIRED');
      if(db.prepare('SELECT 1 FROM teacher_cost_usage WHERE teacher_id=? AND attempt_id=?').get(id,input.providerAttemptId))throw new GenerationError('REQUEST_ALREADY_COMPLETED');
      const p=plan(id),t=totals(id);
      if(!config.overrideIds.includes(id)&&t.terra+t.luna+input.reservation>p.cost_ceiling)throw new GenerationError('TEACHER_COST_LIMIT');
      db.prepare("INSERT INTO teacher_cost_usage VALUES (?,?,?,?,?,?,NULL,'reserved')").run(id,input.providerAttemptId,input.logicalRequestId,period(),input.provider,input.reservation);
      db.prepare(`INSERT INTO provider_attempt_diagnostics(teacher_id,logical_request_id,grounding_attempt_id,provider_attempt_id,provider,status,
        reservation_micro_usd,actual_cost_micro_usd,response_persistence_status,started_at,completed_at,error_code)
        VALUES (?,?,?,?,?,'started',?,NULL,'pending',?,NULL,NULL)`)
        .run(id,input.logicalRequestId,input.groundingAttemptId??null,input.providerAttemptId,input.provider,input.reservation,clock().toISOString());
    });},
    finishProviderAttempt(id:string,attempt:string,input:{status:'completed'|'failed'|'uncertain';providerRequestId?:string;actualCost?:number;errorCode?:string}){tx(()=>{
      db.prepare(`UPDATE provider_attempt_diagnostics SET status=?,provider_request_id=COALESCE(?,provider_request_id),actual_cost_micro_usd=?,
        completed_at=?,error_code=? WHERE teacher_id=? AND provider_attempt_id=? AND status='started'`)
        .run(input.status,input.providerRequestId??null,input.actualCost??null,clock().toISOString(),input.errorCode??null,id,attempt);
    });},
    providerResponsePersistence(id:string,attempt:string,status:'persisted'|'failed'|'not_received'){tx(()=>{
      db.prepare('UPDATE provider_attempt_diagnostics SET response_persistence_status=? WHERE teacher_id=? AND provider_attempt_id=?')
        .run(status,id,attempt);
    });},
    startGroundingAttempt(id:string,input:{logicalRequestId:string;groundingAttemptId:string;lessonId:string;cacheKey:string}){tx(()=>{
      db.prepare(`INSERT INTO grounding_attempt_diagnostics(teacher_id,logical_request_id,grounding_attempt_id,lesson_id,cache_key,status,started_at,completed_at,error_code)
        VALUES (?,?,?,?,?,'started',?,NULL,NULL)`).run(id,input.logicalRequestId,input.groundingAttemptId,input.lessonId,input.cacheKey,clock().toISOString());
    });},
    finishGroundingAttempt(id:string,attempt:string,status:'completed'|'failed'|'uncertain',errorCode?:string){tx(()=>{
      db.prepare(`UPDATE grounding_attempt_diagnostics SET status=?,completed_at=?,error_code=? WHERE teacher_id=? AND grounding_attempt_id=? AND status='started'`)
        .run(status,clock().toISOString(),errorCode??null,id,attempt);
    });},
    recordDiagnostic(id:string,input:GenerationDiagnostic){tx(()=>{
      const calls=db.prepare(`SELECT kind,COUNT(*) AS calls,
        SUM(CASE WHEN state='settled' THEN COALESCE(actual,reserved) ELSE reserved END) AS cost
        FROM teacher_cost_usage WHERE teacher_id=? AND request_id=? GROUP BY kind`).all(id,input.requestId);
      const terra=calls.find(row=>row.kind==='terra'),luna=calls.find(row=>row.kind==='luna');
      db.prepare(`INSERT INTO teacher_generation_diagnostics(
        teacher_id,request_id,task,document_type,started_at,finished_at,outcome,terra_calls,luna_calls,
        terra_cost_micro_usd,luna_cost_micro_usd,failure_reason,validation_reason,user_message,artifact_id
      ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(teacher_id,request_id) DO UPDATE SET
        finished_at=excluded.finished_at,outcome=excluded.outcome,terra_calls=excluded.terra_calls,
        luna_calls=excluded.luna_calls,terra_cost_micro_usd=excluded.terra_cost_micro_usd,
        luna_cost_micro_usd=excluded.luna_cost_micro_usd,failure_reason=excluded.failure_reason,
        validation_reason=excluded.validation_reason,user_message=excluded.user_message,artifact_id=excluded.artifact_id`).run(
          id,input.requestId,input.task,input.documentType??null,input.startedAt,clock().toISOString(),input.outcome,
          Number(terra?.calls??0),Number(luna?.calls??0),Number(terra?.cost??0),Number(luna?.cost??0),
          input.failureReason??null,input.validationReason??null,input.userMessage??null,input.artifactId??null);
    });},
    setPlan(id:string,eventId:string,input:{plan:'free'|'paid';status:'active'|'expired';trialLimit?:number;monthlyLimit?:number;costCeiling?:number;paidUntil?:string}){tx(()=>{
      if(!eventId||eventId.length>160)throw Error('invalid_plan_event');
      const previous=db.prepare('SELECT teacher_id,details FROM teacher_plan_events WHERE event_id=?').get(eventId);
      const details=JSON.stringify(input);
      if(previous){if(previous.teacher_id!==id||previous.details!==details)throw Error('plan_event_conflict');return;}
      const p=plan(id),trial=input.trialLimit??p.trial_limit,monthly=input.monthlyLimit??p.monthly_limit,ceiling=input.costCeiling??p.cost_ceiling;
      if(!['free','paid'].includes(input.plan)||!['active','expired'].includes(input.status)||!Number.isInteger(trial)||trial<1||trial>3||!Number.isSafeInteger(monthly)||monthly<0||!Number.isSafeInteger(ceiling)||ceiling<0||
        (input.plan==='paid'&&(!input.paidUntil||!Number.isFinite(Date.parse(input.paidUntil)))))throw Error('invalid_plan');
      db.prepare('UPDATE teacher_plans SET plan=?,status=?,trial_limit=?,monthly_limit=?,cost_ceiling=?,paid_until=?,updated_at=? WHERE teacher_id=?').run(input.plan,input.status,trial,monthly,ceiling,input.plan==='paid'?new Date(input.paidUntil!).toISOString():null,clock().toISOString(),id);
      db.prepare('INSERT INTO teacher_plan_events VALUES (?,?,?,?)').run(eventId,id,details,clock().toISOString());
    });}
  };
}
