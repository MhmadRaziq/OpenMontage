#!/usr/bin/env node
import fs from "node:fs/promises";
import path from "node:path";
import {createHash} from "node:crypto";
import {fileURLToPath} from "node:url";
import {chromium} from "@playwright/test";
import {actionLocator,stateKey,toolFlows} from "./flows.mjs";
import {capturePage,evaluate,setTheme} from "./extension/capture.mjs";
import {allowedOrigin,matrix,sections} from "./extension/sections.mjs";
import {allowRequest,safeFilename} from "./extension/policy.mjs";
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"../..");
const args=process.argv.slice(2),command=args.shift()||"help";
const option=(name,fallback)=>{const i=args.indexOf(`--${name}`);return i<0?fallback:args[i+1];};
const flag=name=>args.includes(`--${name}`);
const output=path.resolve(root,option("output",`reference/teachpad/capture-runs/${new Date().toISOString().replace(/[:.]/g,"-")}`));
const write=async(name,value)=>{const p=path.join(output,name);await fs.mkdir(path.dirname(p),{recursive:true});
 if(value instanceof Uint8Array){const digest=createHash("sha256").update(value).digest("hex"),blob=path.join(output,"_blobs",digest);await fs.mkdir(path.dirname(blob),{recursive:true});try{await fs.writeFile(blob,value,{flag:"wx"});}catch(error){if(error.code!=="EEXIST")throw error;}await fs.rm(p,{force:true});await fs.link(blob,p).catch(()=>fs.copyFile(blob,p));}
 else await fs.writeFile(p,typeof value==="string"?value:JSON.stringify(value,null,2));};

async function capture(){
 const target=option("target","source");if(!["source","local"].includes(target))throw Error("Target must be source or local");
 const base=option("base",target==="source"?"https://teachpad.in":"http://127.0.0.1:5173");if(!allowedOrigin(base))throw Error("Origin is not allowed");
 const widths=option("widths","1440").split(",").map(Number),themes=option("themes","light,dark").split(",");
 if(widths.some(w=>!Number.isInteger(w)||w<320||w>2560)||themes.some(t=>!["light","dark"].includes(t)))throw Error("Invalid viewport or theme");
 let jobs=matrix({target,widths,themes,includeTools:!flag("no-tools")});
 const only=option("sections",null);if(only)jobs=jobs.filter(j=>only.split(",").includes(j.id));
 const browser=await chromium.launch({headless:!flag("headed")});
 const auth=option("auth-state",target==="source"?"playwright/.auth/teachpad.json":null);
 const context=await browser.newContext({viewport:{width:1440,height:1000},...(auth?{storageState:path.resolve(root,auth)}:{})});
 let blockedWrites=0;
 await context.route("**/*",route=>{const request=route.request();if(allowRequest(request.url(),request.method()))return route.continue();blockedWrites++;return route.abort("blockedbyclient");});
 // Explicit fixture login exists only for isolated local mock verification, never source.
 if(target==="local"&&flag("fixture"))await context.addInitScript(()=>localStorage.setItem("teacher-auth-fixture",JSON.stringify({id:"fixture-existing",email:"teacher@example.test",name:"أحمد",provider:"google",setup:{completed:true,step:4,role:"school_teacher",teachingPairs:["g7/math","g8/science"]}})));
 const page=await context.newPage(),cdp=await context.newCDPSession(page),listeners=new Set();
 const transport={send:(method,params={})=>cdp.send(method,params),subscribe:fn=>{listeners.add(fn);return()=>listeners.delete(fn);}};
 cdp.on("CSS.styleSheetAdded",params=>{for(const fn of listeners)fn("CSS.styleSheetAdded",params);});
 const results=[];
 try {
  for(const job of jobs){
   const key=`${target}/${safeFilename(job.id)}/${job.width}/${job.theme}`;
   if(!job.path){results.push({...job,status:target==="source"?"NO_SOURCE_EQUIVALENT":"NO_LOCAL_CAPABILITY"});continue;}
   try {
    console.log(`Capturing ${key}`);await page.setViewportSize({width:job.width,height:1000});
    const url = new URL(job.path,base).href;
    await page.goto(url,{waitUntil:"domcontentloaded",timeout:30000});
    await page.waitForLoadState("networkidle",{timeout:8000}).catch(()=>{});
    await page.evaluate(async()=>{await document.fonts.ready;window.scrollTo(0,0);});
    await page.locator(".teacher-shell").first().waitFor({timeout:20000});
    if(target==="local"&&job.localPage){
     const own=page.locator("main[data-workspace-page]");await own.waitFor();
     const actual=await own.getAttribute("data-workspace-page");
     if(!job.localPage.includes(actual))throw Error(`ROUTE_STATE_MISMATCH: ${job.id} expected ${job.localPage.join("|")} but rendered ${actual}`);
    }
    if(target==="source"&&new URL(page.url()).pathname!==new URL(url).pathname)throw Error("SOURCE_ROUTE_REDIRECT");
    const themeResult=await setTheme(transport,job.theme);
    const bundle=await capturePage(transport,{name:key,includeAssets:!flag("no-assets"),includeMhtml:flag("mhtml")});
    const hashes={};
    for(const [name,file] of Object.entries(bundle.files)){const bytes=file.base64?Buffer.from(file.base64,"base64"):Buffer.from(file.text||"");await write(`${key}/${name}`,bytes);hashes[name]=createHash("sha256").update(bytes).digest("hex");}
    await write(`${key}/sha256.json`,hashes);
    results.push({...job,status:"CAPTURED",directory:key,url:page.url(),themeResult,missingStylesheets:bundle.metadata.missingStylesheets,missingAssets:bundle.metadata.assets.filter(a=>a.status!=="CAPTURED").length});
   }catch(error){results.push({...job,status:"FAILED",error:String(error.message)});console.log(`Failed ${job.id}: ${error.message.split("\n")[0]}`);if(!await page.locator(".teacher-shell").count())break;}
  }
 }finally{
  await browser.close();
  await write("run.json",{schemaVersion:1,capturedAt:new Date().toISOString(),target,base,results,plannedJobs:jobs.length,blockedWrites,landingExcluded:true,providerCalls:0,fullFidelityProven:false,capturedStates:results.filter(r=>r.status==="CAPTURED").length,complete:results.length===jobs.length&&results.every(r=>r.status==="CAPTURED"||["NO_LOCAL_CAPABILITY","NO_SOURCE_EQUIVALENT"].includes(r.status)),unprovenStates:["Arbitrary dropdowns and modal contents","Generated outputs not already available","Unvisited book and document detail routes"],sourceCodeScope:"Delivered client code only; no private backend source"});
 }
 console.log(`Capture report: ${path.join(output,"run.json")}`);
}

// Captures the interior screens of every generator tool, one state at a time.
// Source states are produced by driving the live form through its own
// `data-tool-action` controls; nothing is submitted and no POST leaves the page.
async function flows(){
 const target=option("target","source");if(!["source","local"].includes(target))throw Error("Target must be source or local");
 const base=option("base",target==="source"?"https://teachpad.in":"http://127.0.0.1:5173");if(!allowedOrigin(base))throw Error("Origin is not allowed");
 const themes=option("themes","light,dark").split(",");
 if(themes.some(t=>!["light","dark"].includes(t)))throw Error("Invalid theme");
 const only=option("tools",null);
 const tools=only?toolFlows.filter(f=>only.split(",").includes(f.id)):toolFlows;
 if(!tools.length)throw Error("No matching tool flow");
 const browser=await chromium.launch({headless:!flag("headed")});
 const auth=option("auth-state",target==="source"?"playwright/.auth/teachpad.json":null);
 const context=await browser.newContext({viewport:{width:1440,height:1100},...(auth?{storageState:path.resolve(root,auth)}:{})});
 let blockedWrites=0;
 await context.route("**/*",route=>{const request=route.request();if(allowRequest(request.url(),request.method()))return route.continue();blockedWrites++;return route.abort("blockedbyclient");});
 if(target==="local"&&flag("fixture"))await context.addInitScript(()=>localStorage.setItem("teacher-auth-fixture",JSON.stringify({id:"fixture-existing",email:"teacher@example.test",name:"أحمد",provider:"google",setup:{completed:true,step:4,role:"school_teacher",teachingPairs:["g7/math","g8/science"]}})));
 const page=await context.newPage(),cdp=await context.newCDPSession(page),listeners=new Set();
 const transport={send:(method,params={})=>cdp.send(method,params),subscribe:fn=>{listeners.add(fn);return()=>listeners.delete(fn);}};
 cdp.on("CSS.styleSheetAdded",params=>{for(const fn of listeners)fn("CSS.styleSheetAdded",params);});
 const results=[];

 const captureState=async(tool,state,key)=>{
  const themeResults={};
  for(const theme of themes){
   try{
    themeResults[theme]=await setTheme(transport,theme);
    const bundle=await capturePage(transport,{name:`${key}/${theme}`,includeAssets:!flag("no-assets")});
    const hashes={};
    for(const [name,file] of Object.entries(bundle.files)){const bytes=file.base64?Buffer.from(file.base64,"base64"):Buffer.from(file.text||"");await write(`${key}/${theme}/${name}`,bytes);hashes[name]=createHash("sha256").update(bytes).digest("hex");}
    await write(`${key}/${theme}/sha256.json`,hashes);
    results.push({tool:tool.id,state:state.id,theme,status:"CAPTURED",directory:`${key}/${theme}`,url:page.url(),missingStylesheets:bundle.metadata.missingStylesheets});
   }catch(error){results.push({tool:tool.id,state:state.id,theme,status:"FAILED",error:String(error.message)});console.log(`Failed ${key}/${theme}: ${error.message.split("\n")[0]}`);}
  }
  return themeResults;
 };

 try{
  for(const tool of tools){
   const route=target==="source"?tool.source:tool.local;
   if(!route){results.push({tool:tool.id,state:"route",status:"NO_ROUTE"});continue;}
   try{
    console.log(`Flow ${tool.id} (${target})`);
    await page.goto(new URL(route,base).href,{waitUntil:"domcontentloaded",timeout:30000});
    await page.waitForLoadState("networkidle",{timeout:8000}).catch(()=>{});
    await page.evaluate(async()=>{await document.fonts.ready;window.scrollTo(0,0);});
    if(target==="source"){
     await page.locator('[data-tool-action="class_select"], input[placeholder*="Topic" i]').first().waitFor({timeout:20000});
     // tool forms lazy-load their catalog; wait for a concrete control
     await page.waitForTimeout(800);
    }else{
     await page.locator(".teacher-shell").first().waitFor({timeout:20000});
     await page.waitForTimeout(1200);
     await captureState(tool,{id:"00-entry"},`local/${tool.id}/00-entry`);
     continue;
    }
    for(const state of tool.states){
     try{
      for(const step of state.actions){
       const locator=actionLocator(page,step);
       await locator.waitFor({timeout:12000,state:"visible"});
       if(step.action==="topic")await locator.fill(String(step.value));
       else if(step.action==="language")await locator.selectOption(step.text??step.value);
       else await locator.click();
       await page.waitForTimeout(step.action==="next"?1800:900);
      }
      await page.evaluate(()=>window.scrollTo(0,0));
      await captureState(tool,state,stateKey(tool.id,state.id));
     }catch(error){results.push({tool:tool.id,state:state.id,status:"FAILED",error:String(error.message)});console.log(`Failed ${tool.id}/${state.id}: ${error.message.split("\n")[0]}`);}
    }
   }catch(error){results.push({tool:tool.id,state:"open",status:"FAILED",error:String(error.message)});console.log(`Failed ${tool.id}: ${error.message.split("\n")[0]}`);}
  }
 }finally{
  await browser.close();
  await write("run.json",{schemaVersion:1,capturedAt:new Date().toISOString(),target,base,kind:"tool-flows",plannedStates:tools.reduce((n,t)=>n+t.states.length,0)*themes.length,results,blockedWrites,providerCalls:0,submittedForms:false,capturedStates:results.filter(r=>r.status==="CAPTURED").length,complete:!results.some(r=>r.status==="FAILED")});
 }
 console.log(`Flow report: ${path.join(output,"run.json")}`);
}

async function inventory(){
 const report=[];for(const section of sections){let captured=false;for(const alias of [section.id,({home:"dashboard",assistant:"elif",tools:"ai-tools"})[section.id]]){if(!alias)continue;try{await fs.access(path.join(root,"reference/teachpad/live",alias,"page.html"));captured=true;}catch{}}
  report.push({...section,existingCaptured:captured,productionPort:(section.id==="workshops"?"SOURCE_FRAME_INFORMATION_ONLY":"SOURCE_BASED")});
 }
 await write("inventory.json",report);console.log(JSON.stringify(report,null,2));
}

async function compare(){
 const sourceRoot=path.resolve(root,option("source","reference/teachpad/capture-runs/source")),localRoot=path.resolve(root,option("local","reference/teachpad/capture-runs/local"));
 const source=JSON.parse(await fs.readFile(path.join(sourceRoot,"run.json"),"utf8")),local=JSON.parse(await fs.readFile(path.join(localRoot,"run.json"),"utf8"));
 if(source.target!=="source"||local.target!=="local")throw Error("REFERENCE_ROLE_MISMATCH: source and local capture roles must not be swapped");
 const rows=[];
 for(const state of source.results){
  const candidate=local.results.find(c=>c.id===state.id&&c.width===state.width&&c.theme===state.theme);
  if(state.status!=="CAPTURED"||candidate?.status!=="CAPTURED"){rows.push({id:state.id,width:state.width,theme:state.theme,status:"MISSING_PAIR",source:state.status,local:candidate?.status||"NOT_CAPTURED"});continue;}
  const original=JSON.parse(await fs.readFile(path.join(sourceRoot,state.directory,"inspection.json"),"utf8")),own=JSON.parse(await fs.readFile(path.join(localRoot,candidate.directory,"inspection.json"),"utf8"));
  const differences=[];for(const tag of ["main","aside","nav","header"]){const a=original.layout.find(e=>e.tag===tag&&e.rect.width>0),b=own.layout.find(e=>e.tag===tag&&e.rect.width>0);if(!a||!b){differences.push({tag,reason:"MISSING_LANDMARK"});continue;}
   const geometry={width:Math.abs(a.rect.width-b.rect.width),height:Math.abs(a.rect.height-b.rect.height),mirroredX:Math.abs((state.width-a.rect.x-a.rect.width)-b.rect.x),y:Math.abs(a.rect.y-b.rect.y)};
   const styles=Object.fromEntries(["backgroundColor","backgroundImage","color","borderColor","borderRadius","boxShadow","padding","gap"].filter(k=>a.style[k]!==b.style[k]).map(k=>[k,{source:a.style[k],local:b.style[k]}]));
   if(Object.values(geometry).some(n=>n>1)||Object.keys(styles).length)differences.push({tag,geometry,styles});
  }
  rows.push({id:state.id,width:state.width,theme:state.theme,status:differences.length?"DIFFERENCES_FOUND":"LANDMARKS_MATCH_ONLY",differences,sourceScreenshot:path.join(sourceRoot,state.directory,"viewport.png"),localScreenshot:path.join(localRoot,candidate.directory,"viewport.png")});
 }
 await write("comparison.json",{schemaVersion:1,rows,fullFidelityProven:false,limitations:"Landmark metrics are not a pixel or functional parity claim. Arabic copy and RTL require reviewed comparison. No application code was changed."});
 const escape=s=>String(s).replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll('"',"&quot;");
 const cards=[];for(const row of rows){const images=[];for(const key of ["sourceScreenshot","localScreenshot"]){if(row[key])images.push(`<figure><figcaption>${key}</figcaption><img src="data:image/png;base64,${(await fs.readFile(row[key])).toString("base64")}" alt="${key}"></figure>`);}cards.push(`<section><h2>${escape(`${row.id} ${row.width} ${row.theme}: ${row.status}`)}</h2><div>${images.join("")}</div><pre>${escape(JSON.stringify(row.differences||[],null,2))}</pre></section>`);}
 await write("comparison.html",`<!doctype html><html lang="en"><meta charset="utf-8"><title>TeachPad / Musanid comparison</title><style>body{font:14px system-ui;margin:24px}section{border-block-end:1px solid #ccc;padding-block:24px}section>div{display:flex;gap:16px}figure{margin:0;flex:1;min-width:0}img{width:100%}pre{white-space:pre-wrap}</style><h1>Same-theme capture comparison</h1><p>Evidence only. This report does not certify full fidelity or apply source code.</p>${cards.join("")}</html>`);
 console.log(`Comparison: ${path.join(output,"comparison.html")}`);
}

if(command==="capture")await capture();else if(command==="flows")await flows();else if(command==="inventory")await inventory();else if(command==="compare")await compare();else console.log("Commands: capture --target source|local [--base URL] [--auth-state PATH] [--widths 390,412,768,1024,1440] [--themes light,dark] [--sections home,books] [--no-tools] [--no-assets] [--fixture] [--output PATH]; flows --target source|local [--tools lesson_plan,worksheet] [--themes light,dark] [--auth-state PATH] [--fixture] [--output PATH] [--no-assets]; inventory; compare --source RUN_DIR --local RUN_DIR --output REPORT_DIR");
