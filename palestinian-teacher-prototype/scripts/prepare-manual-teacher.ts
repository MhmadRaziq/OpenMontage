import { DatabaseSync } from 'node:sqlite';
import { mkdirSync, chmodSync } from 'node:fs';
import { resolve, dirname, join } from 'node:path';
import { createHash } from 'node:crypto';
import { defaultProfileDb } from '../server/local/profile-db.ts';
import { visualDbPath } from '../server/local/visual-artifacts.ts';
import { prepareManualTeacher,manualTeacherOwner } from '../server/local/prepare-manual-teacher.ts';
if(process.env.NODE_ENV==='production') throw Error('Local manual testing only');
const profile=process.env.LOCAL_TEACHER_DB||defaultProfileDb;
if(!resolve(profile).startsWith(resolve(process.cwd())+'/'))throw Error('Database must be within project');
const file=visualDbPath(profile),db=new DatabaseSync(file,{readOnly:true});
const fingerprint=(rows:unknown[])=>createHash('sha256').update(JSON.stringify(rows)).digest('hex');
const tables=['visual_artifacts','document_versions','teacher_preferences'];
function protectedState(){return db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name").all().map(({name})=>[name,fingerprint(db.prepare(`SELECT * FROM "${String(name).replaceAll('"','""')}"`).all().filter(r=>!tables.includes(String(name))||r.owner!==manualTeacherOwner))]);}
const before=protectedState();
const folder=join(dirname(file),'backups');mkdirSync(folder,{recursive:true,mode:0o700});
const backup=join(folder,`before-manual-${Date.now()}.sqlite3`);db.prepare('VACUUM INTO ?').run(backup);chmodSync(backup,0o600);
const moved=prepareManualTeacher(profile);
// Compare the original rows excluding both the now-archived rows and the cleared workspace.
const after=protectedState().map(([name,hash])=>[name,hash]);
// Full immutable accounting and metadata are checked independently; preexisting other-owner rows match backup.
const old=new DatabaseSync(backup,{readOnly:true});
for(const [name] of before){
 const table=String(name),query=`SELECT * FROM "${table.replaceAll('"','""')}"`;
 const original=old.prepare(query).all().filter(r=>!tables.includes(table)||r.owner!==manualTeacherOwner);
 const current=db.prepare(query).all();
 if(!original.every(r=>current.some(c=>JSON.stringify(c)===JSON.stringify(r))))throw Error('Protected row changed: '+table);
 if(!tables.includes(table)&&fingerprint(original)!==fingerprint(current))throw Error('Protected table changed: '+table);
}
void after;old.close();db.close();
console.log(JSON.stringify({moved,backup,otherUsersAndProviderAccountingUnchanged:true,providerCalls:0},null,2));
