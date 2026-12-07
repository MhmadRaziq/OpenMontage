export type DocumentHeaderSettings={schoolName?:string;directorate?:string;title?:string;day?:string;date?:string;durationMinutes?:number;grade?:string;section?:string;semester?:string;academicYear?:string;instructions?:string;showEmblem?:boolean};
const textKeys=['schoolName','directorate','title','day','date','grade','section','semester','academicYear','instructions'] as const;
/** Subject, assessment type, marks and source fields are never accepted as header overrides. */
export function validateDocumentHeader(value:unknown):DocumentHeaderSettings|undefined{
 if(value===undefined)return;
 if(!value||typeof value!=='object'||Array.isArray(value))throw Error('invalid_document_header');
 const input=value as Record<string,unknown>,allowed=[...textKeys,'durationMinutes','showEmblem'];
 if(Object.keys(input).some(key=>!allowed.includes(key as never)))throw Error('invalid_document_header');
 for(const key of textKeys)if(input[key]!==undefined&&(typeof input[key]!=='string'||(input[key] as string).length>(key==='instructions'?16000:300)))throw Error('invalid_document_header');
 if(input.durationMinutes!==undefined&&(!Number.isInteger(input.durationMinutes)||Number(input.durationMinutes)<1||Number(input.durationMinutes)>300))throw Error('invalid_document_header');
 if(input.showEmblem!==undefined&&typeof input.showEmblem!=='boolean')throw Error('invalid_document_header');
 return {...input} as DocumentHeaderSettings;
}
