import { chromium } from "playwright-core";
const account = JSON.stringify({id:"fixture-existing",email:"teacher@example.test",name:"أحمد",avatar:"",provider:"google",setup:{role:"school_teacher",school:"",step:4,completed:true,resource:null,teachingPairs:["g7/math","g8/science"]}});
const b = await chromium.launch({headless:true});
const c = await b.newContext({viewport:{width:1440,height:1000}});
await c.addInitScript((a)=>localStorage.setItem("teacher-auth-fixture",a),account);
const p = await c.newPage();
await p.goto("http://127.0.0.1:5173/app",{waitUntil:"networkidle"});
await p.waitForTimeout(600);
for (const sel of [".lux-lesson",".workspace",".lux-recent .resource-row",".lux-recent .resource-open"]) {
  const r = await p.locator(sel).first().evaluate(n=>{const c=getComputedStyle(n);const b=n.getBoundingClientRect();return {x:Math.round(b.x),w:Math.round(b.width),justify:c.justifyContent,border:c.borderTopWidth+" "+c.borderTopColor,borderBottom:c.borderBottomWidth+" "+c.borderBottomColor,pad:c.padding,display:c.display,gap:c.gap}});
  console.log(sel, JSON.stringify(r));
}
await b.close();
