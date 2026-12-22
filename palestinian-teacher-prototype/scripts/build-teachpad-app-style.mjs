import fs from 'node:fs';
import crypto from 'node:crypto';
import postcss from 'postcss';
const sources=['039.css','038.css','040.css','elif/044.css','elif/045.css','elif/047.css','elif/048.css'];
const manifest=[];
let output='/* Mechanically scoped original TeachPad CSS. Declarations and keyframes are unchanged. */\n';
for(const name of sources){
 const source=name.startsWith("elif/")?`reference/teachpad/live/elif/stylesheets/${name.slice(5)}`:`reference/teachpad/live/dashboard/stylesheets/${name}`;
 const css=fs.readFileSync(source,'utf8');
 const root=postcss.parse(css);
 root.walkRules(rule=>{
  let parent=rule.parent;
  while(parent){if(parent.type==='atrule'&&/keyframes$/.test(parent.name))return;parent=parent.parent;}
  rule.selectors=rule.selectors.map(selector=>{
   if(selector.includes(':root'))return selector.replace(/:root/g,'html[data-teachpad-app]');
   if(/^html(?=[\s.:#\[]|$)/.test(selector))return selector.replace(/^html/,'html[data-teachpad-app]');
   if(/^\.dark(?=[\s.:#\[]|$)/.test(selector))return selector.replace(/^\.dark/,'html[data-teachpad-app].dark');
   // Reset captured nodes only, without erasing controls in the live generation outlet.
   // :where keeps the reset below the source utility classes while defeating legacy page margins.
   if(!/[.#]/.test(selector)) {
    if(selector==='*')return 'html[data-teachpad-app] :where(*)[data-source-node]';
    if(/^::?(before|after|backdrop)$/.test(selector))return `html[data-teachpad-app] [data-source-node]${selector}`;
    return `html[data-teachpad-app] :where(${selector})[data-source-node]`;
   }
   return `html[data-teachpad-app] ${selector}`;
  });
 });
 output+=root.toString()+'\n';
 fs.copyFileSync(source,`public/teachpad-app/${name.replace("/","-")}`);
 manifest.push({source,sha256:crypto.createHash('sha256').update(css).digest('hex'),adaptation:'Selector prefix only; declarations and keyframes unchanged'});
}
fs.writeFileSync('src/features/extracted-app/original-scoped.css',output);
fs.writeFileSync('reference/teachpad/app-port/css-manifest.json',JSON.stringify(manifest,null,2)+'\n');

// Extract the sound engine only. Captured analytics/auth/job-polling modules never run.
const {default:vm}=await import('node:vm');
const soundChunk='output/teachpad.in/assets/js/33sn095iax8l0-ce9214f7.js';
const isolated={TURBOPACK:[]};vm.runInNewContext(fs.readFileSync(soundChunk,'utf8'),isolated);
for(const chunk of isolated.TURBOPACK)for(let i=1;i<chunk.length;i++)if(typeof chunk[i]==='function'&&String(chunk[i]).includes('AudioContext')){
 const factory=String(chunk[i]);
 fs.writeFileSync('src/features/extracted-app/original-sound.js',`// Original TeachPad Web Audio module factory; function body unchanged.\n// Only Turbopack exports are adapted. No tracking, auth or remote code.\nconst factory = ${factory};\nconst exports={};\nfactory({s(entries){for(let i=0;i<entries.length;i+=3)exports[entries[i]]=entries[i+2];}});\nexport const soundsEnabled=exports.soundsEnabled;\nexport const setSoundsEnabled=exports.setSoundsEnabled;\nexport const playCue=exports.playCue;\nexport const noteGesture=exports.noteGesture;\nexport default exports;\n`);
 fs.writeFileSync('reference/teachpad/app-port/sound-manifest.json',JSON.stringify({source:soundChunk,moduleId:chunk[i-1],factorySha256:crypto.createHash('sha256').update(factory).digest('hex'),adaptation:'Turbopack exports only; Web Audio synthesis and cue parameters unchanged'},null,2)+'\n');
}
