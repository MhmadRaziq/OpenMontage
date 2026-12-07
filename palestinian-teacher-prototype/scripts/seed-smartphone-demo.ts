import { DatabaseSync } from 'node:sqlite';
import { mkdirSync, existsSync, chmodSync } from 'node:fs';
import { dirname, resolve, join } from 'node:path';
import { createHash } from 'node:crypto';
import { migrateProfileDb, defaultProfileDb, openProfileDb } from '../server/local/profile-db.ts';
import { visualDbPath } from '../server/local/visual-artifacts.ts';
import { demoTeacherId } from '../server/local/demo-catalog.ts';
import { seedSmartphoneDemo } from '../server/local/seed-smartphone-demo.ts';
if(process.env.NODE_ENV==='production')throw Error('Development seed only');
const path=process.env.LOCAL_TEACHER_DB||defaultProfileDb;
if(!resolve(path).startsWith(resolve(process.cwd())+'/'))throw Error('Demo database must be inside the project');
function audit(file:string){
 const db=new DatabaseSync(file,{readOnly:true});
 try{
  const profile=db.prepare("SELECT name FROM sqlite_master WHERE name='teacher_profiles'").get()
   ? db.prepare('SELECT id FROM teacher_profiles WHERE user_id=?').get(demoTeacherId)?.id : undefined;
  const scopeIds=profile?db.prepare('SELECT id FROM teacher_teaching_scopes WHERE teacher_profile_id=?').all(profile).map(r=>r.id):[];
  const artifacts=db.prepare("SELECT name FROM sqlite_master WHERE name='visual_artifacts'").get()
   ? db.prepare('SELECT id FROM visual_artifacts WHERE owner=?').all(demoTeacherId).map(r=>r.id):[];
  return Object.fromEntries(db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'").all().map(({name})=>{
   const rows=db.prepare('SELECT * FROM "'+String(name).replaceAll('"','""')+'"').all().filter(r=>{
    if(name==='teacher_profiles')return r.user_id!==demoTeacherId;
    if(name==='teacher_teaching_scopes')return r.teacher_profile_id!==profile;
    if(name==='teacher_scope_subjects')return !scopeIds.includes(r.teaching_scope_id);
    if(name==='document_history_metadata')return !artifacts.includes(r.artifact_id);
    if('owner' in r)return r.owner!==demoTeacherId;
    return true;
   });
   const data=rows.map(r=>JSON.stringify(r)).sort().join('\n');
   return [String(name),createHash('sha256').update(data).digest('hex')];
  }));
 }finally{db.close();}
}
function backup(file:string){
 if(!existsSync(file))return;
 const folder=join(dirname(file),'backups');mkdirSync(folder,{recursive:true,mode:0o700});
 const target=join(folder,'smartphone-demo-'+Date.now()+'-'+file.split('/').at(-1));
 const db=new DatabaseSync(file);try{db.prepare('VACUUM INTO ?').run(target);}finally{db.close();}chmodSync(target,0o600);
}
backup(path);backup(visualDbPath(path));
migrateProfileDb(path);migrateProfileDb(visualDbPath(path));const before=[audit(path),audit(visualDbPath(path))];
const result=seedSmartphoneDemo(path);
const after=[audit(path),audit(visualDbPath(path))];
if(JSON.stringify(before)!==JSON.stringify(after))throw Error('Non-demo persistent state changed');
const db=openProfileDb(path);try{if(!db.getCurrentTeacherProfile({id:demoTeacherId})?.account.setup.completed)throw Error('Demo profile not persisted');}finally{db.close();}
console.log(JSON.stringify({...result,otherUserAndProviderStateUnchanged:true,backupsCreated:true,providerCalls:0},null,2));
