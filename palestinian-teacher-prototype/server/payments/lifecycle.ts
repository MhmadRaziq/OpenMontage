import type {DatabaseSync} from 'node:sqlite';

export type SubscriptionRecord={subscription_id:string;teacher_id:string;plan_id:string;status:'trial'|'active'|'past_due'|'grace'|'expired'|'cancelled';period_start:string;period_end:string;cancel_at_period_end:number;grace_until:string|null;updated_at:string};

/** Resolve time based lifecycle transitions inside the caller's database transaction. */
export function resolveSubscription(db:DatabaseSync,teacher:string,now:Date):SubscriptionRecord|null {
  const iso=now.toISOString();
  let s=db.prepare("SELECT * FROM subscription_records WHERE teacher_id=? AND status IN ('trial','active','past_due','grace') ORDER BY updated_at DESC LIMIT 1").get(teacher) as SubscriptionRecord|undefined;
  if(!s)return null;
  if(s.status==='trial'&&Date.parse(s.period_end)<=+now){db.prepare("UPDATE subscription_records SET status='expired',updated_at=? WHERE subscription_id=?").run(iso,s.subscription_id);return null;}
  if(s.status==='active'&&s.cancel_at_period_end&&Date.parse(s.period_end)<=+now){db.prepare("UPDATE subscription_records SET status='cancelled',updated_at=? WHERE subscription_id=?").run(iso,s.subscription_id);return null;}
  if(s.status==='active'&&Date.parse(s.period_end)<=+now){
    db.prepare("UPDATE subscription_records SET status='past_due',updated_at=? WHERE subscription_id=?").run(iso,s.subscription_id);
    s={...s,status:'past_due',updated_at:iso};
  }
  if(s.status==='past_due'){
    db.prepare("UPDATE subscription_records SET status='grace',grace_until=?,updated_at=? WHERE subscription_id=?").run(new Date(+now+7*86400000).toISOString(),iso,s.subscription_id);
    s={...s,status:'grace',grace_until:new Date(+now+7*86400000).toISOString(),updated_at:iso};
  }
  if(s.status==='grace'&&s.grace_until&&Date.parse(s.grace_until)<=+now){db.prepare("UPDATE subscription_records SET status='expired',updated_at=? WHERE subscription_id=?").run(iso,s.subscription_id);return null;}
  return s;
}

export function hasGenerationEntitlement(s:SubscriptionRecord|null):boolean{return !!s&&['trial','active','grace'].includes(s.status);}
