import { useCallback, useEffect, useState } from 'react';
import { useCurriculumSession } from './auth/CurriculumSession';
import { readTeacherUsage, type TeacherUsage } from '../data/teacher-usage';
export function useTeacherUsage(enabled:boolean) {
  const session=useCurriculumSession();
  const [usage,setUsage]=useState<TeacherUsage|null>(null),[error,setError]=useState(false);
  const refresh=useCallback(async()=>{
    if(!enabled||!session)return;
    try{const result=await readTeacherUsage(session.request);setUsage(result);setError(false);}
    catch{setError(true);setUsage(null);}
  },[enabled,session]);
  useEffect(()=>{void refresh();const focus=()=>void refresh();window.addEventListener('focus',focus);return()=>window.removeEventListener('focus',focus);},[refresh]);
  return {usage,error,refresh};
}
