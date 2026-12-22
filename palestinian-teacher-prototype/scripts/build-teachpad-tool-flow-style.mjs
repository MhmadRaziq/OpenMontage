import fs from 'node:fs';
import postcss from 'postcss';
import crypto from 'node:crypto';
const seen=new Set(),keyframes=new Set();
for(const file of ['original-scoped.css','sections-original.css']){const css=postcss.parse(fs.readFileSync('src/features/extracted-app/'+file,'utf8'));css.walkRules(r=>r.selectors.forEach(s=>seen.add(s)));css.walkAtRules(r=>{if(/keyframes$/.test(r.name))keyframes.add(r.params);});}
const manifest=JSON.parse(fs.readFileSync('reference/teachpad/app-port/tool-flow-sources.json','utf8'));
const used=new Set();
function collect(n){if(!n||typeof n!=='object')return;if(n.props?.class)for(const token of n.props.class.split(/\s+/))used.add(token);for(const c of n.children??[])collect(c);if(n.choiceTemplates)Object.values(n.choiceTemplates).forEach(collect);}
Object.values(JSON.parse(fs.readFileSync('src/features/extracted-app/tool-flows.json','utf8'))).forEach(collect);
const usedSelector=s=>{const classes=[...s.matchAll(/\.((?:\\.|[\w-])+)/g)].map(m=>m[1].replace(/\\(.)/g,'$1'));return classes.length>0&&classes.every(c=>c==='dark'||used.has(c));};
const copied=[],files=new Set();let output='/* Original tool-flow CSS. Selector scoping only; declarations unchanged. */\n';
for(const entry of Object.values(manifest)){
 const folder=entry.file.endsWith('.js')?entry.file.replace(/assets\/[^/]+$/,''):entry.file.replace(/page.html$/,'');
 for(const asset of JSON.parse(fs.readFileSync(folder+'metadata.json','utf8')).assets??[]){
  if(!asset.file)continue;const file=folder+asset.file;
  if(asset.mime==='text/css'&&!files.has(file)){
   files.add(file);const original=fs.readFileSync(file,'utf8'),css=postcss.parse(original);
   css.walkAtRules(r=>{if(['font-face','import','property'].includes(r.name))r.remove();if(/keyframes$/.test(r.name)){if(keyframes.has(r.params))r.remove();else keyframes.add(r.params);}});
   css.walkRules(r=>{let p=r.parent;while(p){if(p.type==='atrule'&&/keyframes$/.test(p.name))return;p=p.parent;}const selectors=r.selectors.filter(s=>s.includes('.')&&usedSelector(s)&&!/^(?:html|body|:root|\*)/.test(s)).map(s=>s.startsWith('.dark')?s.replace(/^\.dark/,'html[data-teachpad-app].dark'):`html[data-teachpad-app] ${s}`).filter(s=>!seen.has(s));if(!selectors.length){r.remove();return;}r.selectors=selectors;selectors.forEach(s=>seen.add(s));});
   css.walkAtRules(r=>{if(r.nodes&&!r.nodes.length)r.remove();});if(css.toString().trim()){output+=css.toString()+'\n';copied.push({file,sha256:crypto.createHash('sha256').update(original).digest('hex')});}
  }
  if(asset.mime?.startsWith('image/')){const url=new URL(asset.url),name=url.pathname==='/_next/image'?new URLSearchParams(url.search).get('url'):url.pathname;if(!name?.startsWith('/assets/'))continue;const target='public/teachpad-app'+name;if(!fs.existsSync(target)){fs.mkdirSync(target.slice(0,target.lastIndexOf('/')),{recursive:true});fs.copyFileSync(file,target);}}
 }
}
fs.writeFileSync('src/features/extracted-app/tool-flow-original.css',output);fs.writeFileSync('reference/teachpad/app-port/tool-flow-css-sources.json',JSON.stringify(copied,null,2)+'\n');console.log('Copied source CSS from',copied.length,'files.');
