/** Trusted operator CLI only. No teacher-controlled HTTP endpoint grants plans or overrides. */
import { usageStore } from '../server/usage/store.ts';
import { defaultProfileDb } from '../server/local/profile-db.ts';
const [teacher,event,plan,monthly,ceiling,paidUntil]=process.argv.slice(2);
if(!teacher||!event||!['free','paid'].includes(plan))throw Error('Usage: teacher-plan-admin.ts TEACHER EVENT_ID free|paid MONTHLY_LIMIT COST_CEILING_MICROUSD PAID_UNTIL_ISO');
const store=usageStore(process.env.LOCAL_TEACHER_DB??defaultProfileDb);
try{store.setPlan(teacher,event,{plan:plan as 'free'|'paid',status:'active',monthlyLimit:Number(monthly),costCeiling:Number(ceiling),paidUntil});console.log(JSON.stringify(store.summary(teacher)));}
finally{store.close();}
