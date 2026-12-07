import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { migrateProfileDb,seedProfiles,openProfileDb } from '../server/local/profile-db.ts';
import { seedSmartphoneDemo } from '../server/local/seed-smartphone-demo.ts';
import { prepareManualTeacher,manualTeacherArchive } from '../server/local/prepare-manual-teacher.ts';
import { visualArtifactStore,visualDbPath } from '../server/local/visual-artifacts.ts';
import { teacherPreferenceStore } from '../server/local/teacher-preferences.ts';
import { readState,saveState,initialState,STORAGE_KEY } from '../src/lib/storage.ts';

test('manual workspace is empty, archived history is preserved, scope/other users/accounting unchanged',t=>{
 const dir=mkdtempSync(join(tmpdir(),'manual-teacher-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));const path=join(dir,'teachers.sqlite3');
 migrateProfileDb(path);seedProfiles(path);seedSmartphoneDemo(path);
 const profiles=openProfileDb(path),before=profiles.getCurrentTeacherProfile({id:'local-teacher-1'}),other=profiles.getCurrentTeacherProfile({id:'local-teacher-2'});profiles.close();
 const store=visualArtifactStore(visualDbPath(path)),docs=store.list('local-teacher-1'),histories=docs.map(a=>store.history('local-teacher-1',a.id));
 const db=new DatabaseSync(visualDbPath(path));const logs=db.prepare('SELECT * FROM visual_generation_log').all();
 db.prepare('UPDATE visual_artifacts SET owner=? WHERE id=?').run('local-teacher-2',docs[0].id);
 db.prepare('UPDATE document_versions SET owner=? WHERE artifact_id=?').run('local-teacher-2',docs[0].id);
 const otherDocs=store.list('local-teacher-2');
 prepareManualTeacher(path);
 assert.deepEqual(store.list('local-teacher-1'),[]);assert.deepEqual(store.historyExamples('local-teacher-1'),[]);
 assert.deepEqual(teacherPreferenceStore(visualDbPath(path)).sync('local-teacher-1'),[]);
 assert.deepEqual(store.list('local-teacher-2'),otherDocs);
 for(let i=1;i<docs.length;i++)assert.deepEqual(store.history(manualTeacherArchive,docs[i].id),histories[i]);
 assert.deepEqual(db.prepare('SELECT * FROM visual_generation_log').all(),logs);
 assert.equal(db.prepare('SELECT COUNT(*) n FROM pilot_budget_reservations').get()?.n,0);
 db.close();const reopened=openProfileDb(path);
 assert.deepEqual(reopened.getCurrentTeacherProfile({id:'local-teacher-1'}),before);assert.deepEqual(reopened.getCurrentTeacherProfile({id:'local-teacher-2'}),other);reopened.close();
 assert.equal(before?.account.setup.teachingPairs[0].includes('grade-11'),true);
 assert.deepEqual(prepareManualTeacher(path),{visual_artifacts:0,document_versions:0,teacher_preferences:0});
 // The normal profile seed can preserve the context without inserting examples.
 seedSmartphoneDemo(path,{examples:false});assert.deepEqual(store.list('local-teacher-1'),[]);
});

test('browser reset is owner-scoped, clears stale demo work once, and preserves new manual saves',()=>{
 const values=new Map<string,string>();const storage={getItem:(k:string)=>values.get(k)??null,setItem:(k:string,v:string)=>values.set(k,v)};
 Object.defineProperty(globalThis,'localStorage',{value:storage,configurable:true});
 const old=initialState();old.teacherPreferences=[];
 values.set(STORAGE_KEY+':local-teacher-1',JSON.stringify(old));values.set(STORAGE_KEY+':local-teacher-2',JSON.stringify(old));
 const fresh=readState('local-teacher-1',false);assert.equal(fresh.artifacts.length,0);assert.deepEqual(fresh.documentHistories,{});assert.deepEqual(fresh.teacherPreferences,[]);assert.deepEqual(fresh.profile,old.profile);
 assert.equal(readState('local-teacher-2',false).artifacts.length,3);
 fresh.artifacts=[old.artifacts[0]];saveState(fresh,'local-teacher-1');assert.equal(readState('local-teacher-1',false).artifacts.length,1);
 delete (globalThis as {localStorage?:unknown}).localStorage;
});
