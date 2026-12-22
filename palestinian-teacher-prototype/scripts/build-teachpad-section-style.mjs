import fs from 'node:fs';
import crypto from 'node:crypto';
import postcss from 'postcss';
const seen=new Set(),keyframes=new Set();
postcss.parse(fs.readFileSync('src/features/extracted-app/original-scoped.css','utf8')).walkRules(r=>r.selectors.forEach(s=>seen.add(s)));
postcss.parse(fs.readFileSync('src/features/extracted-app/original-scoped.css','utf8')).walkAtRules(r=>{if(/keyframes$/.test(r.name))keyframes.add(r.params);});
const manifest=JSON.parse(fs.readFileSync('reference/teachpad/app-port/section-source-manifest.json','utf8'));
const files=new Map();
for(const item of Object.values(manifest.sections)){
 const dir=item.source.replace(/page.html$/,'stylesheets/');
 for(const entry of JSON.parse(fs.readFileSync(dir+'index.json','utf8')))if(entry.file){const source=(entry.file.startsWith("stylesheets/")?dir.slice(0,-12):dir)+entry.file,css=fs.readFileSync(source,'utf8'),hash=crypto.createHash('sha256').update(css).digest('hex');if(!files.has(hash))files.set(hash,{source,css});}
}
const scope=s=>s.startsWith('.dark')?s.replace(/^\.dark/,'html[data-teachpad-app].dark'):`html[data-teachpad-app] ${s}`;
let output='/* Additional original source selectors; declarations and numeric values unchanged. */\n';const evidence=[];
for(const [sha256,{source,css}] of files){const root=postcss.parse(css),copied=[];
 root.walkAtRules(r=>{if(r.name==='font-face'||r.name==='import'||r.name==='property')r.remove();if(/keyframes$/.test(r.name)){if(keyframes.has(r.params))r.remove();else{keyframes.add(r.params);copied.push({keyframes:r.params});}}});
 root.walkRules(rule=>{
  let parent=rule.parent;while(parent){if(parent.type==='atrule'&&/keyframes$/.test(parent.name))return;parent=parent.parent;}
  const selectors=rule.selectors.filter(s=>s.includes('.')&&!/^(?:html|body|:root|\*)/.test(s)).map(scope).filter(s=>!seen.has(s));
  if(!selectors.length){rule.remove();return;}
  for(const s of selectors)seen.add(s);
  rule.selectors=selectors;copied.push({selectors,declarations:rule.nodes.filter(n=>n.type==='decl').map(d=>`${d.prop}:${d.value}${d.important?'!important':''}`)});
 });
 root.walkAtRules(r=>{if(r.nodes&&!r.nodes.length)r.remove();});
 if(copied.length){output+=root.toString()+'\n';evidence.push({source,sha256,rules:copied});}
}
fs.writeFileSync('src/features/extracted-app/sections-original.css',output);
fs.writeFileSync('reference/teachpad/app-port/section-css-manifest.json',JSON.stringify(evidence,null,2)+'\n');
console.log(`Copied ${evidence.reduce((n,e)=>n+e.rules.length,0)} missing original rules from ${evidence.length} stylesheets.`);
