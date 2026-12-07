import type {Preference,PreferenceAction} from '../lib/teacher-preferences';
export async function readTeacherPreferences(send:typeof fetch):Promise<Preference[]>{
 const response=await send('/api/curriculum/preferences');if(!response.ok)throw Error('preferences_unavailable');return response.json();
}
export async function updateTeacherPreference(id:string,action:PreferenceAction,send:typeof fetch):Promise<Preference[]>{
 const response=await send('/api/curriculum/preferences',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id,action})});
 if(!response.ok)throw Error('preference_update_failed');return response.json();
}
