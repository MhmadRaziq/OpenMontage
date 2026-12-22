import {allowedPage} from "./sections.mjs";

// This function is serialized into the inspected page. Do not close over module state.
export function inspectPage() {
  const pathOf=element=>{const parts=[];for(let e=element;e&&parts.length<7;e=e.parentElement){let p=e.tagName.toLowerCase();if(e.id){parts.unshift(`#${CSS.escape(e.id)}`);break;}const siblings=e.parentElement?[...e.parentElement.children].filter(x=>x.tagName===e.tagName):[];if(siblings.length>1)p+=`:nth-of-type(${siblings.indexOf(e)+1})`;parts.unshift(p);}return parts.join(" > ");};
  const keys=["display","position","width","height","minHeight","maxWidth","padding","margin","gap","gridTemplateColumns","flexDirection","backgroundColor","backgroundImage","color","borderColor","borderRadius","boxShadow","opacity","fontFamily","fontSize","fontWeight","lineHeight","direction","overflow","transform","transition","animation"];
  const clone=document.documentElement.cloneNode(true);
  // Never export inline hydration/session scripts or entered form credentials.
  clone.querySelectorAll("script").forEach(e=>e.remove());
  clone.querySelectorAll("input").forEach(e=>{e.removeAttribute("value");e.removeAttribute("checked");});
  clone.querySelectorAll("textarea").forEach(e=>{e.textContent="";});
  clone.querySelectorAll("[nonce]").forEach(e=>e.removeAttribute("nonce"));
  const layout=[...document.querySelectorAll("nav,header,main,aside,section,article,form,dialog,button,a,input,select,textarea,[role],[data-state]")].slice(0,1200).map(e=>{
    const c=getComputedStyle(e),r=e.getBoundingClientRect();return {selector:pathOf(e),tag:e.tagName.toLowerCase(),role:e.getAttribute("role"),rect:{x:r.x,y:r.y,width:r.width,height:r.height},style:Object.fromEntries(keys.map(k=>[k,c[k]]))};
  });
  const variables=Object.fromEntries([document.documentElement,document.body,document.querySelector("main")].filter(Boolean).map(e=>{const c=getComputedStyle(e);return[pathOf(e),Object.fromEntries([...c].filter(k=>k.startsWith("--")).map(k=>[k,c.getPropertyValue(k)]))];}));
  const animations=document.getAnimations().map(a=>({target:a.effect?.target instanceof Element?pathOf(a.effect.target):null,keyframes:a.effect?.getKeyframes(),timing:a.effect?{...a.effect.getTiming(),iterations:Number.isFinite(a.effect.getTiming().iterations)?a.effect.getTiming().iterations:"Infinity"}:null,playState:a.playState,currentTime:typeof a.currentTime==="number"?a.currentTime:null}));
  const links=[...document.querySelectorAll("a[href]")].map(a=>({text:a.textContent.trim().slice(0,120),href:a.href}));
  return {url:location.href,title:document.title,lang:document.documentElement.lang,dir:document.documentElement.dir,viewport:{width:innerWidth,height:innerHeight,dpr:devicePixelRatio},html:"<!doctype html>\n"+clone.outerHTML,layout,variables,animations,links,fonts:[...document.fonts].map(f=>({family:f.family,weight:f.weight,style:f.style,status:f.status})),hasShell:!!document.querySelector(".teacher-shell"),loginVisible:!!document.querySelector('input[type="password"],input[type="email"]')&&!document.querySelector(".teacher-shell")};
}

export async function evaluate(transport,fn,arg) {
  const result=await transport.send("Runtime.evaluate",{expression:`(${fn.toString()})(${arg===undefined?"":JSON.stringify(arg)})`,returnByValue:true,awaitPromise:true});
  if(result.exceptionDetails)throw Error(result.exceptionDetails.text||"Page inspection failed");
  return result.result.value;
}
export async function setTheme(transport,theme) {
  return evaluate(transport,async theme=>{
    const buttons=[...document.querySelectorAll('[data-theme-toggle],button[role="switch"][aria-label*="mode"]')].filter(e=>e.getBoundingClientRect().width&&e.getBoundingClientRect().height);
    const button=buttons[0];
    if(button&&button.getAttribute("aria-checked")!==String(theme==="dark"))button.click();
    if(!button){document.documentElement.classList.toggle("dark",theme==="dark");document.documentElement.dataset.theme=theme;}
    await document.fonts.ready;
    await Promise.all(document.getAnimations().filter(a=>{const t=a.effect?.getComputedTiming();return typeof t?.endTime==="number"&&Number.isFinite(t.endTime)&&t.endTime<2000;}).map(a=>a.finished.catch(()=>{})));
    return {requested:theme,actual:document.documentElement.dataset.theme|| (document.documentElement.classList.contains("dark")?"dark":"light"),method:button?"original-control":"css-only"};
  },theme);
}
function assetName(url,index,mime) {
  const ext=({"image/png":"png","image/jpeg":"jpg","image/webp":"webp","image/svg+xml":"svg","image/avif":"avif","font/woff2":"woff2","text/css":"css","text/javascript":"js","application/javascript":"js"})[mime]||new URL(url).pathname.split(".").pop()?.replace(/[^a-z0-9]/gi,"").slice(0,8)||"bin";
  return `assets/${String(index).padStart(4,"0")}.${ext}`;
}
export async function capturePage(transport,{name="capture",includeMhtml=false,includeAssets=true,maxAssets=250,maxAssetBytes=12_000_000,maxTotalAssetBytes=100_000_000}={}) {
  const headers=new Map();const unsubscribe=transport.subscribe?.((method,params)=>{if(method==="CSS.styleSheetAdded")headers.set(params.header.styleSheetId,params.header);});
  try {
    await transport.send("DOM.enable");await transport.send("CSS.enable");await transport.send("Page.enable");
    const inspected=await evaluate(transport,inspectPage);
    if(!allowedPage(inspected.url))throw Error("CAPTURE_ORIGIN_OR_ROUTE_NOT_ALLOWED");
    if(inspected.loginVisible||!inspected.hasShell)throw Error("AUTH_OR_APP_SHELL_REQUIRED");
    const files={"page.html":{text:inspected.html}};delete inspected.html;
    const sheets=[];
    for(const [id,header] of headers){
      const file=`stylesheets/${String(sheets.length+1).padStart(3,"0")}.css`;
      try {const {text}=await transport.send("CSS.getStyleSheetText",{styleSheetId:id});files[file]={text};sheets.push({file,sourceURL:header.sourceURL||"",origin:header.origin});}catch(error){sheets.push({file:null,sourceURL:header.sourceURL||"",error:String(error.message)});}
    }
    files["stylesheets/index.json"]={text:JSON.stringify(sheets,null,2)};
    files["inspection.json"]={text:JSON.stringify(inspected,null,2)};
    const shot=await transport.send("Page.captureScreenshot",{format:"png",captureBeyondViewport:false});files["viewport.png"]={base64:shot.data};
    try {const m=await transport.send("Page.getLayoutMetrics");const size=m.cssContentSize||m.contentSize;const width=Math.ceil(size.width),height=Math.min(Math.ceil(size.height),16000);if(width*height<=32_000_000){const shot=await transport.send("Page.captureScreenshot",{format:"png",captureBeyondViewport:true,clip:{x:0,y:0,width,height,scale:1}});files["full-page.png"]={base64:shot.data};inspected.fullPageClipped=height<size.height;}}catch(error){inspected.fullPageError=String(error.message);}
    if(includeMhtml){try{files["page.mhtml"]={text:(await transport.send("Page.captureSnapshot",{format:"mhtml"})).data};}catch(error){inspected.mhtmlError=String(error.message);}}
    const assets=[];let total=0;
    if(includeAssets){
      const tree=await transport.send("Page.getResourceTree");const frames=[];const visit=f=>{frames.push(f);(f.childFrames||[]).forEach(visit);};visit(tree.frameTree);
      const seen=new Set();
      for(const frame of frames)for(const resource of frame.resources||[]){
        if(!["Stylesheet","Script","Image","Font","Media"].includes(resource.type)||!/^https?:/.test(resource.url)||seen.has(resource.url))continue;
        seen.add(resource.url);
        // Only static browser resources; no cookies, storage, API responses or request headers.
        if(/\/(?:api|auth)\//i.test(new URL(resource.url).pathname))continue;
        if(assets.length>=maxAssets){assets.push({url:resource.url,status:"ASSET_LIMIT"});continue;}
        try {const body=await transport.send("Page.getResourceContent",{frameId:frame.frame.id,url:resource.url});const size=body.base64Encoded?Math.floor(body.content.length*.75):new TextEncoder().encode(body.content).length;
          if(size>maxAssetBytes||total+size>maxTotalAssetBytes){assets.push({url:resource.url,status:"SIZE_LIMIT",size});continue;}
          const file=assetName(resource.url,assets.length+1,resource.mimeType);files[file]=body.base64Encoded?{base64:body.content}:{text:body.content};total+=size;assets.push({url:resource.url,file,mime:resource.mimeType,type:resource.type,status:"CAPTURED",size});
        }catch(error){assets.push({url:resource.url,status:"RESOURCE_UNAVAILABLE",error:String(error.message)});}
      }
    }
    const metadata={schemaVersion:1,name,capturedAt:new Date().toISOString(),url:inspected.url,viewport:inspected.viewport,assetBytes:total,stylesheets:sheets.length,assets,fullPageClipped:!!inspected.fullPageClipped,missingStylesheets:sheets.filter(s=>!s.file).length,limitations:["Rendered client code only; no private backend source","Interactive states are finite captured evidence, not an exhaustive product proof","MHTML is a private local archive; keep it outside source control"]};
    files["metadata.json"]={text:JSON.stringify(metadata,null,2)};files["assets.json"]={text:JSON.stringify(assets,null,2)};
    return {metadata,files};
  }finally{unsubscribe?.();await transport.send("CSS.disable").catch(()=>{});}
}
