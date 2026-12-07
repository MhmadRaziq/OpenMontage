import { chromium } from "playwright-core";
const account = JSON.stringify({id:"fixture-existing",email:"teacher@example.test",name:"أحمد",avatar:"",provider:"google",setup:{role:"school_teacher",school:"",step:4,completed:true,resource:null,teachingPairs:["g7/math","g8/science"]}});
const b = await chromium.launch({headless:true});
const c = await b.newContext({viewport:{width:1440,height:1000}});
await c.addInitScript((a)=>localStorage.setItem("teacher-auth-fixture",a),account);
const p = await c.newPage();
await p.goto("http://127.0.0.1:5173/app",{waitUntil:"networkidle"});
await p.waitForTimeout(500);
// scan y 800-880 at several x for colored borders
for (let y=800;y<=880;y+=4){
  for (const x of [30,720,1300]){
    const r = await p.evaluate(([x,y])=>{
      const el=document.elementFromPoint(x,y);
      if(!el) return null;
      const cs=getComputedStyle(el);
      const b=el.getBoundingClientRect();
      const borderCols=[cs.borderBottomColor,cs.borderTopColor].filter(c=>c!=="rgba(0, 0, 0, 0)"&&c!=="rgb(27, 35, 48)");
      return borderCols.length?{tag:el.tagName,cls:el.className?.toString().slice(0,40),bb:cs.borderBottomWidth+" "+cs.borderBottomColor,bt:cs.borderTopWidth+" "+cs.borderTopColor,rect:[Math.round(b.x),Math.round(b.y),Math.round(b.width),Math.round(b.height)]}:null;
    },[x,y]);
    if(r) console.log(y,x,JSON.stringify(r));
  }
}
await b.close();
