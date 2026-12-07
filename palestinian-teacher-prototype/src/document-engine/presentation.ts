/** Display-only cleanup: never mutates stored question text or marks. */
export const practicalPartTitles=['التحليل','الخوارزمية','مخطط سير العمليات'] as const;
export const questionOrdinals=['الأول','الثاني','الثالث','الرابع','الخامس','السادس','السابع','الثامن','التاسع','العاشر'];
export function displayPrompt(text:string,label?:string,marks?:number){
 let value=text.trim();
 if(label){const escaped=label.replace(/^[\s(]+|[)\s]+$/gu,'').replace(/[()\[\].*+?^${}|\\]/g,'\\$&');value=value.replace(new RegExp('^\\(?'+escaped+'\\s*[)）.:ـ-]\\s*','u'),'');}
 // Remove only explicit mark annotations matching this node's declared marks.
 if(marks!==undefined)value=value.replace(/[（(]\s*([0-9٠-٩]+)\s*علام(?:ة|ات|تان|تين)?\s*[)）]/gu,(match,digits:string)=>Number(digits.replace(/[٠-٩]/g,d=>String(d.charCodeAt(0)-1632)))===marks?'':match).trim();
 return value;
}
