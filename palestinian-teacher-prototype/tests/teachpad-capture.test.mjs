import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import {execFileSync} from "node:child_process";
import {chromium} from "@playwright/test";
import {sections,tools,matrix,allowedPage} from "../tools/teachpad-forensic/extension/sections.mjs";
import {allowRequest} from "../tools/teachpad-forensic/extension/policy.mjs";
import {capturePage} from "../tools/teachpad-forensic/extension/capture.mjs";
import {zipFiles} from "../tools/teachpad-forensic/extension/zip.mjs";

test("capture inventory covers all nine sections and excludes landing and payment actions",()=>{
 assert.equal(sections.length,9);assert.equal(matrix({includeTools:false,widths:[390,1440]}).length,36);
 for(const url of ["https://teachpad.in/","https://teachpad.in/dashboard/checkout","https://evil.test/dashboard","http://localhost:5173/landing","http://localhost:5173/app/../landing"])assert.equal(allowedPage(url),false,url);
 for(const url of ["https://teachpad.in/dashboard","https://teachpad.in/elif","http://127.0.0.1:5173/app?view=saved"])assert.equal(allowedPage(url),true,url);
});
test("capture states cannot relabel unsupported pages as source equivalents",()=>{
 assert.equal(allowedPage('https://teachpad.in/dashboardevil'),false);
 assert.deepEqual(tools.filter(t=>!t.source).map(t=>t.id),['exam','monthly']);
 assert.equal(sections.find(s=>s.id==='recent').localPage.includes('home'),false);
 for(const job of matrix({target:'local'})){
  const url=new URL(job.path,'http://127.0.0.1:5173');
  if(job.id==='tools')assert.equal(url.searchParams.get('view'),'tools');
  if(job.id==='monthly')assert.equal(url.searchParams.get('documentType'),'monthly_exam');
  assert.ok(job.localPage.length);
 }
});
test("request policy blocks model, payment and mutation calls, preserving only observed auth refresh",()=>{
 assert.equal(allowRequest("https://api.openai.com/v1/models","GET"),false);
 assert.equal(allowRequest("https://teachpad.in/api/generate","POST"),false);
 assert.equal(allowRequest("https://teachpad.in/api/generate","GET"),false);
 assert.equal(allowRequest("https://teachpad.in/api/billing/checkout","POST"),false);
 assert.equal(allowRequest("https://teachpad.in/api/settings","PATCH"),false);
 assert.equal(allowRequest("https://teachpad-backend-678500566627.asia-south1.run.app/api/v1/auth/refresh","POST"),true);
 assert.equal(allowRequest("https://evil.test/api/v1/auth/refresh","POST"),false);
});
test("export ZIP preserves binary transparency bytes and rejects archive path traversal",async()=>{
 const directory=await fs.mkdtemp(path.join(os.tmpdir(),"teachpad-zip-"));
 try{const bytes=Buffer.from([137,80,78,71,0,255,0,128]);const zip=zipFiles({"assets/original.png":{base64:bytes.toString("base64")},"العربية.txt":{text:"مساند"}});const file=path.join(directory,"capture.zip");await fs.writeFile(file,new Uint8Array(await zip.arrayBuffer()));assert.deepEqual(execFileSync("unzip",["-p",file,"assets/original.png"]),bytes);assert.equal(execFileSync("python3",["-c","import sys,zipfile;sys.stdout.buffer.write(zipfile.ZipFile(sys.argv[1]).read(sys.argv[2]))",file,"العربية.txt"],{encoding:"utf8"}),"مساند");assert.throws(()=>zipFiles({"../bad":{text:"x"}}),/Unsafe/);}finally{await fs.rm(directory,{recursive:true,force:true});}
});
test("capture listener records stylesheets emitted synchronously during CSS.enable",async()=>{
 let listener;const transport={subscribe:fn=>{listener=fn;return()=>{};},send:async(method)=>{
  if(method==="CSS.enable")listener("CSS.styleSheetAdded",{header:{styleSheetId:"one",sourceURL:"https://teachpad.in/original.css"}});
  if(method==="Runtime.evaluate")return {result:{value:{url:"https://teachpad.in/dashboard",viewport:{width:1440,height:1000},hasShell:true,html:"<main></main>"}}};
  if(method==="CSS.getStyleSheetText")return {text:".card{padding:23px}"};
  if(method==="Page.captureScreenshot")return {data:"AA=="};
  if(method==="Page.getLayoutMetrics")return {cssContentSize:{width:1440,height:1000}};
  return {};
 }};
 const result=await capturePage(transport,{includeAssets:false});assert.equal(result.metadata.stylesheets,1);assert.equal(result.files["stylesheets/001.css"].text,".card{padding:23px}");assert.equal(result.files["page.mhtml"],undefined);
});

test("unpacked extension captures a real fixture tab through chrome.debugger and exports a valid archive",{timeout:45000},async()=>{
 const directory=await fs.mkdtemp(path.join(os.tmpdir(),"teachpad-extension-"));let mutations=0;
 const server=http.createServer((req,res)=>{
  if(req.method!=="GET"){mutations++;res.writeHead(405).end();return;}
  if(req.url==="/original.css"){res.setHeader("Content-Type","text/css");res.end('.teacher-shell{color:rgb(15,23,42);background:white}.dark .teacher-shell{background:rgb(13,21,36);color:white}main{min-height:900px}.card{padding:23px;border-radius:19px;background:linear-gradient(90deg,#fff,#dff)}');return;}
  res.setHeader("Content-Type","text/html");res.end('<!doctype html><html lang="en"><head><link rel="stylesheet" href="/original.css"></head><body><div class="teacher-shell"><button data-theme-toggle aria-checked="false" onclick="document.documentElement.classList.toggle(\'dark\');document.documentElement.dataset.theme=document.documentElement.classList.contains(\'dark\')?\'dark\':\'light\';this.setAttribute(\'aria-checked\',document.documentElement.dataset.theme===\'dark\')">Theme</button><main><section class="card">Fixture content</section><input type="password" value="NEVER_EXPORT_THIS"><textarea>NEVER_EXPORT_THIS</textarea></main></div><script>window.privateHydration="NEVER_EXPORT_THIS";</script></body></html>');
 });await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
 const extension=path.resolve("tools/teachpad-forensic/extension");let context;
 try{
  context=await chromium.launchPersistentContext(path.join(directory,"profile"),{channel:"chromium",headless:true,args:[`--disable-extensions-except=${extension}`,`--load-extension=${extension}`],acceptDownloads:true});
  const worker=context.serviceWorkers()[0]||await context.waitForEvent("serviceworker");const id=new URL(worker.url()).host;
  const target=await context.newPage();await target.goto(`http://127.0.0.1:${server.address().port}/app`);
  const panel=await context.newPage();await panel.goto(`chrome-extension://${id}/panel.html`);
  await panel.locator("#target").selectOption("local");await panel.locator("#assets").uncheck();
  const downloaded=panel.waitForEvent("download");await panel.getByRole("button",{name:"Capture current state",exact:true}).click();
  const file=await downloaded;const destination=path.join(directory,"capture.zip");await file.saveAs(destination);
  const html=execFileSync("unzip",["-p",destination,"page.html"],{encoding:"utf8"});assert.match(html,/Fixture content/);assert.doesNotMatch(html,/NEVER_EXPORT_THIS/);
  const metadata=JSON.parse(execFileSync("unzip",["-p",destination,"metadata.json"],{encoding:"utf8"}));assert.equal(metadata.stylesheets>0,true);assert.equal(metadata.viewport.width>0,true);
  const listing=execFileSync("unzip",["-Z1",destination],{encoding:"utf8"});assert.match(listing,/viewport.png/);assert.match(listing,/inspection.json/);
  assert.equal(mutations,0);await panel.getByRole("button",{name:"Capture current state",exact:true}).waitFor({state:"visible"});
 }finally{await context?.close();await new Promise(resolve=>server.close(resolve));await fs.rm(directory,{recursive:true,force:true});}
});
