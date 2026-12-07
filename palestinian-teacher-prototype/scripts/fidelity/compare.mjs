import { chromium } from '@playwright/test';
import { readFile, mkdir, access } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
const [reference,production,output]=process.argv.slice(2);
if(!reference||!production||!output) throw Error('Usage: node scripts/fidelity/compare.mjs REFERENCE PRODUCTION OUTPUT');
if([reference,production].some(p=>resolve(p)===resolve(output))) throw Error('Source overwrite prohibited');
try{await access(output);throw Error('Output exists; choose a new filename');}catch(e){if(e.code!=='ENOENT')throw e;}
const images=await Promise.all([reference,production].map(async p=>'data:image/'+(/\.jpe?g$/i.test(p)?'jpeg':'png')+';base64,'+(await readFile(p)).toString('base64')));
const browser=await chromium.launch();
try{
 const page=await browser.newPage({deviceScaleFactor:1,viewport:{width:1440,height:1000}});
 await page.setContent('<body style="margin:0"><canvas></canvas></body>');
 await page.evaluate(async images=>{
  const [a,b]=await Promise.all(images.map(src=>new Promise((ok,no)=>{const i=new Image();i.onload=()=>ok(i);i.onerror=no;i.src=src;})));
  const c=document.querySelector('canvas');c.width=a.width+b.width;c.height=Math.max(a.height,b.height)+34;
  const ctx=c.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(a,0,34);ctx.drawImage(b,a.width,34);
  ctx.fillStyle='black';ctx.font='14px sans-serif';ctx.fillText(`Reference ${a.width}x${a.height} original pixels`,8,22);ctx.fillText(`Production ${b.width}x${b.height} original pixels`,a.width+8,22);
 },images);
 await mkdir(dirname(output),{recursive:true});await page.locator('canvas').screenshot({path:output});
}finally{await browser.close();}
