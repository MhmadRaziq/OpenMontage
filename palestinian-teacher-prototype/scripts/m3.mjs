import { chromium } from "playwright-core";
const account = JSON.stringify({id:"fixture-existing",email:"teacher@example.test",name:"أحمد",avatar:"",provider:"google",setup:{role:"school_teacher",school:"",step:4,completed:true,resource:null,teachingPairs:["g7/math","g8/science"]}});
const b = await chromium.launch({headless:true});
const c = await b.newContext({viewport:{width:1440,height:1000}});
await c.addInitScript((a)=>localStorage.setItem("teacher-auth-fixture",a),account);
const p = await c.newPage();
await p.goto("http://127.0.0.1:5173/app",{waitUntil:"networkidle"});
await p.waitForTimeout(600);
for (const [x,y] of [[600,890],[600,889],[10,600],[1367,600],[200,889]]) {
  const r = await p.evaluate(([x,y])=>{const el=document.elementFromPoint(x,y); if(!el) return null; const cs=getComputedStyle(el); const b=el.getBoundingClientRect(); return {tag:el.tagName,cls:el.className?.toString().slice(0,60),bg:cs.backgroundColor,border:cs.borderTopWidth+" "+cs.borderTopColor,outline:cs.outline,rect:[Math.round(b.x),Math.round(b.y),Math.round(b.width),Math.round(b.height)]};},[x,y]);
  console.log(x,y,JSON.stringify(r));
}
const continueMargin = await p.locator(".lux-continue").evaluate(n=>{const c=getComputedStyle(n);return {ms:c.marginInlineStart,me:c.marginInlineEnd,ml:c.marginLeft,mr:c.marginRight}});
console.log("continue",continueMargin);
await b.close();
