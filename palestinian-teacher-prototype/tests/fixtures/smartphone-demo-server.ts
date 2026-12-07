import {openAIPilotStore} from '../../server/local/openai-ledger.ts';
import {visualDbPath} from '../../server/local/visual-artifacts.ts';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { migrateProfileDb, seedProfiles } from '../../server/local/profile-db.ts';
import { seedSmartphoneDemo } from '../../server/local/seed-smartphone-demo.ts';
const dir=mkdtempSync(join(tmpdir(),'smartphone-browser-')),path=join(dir,'profiles.sqlite3');
migrateProfileDb(path);seedProfiles(path);seedSmartphoneDemo(path);
// Reproduce an unrelated historical failed grounding attempt (NULL payload).
const cache=openAIPilotStore(visualDbPath(path));cache.claim('fixture-unrelated-failed-grounding','fixture');cache.release('fixture-unrelated-failed-grounding','fixture');cache.close();
const server=spawn(process.execPath,['node_modules/vite/bin/vite.js','--host','127.0.0.1','--port','5261','--strictPort'],{stdio:'inherit',env:{...process.env,LOCAL_TEACHER_DB:path,VITE_AUTH_TEST_MODE:'0',VITE_CURRICULUM_FIXTURE_MODE:'0',VITE_LOCAL_ACCOUNT_SWITCHER:'1',VITE_GENERATION_MODE:'mock',AI_PROVIDER:'mock',ALLOW_EXTERNAL_TEXTBOOK_AI:'false',OPENAI_PILOT_ENABLED:'false'}});
for(const signal of ['SIGTERM','SIGINT'] as const)process.once(signal,()=>server.kill(signal));
server.once('exit',code=>{rmSync(dir,{recursive:true,force:true});process.exitCode=code??0;});
