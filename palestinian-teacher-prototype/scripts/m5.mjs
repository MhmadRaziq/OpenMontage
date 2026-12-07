import { chromium } from "playwright-core";
const account = JSON.stringify({id:"fixture-existing",email:"teacher@example.test",name:"أحمد",avatar:"",provider:"google",setup:{role:"school_teacher",school:"",step:4,completed:true,resource:null,teachingPairs:["g7/math","g8/science"]}});
const b = await chromium.launch({headless:true});
const c = await b.newContext({viewport:{width:1440,height:1000}});
await c.addInitScript((a)=>localStorage.setItem("teacher-auth-fixture",a),account);
const p = await c.newPage();
await p.goto("http://127.0.0.1:5173/app",{waitUntil:"networkidle"});
await p.waitForTimeout(500);
const r = await p.evaluate(()=>{
  const el=document.elementFromPoint(720,855);
  if(!el) return null;
  const cs=getComputedStyle(el);
  const b=el.getBoundingClientRect();
  return {tag:el.tagName,cls:el.className?.toString().slice(0,60),borderBottom:cs.borderBottomWidth+" "+cs.borderBottomColor,borderTop:cs.borderTopWidth+" "+cs.borderTopColor,bg:cs.backgroundColor,rect:[Math.round(b.x),Math.round(b.y),Math.round(b.width),Math.round(b.height)]};
});
console.log(JSON.stringify(r));
await b.close();
