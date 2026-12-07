/** A pending intent survives refresh/re-login so an uncertain response is retried with the same server key. */
export type PendingGeneration = {intent:string;id:string};
export const generationIntentKey=(teacher:string)=>`teacher-pending-generation:${teacher}`;
export function readPendingGeneration(teacher:string):PendingGeneration|null {
  try{const v=JSON.parse(localStorage.getItem(generationIntentKey(teacher))??'null');
    return v&&typeof v.intent==='string'&&typeof v.id==='string'&&/^[0-9a-f-]{36}$/i.test(v.id)?v:null;
  }catch{return null;}
}
export function rememberPendingGeneration(teacher:string,value:PendingGeneration|null){
  try{if(value)localStorage.setItem(generationIntentKey(teacher),JSON.stringify(value));else localStorage.removeItem(generationIntentKey(teacher));}catch{/* Server accounting still deduplicates request keys when browser storage is unavailable. */}
}
