import {useEffect,useState} from 'react';
import {selectedContent,toggleContentUnit,type ContentUnit} from '../lib/content-selection';

type Props={
  units:ContentUnit[];
  selected:string[];
  change:(ids:string[])=>void;
  multiple?:boolean;
  compact?:boolean;
  /** localStorage key used to remember the last expanded unit per teacher/subject. */
  rememberKey?:string;
  /** Unit that should start expanded (last relevant unit for this teacher/subject). */
  initialUnitId?:string;
};

export function ContentPicker({units,selected,change,multiple=true,compact=false,rememberKey,initialUnitId}:Props){
 const [query,setQuery]=useState('');
 const [openUnits,setOpenUnits]=useState<string[]>(()=>{
   let remembered:string|undefined;
   if(rememberKey){try{remembered=localStorage.getItem(rememberKey)??undefined;}catch{remembered=undefined;}}
   const seed=[remembered,initialUnitId].filter((id): id is string => Boolean(id)&&units.some(u=>u.id===id));
   const unique=[...new Set(seed)];
   // A subject with a single unit never needs an "open unit" step.
   if(!unique.length&&units.length===1&&units[0]) unique.push(units[0].id);
   return unique;
 });
 const summary=selectedContent(units,selected);
 const searchable=(s:string)=>s.normalize('NFKC').toLocaleLowerCase('ar').replace(/\p{M}/gu,'');
 const filtered=units.map(u=>({...u,lessons:u.lessons.filter(l=>!query||searchable(l.title).includes(searchable(query))||searchable(u.title).includes(searchable(query)))})).filter(u=>u.lessons.length);

 // Selecting a lesson always reveals the unit that holds it.
 useEffect(()=>{
   const holding=units.filter(u=>u.lessons.some(l=>selected.includes(l.id))).map(u=>u.id);
   if(!holding.length)return;
   setOpenUnits(prev=>{
     const next=[...new Set([...prev,...holding])];
     return next.length===prev.length?prev:next;
   });
 },[selected]);

 const toggleOpen=(id:string,open:boolean)=>{
   setOpenUnits(prev=>open?[...new Set([...prev,id])]:prev.filter(entry=>entry!==id));
   if(open&&rememberKey){try{localStorage.setItem(rememberKey,id);}catch{/* storage unavailable */}}
 };

 return <section className="content-picker" aria-label="اختر المحتوى">
  {compact ? <div className="content-picker-bar">
   <p role="status" className="content-summary">تم اختيار {summary.unitIds.length===1?'وحدة واحدة':summary.unitIds.length===2?'وحدتين':summary.unitIds.length+' وحدات'} • {summary.lessonIds.length===1?'درس واحد':summary.lessonIds.length===2?'درسين':summary.lessonIds.length+' دروس'} • {summary.pages===undefined?'عدد الصفحات قيد التحديد':summary.pages+' صفحة'}</p>
   <div className="actions">
    {multiple&&<button type="button" onClick={()=>change(units.flatMap(u=>u.lessons.map(l=>l.id)))}>اختيار الكل</button>}
    <button type="button" onClick={()=>change([])}>مسح الاختيار</button></div>
  </div> : <>
   <div className="section-heading"><h3>اختر المحتوى</h3><div className="actions">
    {multiple&&<button type="button" onClick={()=>change(units.flatMap(u=>u.lessons.map(l=>l.id)))}>اختيار الكل</button>}
    <button type="button" onClick={()=>change([])}>مسح الاختيار</button></div></div>
   <p role="status" className="content-summary">تم اختيار {summary.unitIds.length===1?'وحدة واحدة':summary.unitIds.length===2?'وحدتين':summary.unitIds.length+' وحدات'} • {summary.lessonIds.length===1?'درس واحد':summary.lessonIds.length===2?'درسين':summary.lessonIds.length+' دروس'} • {summary.pages===undefined?'عدد الصفحات قيد التحديد':summary.pages+' صفحة'}</p>
  </>}
  {units.flatMap(u=>u.lessons).length>8&&<label>البحث في الدروس<input type="search" value={query} onChange={e=>setQuery(e.target.value)} placeholder="اسم الوحدة أو الدرس" /></label>}
  {filtered.map(unit=>{
    const original=units.find(u=>u.id===unit.id)!;
    const count=original.lessons.filter(l=>selected.includes(l.id)).length;
    const open=!compact||!!query||openUnits.includes(unit.id);
    return <details key={unit.id} open={open} className="content-unit"
      onToggle={event=>{
        const nextOpen=(event.currentTarget as HTMLDetailsElement).open;
        if(nextOpen===openUnits.includes(unit.id))return;
        toggleOpen(unit.id,nextOpen);
      }}>
      <summary>
        <span className="unit-summary-title">{unit.title} <small><bdi dir="ltr">{count} / {original.lessons.length}</bdi></small></span>
        {multiple&&<span className="unit-whole" onClick={event=>event.stopPropagation()}>
          <label className="check"><input type="checkbox" aria-label={'اختيار الوحدة كاملة: '+unit.title} checked={count===original.lessons.length&&count>0}
            ref={node=>{if(node)node.indeterminate=count>0&&count<original.lessons.length;}}
            onChange={()=>change(toggleContentUnit(selected,original))}/>الوحدة كاملة</label>
        </span>}
      </summary>
      <div className="content-lessons">{unit.lessons.map(lesson=><label className="check" key={lesson.id}><input type={multiple?'checkbox':'radio'} name={multiple?undefined:'content-lesson'} checked={selected.includes(lesson.id)}
        onChange={()=>change(multiple?(selected.includes(lesson.id)?selected.filter(id=>id!==lesson.id):[...selected,lesson.id]):[lesson.id])}/><span>{lesson.title}</span></label>)}</div>
    </details>;
  })}
  {!filtered.length&&<p>لا توجد دروس مطابقة</p>}
 </section>;
}
