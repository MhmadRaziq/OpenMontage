export type ContentLesson={id:string;title:string;pageStart?:number;pageEnd?:number};
export type ContentUnit={id:string;title:string;pageEnd?:number;lessons:ContentLesson[]};
export function selectedContent(units:ContentUnit[],ids:readonly string[]){
 const all=units.flatMap(u=>u.lessons.map(l=>({...l,unitId:u.id,unitEnd:u.pageEnd}))),known=new Set(all.map(l=>l.id));
 const lessons=all.filter(l=>ids.includes(l.id)),unitIds=[...new Set(lessons.map(l=>l.unitId))],pages=new Set<number>();let unknown=false;
 for(const lesson of lessons){
  const next=all.filter(l=>l.pageStart!==undefined&&l.pageStart!>lesson.pageStart!).sort((a,b)=>a.pageStart!-b.pageStart!)[0];
  const end=lesson.pageEnd??(next?Math.min(next.pageStart!-1,lesson.unitEnd??Infinity):lesson.unitEnd);
  if(!lesson.pageStart||!end||end<lesson.pageStart){unknown=true;continue;}
  for(let p=lesson.pageStart;p<=end;p++)pages.add(p);
 }
 return {lessonIds:lessons.map(l=>l.id),unitIds,pages:unknown?undefined:pages.size,invalidIds:ids.filter(id=>!known.has(id))};
}
export function toggleContentUnit(current:readonly string[],unit:ContentUnit){
 const ids=unit.lessons.map(l=>l.id),all=ids.every(id=>current.includes(id));
 return all?current.filter(id=>!ids.includes(id)):[...new Set([...current,...ids])];
}
