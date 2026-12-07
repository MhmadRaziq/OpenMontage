import { chromium } from "playwright-core";
const account = JSON.stringify({id:"fixture-existing",email:"teacher@example.test",name:"أحمد",avatar:"",provider:"google",setup:{role:"school_teacher",school:"",step:4,completed:true,resource:null,teachingPairs:["g7/math","g8/science"]}});
const b = await chromium.launch({headless:true});
const c = await b.newContext({viewport:{width:1440,height:1000}});
await c.addInitScript((a)=>localStorage.setItem("teacher-auth-fixture",a),account);
const p = await c.newPage();
await p.goto("http://127.0.0.1:5173/app",{waitUntil:"networkidle"});
await p.waitForTimeout(600);
const box = async (sel)=>{
  const el=p.locator(sel).first();
  if(!(await el.count())) return "MISSING";
  return await el.evaluate(n=>{const b=n.getBoundingClientRect();const cs=getComputedStyle(n);return {x:Math.round(b.x),y:Math.round(b.y),w:Math.round(b.width),h:Math.round(b.height),display:cs.display,gridCols:cs.gridTemplateColumns,overflow:cs.overflow,maxBlock:cs.maxBlockSize,minBlock:cs.minBlockSize}});
};
for (const s of [".home-feature.lux-today",".lux-today-main",".lux-new",".lux-lesson",".lux-section:nth-of-type(2)",".lux-recent",".lux-recent .resource-row",".lux-library",".lux-quick","main.workspace"]) {
  console.log(s, JSON.stringify(await box(s)));
}
// check if shell-polish max-block-size applies
const hf = await p.locator(".home-feature.lux-today").evaluate(n=>{const cs=getComputedStyle(n);return {maxBlock:cs.maxBlockSize,minBlock:cs.minBlockSize,display:cs.display,overflow:cs.overflow}});
console.log("HERO computed", JSON.stringify(hf));
await b.close();
