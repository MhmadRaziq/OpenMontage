export type TeacherUsage = {
  plan: 'free' | 'paid'; status: 'active' | 'expired' | 'quota_exhausted' | 'cost_limit';
  remaining: number; limit: number; used: number; pending: number;
  period: string; renewsAt: string; trialLimit: number; monthlyLimit: number;
  canGenerate: boolean; canSimulatePayment: boolean;
  betaOverride?: boolean;
  subscriptionStatus: 'trial'|'active'|'past_due'|'grace'|'expired'|'cancelled'; renewalDate: string|null;
  cancelAtPeriodEnd: boolean; planId: string|null;
  plans?: {id:string;label:string;priceMinor:number;currency:string;monthlyGenerations:number;periodDays:number}[];
};
export const usageMessages: Record<string,string> = {
  TEACHER_QUOTA_EXHAUSTED: 'استُنفد رصيد إنشاء المستندات. يمكنك فتح أعمالك السابقة أو ترقية خطتك.',
  TEACHER_COST_LIMIT: 'وصل حسابك إلى حد الاستخدام الشهري. يمكنك متابعة أعمالك السابقة أو تجديد خطتك.',
  TEACHER_PLAN_EXPIRED: 'انتهت صلاحية خطتك. جدّد الاشتراك لإنشاء مستندات جديدة.',
  TEACHER_ACCOUNT_INCOMPLETE: 'أكمل إعداد حسابك قبل إنشاء مستند جديد.',
};
export async function readTeacherUsage(send:typeof fetch):Promise<TeacherUsage> {
  const response=await send('/api/local/usage');
  if(!response.ok)throw Error('usage_unavailable');
  return response.json();
}
