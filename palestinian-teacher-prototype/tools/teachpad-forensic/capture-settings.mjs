import fs from 'node:fs/promises';
import path from 'node:path';
import {chromium} from '@playwright/test';
import {allowRequest} from './extension/policy.mjs';
import {capturePage,setTheme} from './extension/capture.mjs';
const out='reference/teachpad/capture-runs/source-settings-2026-12-11';
const browser=await chromium.launch();const context=await browser.newContext({storageState:'playwright/.auth/teachpad.json',viewport:{width:1440,height:1000}});
let blockedWrites=0;await context.route('**/*',r=>{if(allowRequest(r.request().url(),r.request().method()))return r.continue();blockedWrites++;return r.abort();});
const page=await context.newPage(),cdp=await context.newCDPSession(page),listeners=new Set();
cdp.on('CSS.styleSheetAdded',p=>{for(const fn of listeners)fn('CSS.styleSheetAdded',p);});
const transport={send:(m,p={})=>cdp.send(m,p),subscribe:fn=>{listeners.add(fn);return()=>listeners.delete(fn);}},results=[];
try{for(const [id,label] of [['display','Display & sound'],['preferences','Teaching Preferences'],['security','Security'],['profile','Profile & account']])for(const theme of ['light','dark']){
 await page.goto('https://teachpad.in/dashboard/settings');await page.getByText(label,{exact:true}).waitFor();await page.getByText(label,{exact:true}).click();await page.waitForTimeout(500);await setTheme(transport,theme);
 const bundle=await capturePage(transport,{includeAssets:true}),directory=`source/${id}/1440/${theme}`;
 for(const [name,file] of Object.entries(bundle.files)){const dest=path.join(out,directory,name);await fs.mkdir(path.dirname(dest),{recursive:true});await fs.writeFile(dest,file.base64?Buffer.from(file.base64,'base64'):file.text||'');}
 results.push({id,theme,width:1440,status:'CAPTURED',url:page.url(),directory});console.log(id,theme,'captured');
}}finally{await browser.close();await fs.mkdir(out,{recursive:true});await fs.writeFile(path.join(out,'run.json'),JSON.stringify({target:'source',base:'https://teachpad.in',results,providerCalls:0,blockedWrites,fullFidelityProven:false},null,2));}
