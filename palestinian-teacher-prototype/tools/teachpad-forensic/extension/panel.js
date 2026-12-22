import {sections,allowedPage,matrix} from "./sections.mjs";
import {capturePage,evaluate,setTheme} from "./capture.mjs";
import {allowRequest,safeFilename} from "./policy.mjs";
import {zipFiles} from "./zip.mjs";
const $=id=>document.getElementById(id);let stopped=false,busy=false;
function log(message){$("status").textContent+=`\n${message}`;}
async function tabs(){const selected=$("tab").value;const list=(await chrome.tabs.query({})).filter(t=>t.url&&allowedPage(t.url));$("tab").replaceChildren(...list.map(t=>new Option(`${new URL(t.url).origin}${new URL(t.url).pathname} — ${t.title}`,String(t.id))));if(list.some(t=>String(t.id)===selected))$("tab").value=selected;}
async function download(name,files){const url=URL.createObjectURL(zipFiles(files));try {const id=await chrome.downloads.download({url,filename:`musanid-ui-captures/${safeFilename(name)}.zip`,saveAs:false});await new Promise((resolve,reject)=>{const listener=delta=>{if(delta.id!==id)return;if(delta.state?.current==="complete"){chrome.downloads.onChanged.removeListener(listener);resolve();}if(delta.error){chrome.downloads.onChanged.removeListener(listener);reject(Error(delta.error.current));}};chrome.downloads.onChanged.addListener(listener);chrome.downloads.search({id}).then(([item])=>{if(item?.state==="complete"){chrome.downloads.onChanged.removeListener(listener);resolve();}});});}finally{URL.revokeObjectURL(url);}}
async function connect(tabId){
 const tab=await chrome.tabs.get(tabId);if(!allowedPage(tab.url))throw Error("Choose an allowed internal app tab");
 await chrome.debugger.attach({tabId},"1.3");const subscribers=new Set();
 const send=(method,params={})=>chrome.debugger.sendCommand({tabId},method,params);
 const listener=(target,method,params)=>{if(target.tabId!==tabId)return;for(const callback of subscribers)callback(method,params);if(method==="Fetch.requestPaused")void send(allowRequest(params.request.url,params.request.method)?"Fetch.continueRequest":"Fetch.failRequest",allowRequest(params.request.url,params.request.method)?{requestId:params.requestId}:{requestId:params.requestId,errorReason:"BlockedByClient"}).catch(()=>{});};
 chrome.debugger.onEvent.addListener(listener);await send("Fetch.enable",{patterns:[{urlPattern:"*",requestStage:"Request"}]});
 return {send,subscribe:fn=>{subscribers.add(fn);return()=>subscribers.delete(fn);},close:async()=>{await send("Fetch.disable").catch(()=>{});await send("Emulation.clearDeviceMetricsOverride").catch(()=>{});chrome.debugger.onEvent.removeListener(listener);await chrome.debugger.detach({tabId}).catch(()=>{});}};
}
async function navigate(tabId,url){if(!allowedPage(url))throw Error("Navigation excluded");await chrome.tabs.update(tabId,{url});for(let i=0;i<120;i++){const tab=await chrome.tabs.get(tabId);if(tab.status==="complete")return;await new Promise(r=>setTimeout(r,250));}throw Error("Navigation timed out");}
async function ready(transport){for(let i=0;i<60;i++){const state=await evaluate(transport,()=>({shell:!!document.querySelector(".teacher-shell"),login:!!document.querySelector('input[type="email"],input[type="password"]')})).catch(()=>({}));if(state.shell)return;if(state.login)throw Error("AUTHENTICATION_REQUIRED: sign in normally, then retry");await new Promise(r=>setTimeout(r,250));}throw Error("AUTH_OR_APP_SHELL_REQUIRED");}
async function run(current){
 if(busy)return;busy=true;stopped=false;for(const id of ["all","current","refresh"])$(id).disabled=true;$("stop").disabled=false;$("status").textContent="Starting…";
 let transport;const report=[];const tabId=Number($("tab").value);let original;
 try {
  original=await chrome.tabs.get(tabId);transport=await connect(tabId);const target=$("target").value;
  const widths=$("widths").value.split(",").map(Number);if(widths.some(w=>!Number.isInteger(w)||w<320||w>2560))throw Error("Widths must be integers between 320 and 2560");
  if((target==="source")!==["teachpad.in","www.teachpad.in"].includes(new URL(original.url).hostname))throw Error("Target does not match selected tab");
  const themes=$("themes").value==="both"?["light","dark"]:[$("themes").value];
  const jobs=current?[{id:"manual-state",path:new URL(original.url).pathname+new URL(original.url).search,width:null,theme:null}]:matrix({target,widths,themes,includeTools:$("tools").checked});
  for(const job of jobs){
   if(stopped)break;if(!job.path){report.push({...job,status:target==="source"?"NO_SOURCE_EQUIVALENT":"NO_LOCAL_CAPABILITY"});continue;}
   const url=new URL(job.path,new URL(original.url).origin).href;const name=`${target}-${job.id}-${job.width||"current"}-${job.theme||"current"}-${Date.now()}`;log(`Capturing ${name}`);
   try {
    if(!current){await transport.send("Emulation.setDeviceMetricsOverride",{width:job.width,height:1000,deviceScaleFactor:1,mobile:false});await navigate(tabId,url);}
    await ready(transport);const theme=job.theme?await setTheme(transport,job.theme):null;
    const capture=await capturePage(transport,{name,includeAssets:$("assets").checked,includeMhtml:$("mhtml").checked});capture.files["capture-job.json"]={text:JSON.stringify({...job,themeResult:theme},null,2)};
    await download(name,capture.files);report.push({...job,status:"CAPTURED",name,url,themeResult:theme});log(`Saved ${name}.zip`);
   }catch(error){report.push({...job,status:"FAILED",error:String(error.message)});log(`Failed: ${error.message}`);if(/AUTH/.test(error.message))break;}
  }
  await download(`run-report-${Date.now()}`,{"report.json":{text:JSON.stringify({schemaVersion:1,stopped,jobs:report,landingExcluded:true,realProviderCalls:0,automaticSourceCodeApplication:false,unproven:"Hidden states and unvisited routes are not proven captured"},null,2)}});
 }catch(error){log(`Error: ${error.message}`);}finally{if(transport){if(original&&!current)await chrome.tabs.update(tabId,{url:original.url}).catch(()=>{});await transport.close();}busy=false;for(const id of ["all","current","refresh"])$(id).disabled=false;$("stop").disabled=true;log("Finished. Review the report for missing states; do not treat failed captures as complete.");}
}
$("refresh").addEventListener("click",tabs);$("all").addEventListener("click",()=>run(false));$("current").addEventListener("click",()=>run(true));$("stop").addEventListener("click",()=>{stopped=true;log("Stopping after this capture…");});
$("sections").replaceChildren(...sections.map(section=>{const li=document.createElement("li");li.textContent=`${section.id}: ${section.source} → ${section.local||"Unavailable in our app"}`;return li;}));await tabs();
