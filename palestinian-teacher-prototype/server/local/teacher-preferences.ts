import {DatabaseSync} from 'node:sqlite';
import {migrateProfileDb} from './profile-db.ts';
import {visualArtifactStore} from './visual-artifacts.ts';
import {canonical} from '../../src/lib/document-history.ts';
import {learnTeacherPreferences,controlPreference,type Preference,type PreferenceAction} from '../../src/lib/teacher-preferences.ts';

export function teacherPreferenceStore(path:string, options:{allowDemoExamples?:boolean}={}){
 function transaction<T>(run:(db:DatabaseSync)=>T){
  migrateProfileDb(path);const db=new DatabaseSync(path);
  try{db.exec('PRAGMA busy_timeout=3000; BEGIN IMMEDIATE');const result=run(db);db.exec('COMMIT');return result;}
  catch(error){db.exec('ROLLBACK');throw error;}finally{db.close();}
 }
 const rows=(db:DatabaseSync,owner:string)=>db.prepare('SELECT record FROM teacher_preferences WHERE owner=?').all(owner).map(row=>JSON.parse(String(row.record)) as Preference);
 function persist(db:DatabaseSync,owner:string,memory:Preference[]){
  for(const p of memory){
   if(p.scope.teacherId!==owner)throw Error('preference_owner_mismatch');
   db.prepare(`INSERT INTO teacher_preferences VALUES (?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET record=excluded.record,updated_at=excluded.updated_at WHERE teacher_preferences.owner=excluded.owner`)
    .run(p.id,owner,canonical(p.scope),p.key,JSON.stringify(p),new Date().toISOString());
  }
 }
 function sync(owner:string){
  const examples=visualArtifactStore(path).historyExamples(owner);
  return transaction(db=>{const previous=rows(db,owner);const demo=options.allowDemoExamples&&owner==='local-teacher-1';const real=examples.filter(e=>e.current?.generationMeta?.provider!=='offline-demo-seed');const memory=[...learnTeacherPreferences(owner,real,previous.filter(p=>!p.demoExample)),...(demo?learnTeacherPreferences(owner,examples.filter(e=>e.current?.generationMeta?.provider==='offline-demo-seed'),previous.filter(p=>p.demoExample),true).map(p=>({...p,demoExample:true})):[])];persist(db,owner,memory);return memory;});
 }
 return {
  sync,
  control(owner:string,id:string,action:PreferenceAction){
   sync(owner);
   return transaction(db=>{const memory=controlPreference(rows(db,owner),owner,id,action);persist(db,owner,memory);return memory;});
  },
 };
}
