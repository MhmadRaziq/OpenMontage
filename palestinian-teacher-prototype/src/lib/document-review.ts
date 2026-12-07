import type {Artifact} from '../types.ts';
import {qualityFingerprint} from './generation-quality.ts';
export const reviewDecisions = {READY:'👍 جاهز كما هو',MINOR_EDIT:'✏️ يحتاج تعديل بسيط',MAJOR_EDIT:'🔴 يحتاج إعادة كبيرة'} as const;
export const questionFeedbackLabels = {SUITABLE:'صحيح ومناسب',TOO_EASY:'سهل جدًا',TOO_HARD:'صعب جدًا',UNCLEAR:'صياغة غير واضحة',OFF_LESSON:'غير مرتبط بالدرس',INCORRECT_ANSWER:'إجابة غير صحيحة',INAPPROPRIATE_MARKS:'العلامات غير مناسبة',REMOVE:'احذف السؤال'} as const;
export type ReviewInput={fingerprint:string;version:number;decision:keyof typeof reviewDecisions;questions:Record<string,keyof typeof questionFeedbackLabels>};
export type TeacherDocumentReview=ReviewInput & {id:string;artifactId:string;reviewerId:string;reviewType:'HUMAN';createdAt:string};
export const reviewFingerprint=qualityFingerprint;
export function validReview(input:ReviewInput,a:Artifact){
 return !!input&&input.fingerprint===reviewFingerprint(a)&&Number.isSafeInteger(input.version)&&input.version>0&&
 Object.hasOwn(reviewDecisions,input.decision)&&!!input.questions&&typeof input.questions==='object'&&!Array.isArray(input.questions)&&
 Object.entries(input.questions).every(([id,value])=>a.questions.some(q=>q.id===id)&&Object.hasOwn(questionFeedbackLabels,value));
}
