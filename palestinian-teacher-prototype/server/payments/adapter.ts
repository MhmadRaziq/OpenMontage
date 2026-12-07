export type PaymentPlan={id:string;label:string;priceMinor:number;currency:string;monthlyGenerations:number;periodDays:number};
export type CheckoutInput={teacherId:string;plan:PaymentPlan;idempotencyKey:string;successUrl:string;cancelUrl:string};
export type CheckoutResult={providerSessionId:string;redirectUrl:string;fake:boolean};
export type PaymentEvent={id:string;teacherId:string;checkoutId:string;kind:'payment_succeeded'|'payment_failed'|'subscription_cancelled';occurredAt:string};
export interface PaymentAdapter {createCheckout(input:CheckoutInput):Promise<CheckoutResult>;verifyEvent(raw:unknown,signature?:string):Promise<PaymentEvent>}
export class FakePaymentAdapter implements PaymentAdapter {
 async createCheckout(input:CheckoutInput):Promise<CheckoutResult>{return {providerSessionId:`fake_${input.idempotencyKey}`,redirectUrl:input.successUrl,fake:true}}
 async verifyEvent(raw:unknown):Promise<PaymentEvent>{if(!raw||typeof raw!=='object')throw Error('invalid_payment_event');const e=raw as Record<string,unknown>;if(typeof e.id!=='string'||typeof e.teacherId!=='string'||typeof e.checkoutId!=='string'||typeof e.occurredAt!=='string'||!['payment_succeeded','payment_failed','subscription_cancelled'].includes(String(e.kind)))throw Error('invalid_payment_event');return e as unknown as PaymentEvent}
}
