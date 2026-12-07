import {expect,type Page} from '@playwright/test';
/** Test meaningful surfaces only; a canvas/background crossing the rail is harmless. */
export async function railGeometry(page:Page){
 return page.evaluate(()=>{
  const rect=(e:Element)=>{const r=e.getBoundingClientRect();return{x:r.x,y:r.y,width:r.width,height:r.height,left:r.left,right:r.right,bottom:r.bottom};};
  const main=document.querySelector('main.workspace')!,rail=document.querySelector('.tp-rail')!;
  const surface=main.querySelector('.tp-home,.tp-tools,.library')??main.querySelector(':scope>h1')??main;
  const r=rect(rail);
  const collisions=[...main.querySelectorAll('h1,h2,h3,label,input,select,textarea,button,a,.library-card,.resource-row,.tp-tool-card,.panel')].flatMap(e=>{
   const s=getComputedStyle(e),b=rect(e);if(s.display==='none'||s.visibility==='hidden'||!b.width||!b.height)return[];
   const x=Math.min(b.right,r.right)-Math.max(b.left,r.left),y=Math.min(b.bottom,r.bottom)-Math.max(b.y,r.y);
   return x>1&&y>1?[{tag:e.tagName,class:e.className,text:e.textContent?.trim().slice(0,65),rect:b,overlap:{x,y}}]:[];
  });
  const m=rect(main),p=rect(surface);
  return{dir:document.documentElement.dir,viewport:{width:innerWidth,height:innerHeight,visualWidth:visualViewport?.width,visualHeight:visualViewport?.height,scale:visualViewport?.scale,dpr:devicePixelRatio},rail:{...r,gutter:innerWidth-r.right,zIndex:getComputedStyle(rail).zIndex,position:getComputedStyle(rail).position,radius:getComputedStyle(rail).borderRadius,inlineStart:getComputedStyle(rail).insetInlineStart,inlineEnd:getComputedStyle(rail).insetInlineEnd},headerZ:getComputedStyle(document.querySelector('.tp-header')!).zIndex,main:m,page:p,safeGap:r.left-p.right,collisions,overflow:document.documentElement.scrollWidth>innerWidth};
 });
}
export async function assertNoRailCollision(page:Page){const g=await railGeometry(page);expect(g.collisions).toEqual([]);expect(g.overflow).toBe(false);return g;}
