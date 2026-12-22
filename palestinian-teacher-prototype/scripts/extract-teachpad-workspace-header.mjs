import fs from 'node:fs';
import crypto from 'node:crypto';
import vm from 'node:vm';
import {transformSync} from 'esbuild';
const file='reference/teachpad/capture-runs/source-full-2026-12-10/source/lesson-plan/1440/light/assets/0020.js',source=fs.readFileSync(file,'utf8');
function close(start,open,end){let depth=0,quote=null,escaped=false;for(let i=start;i<source.length;i++){const c=source[i];if(quote){if(escaped)escaped=false;else if(c==='\\')escaped=true;else if(c===quote)quote=null;continue;}if(['"',"'",'`'].includes(c)){quote=c;continue;}if(c===open)depth++;if(c===end&&!--depth)return i+1;}throw Error('Unclosed source');}
const marker='(0,ea.jsxs)("header",{className:"jsx-86c2aed31d74b662 workspace-header"',start=source.indexOf(marker);if(start<0)throw Error('Workspace header missing');
const call=source.indexOf('("header"',start),expression=source.slice(start,close(call,'(',')'));
const style=source.indexOf('id:"86c2aed31d74b662"'),cssStart=source.indexOf('children:',style)+9,quote=source[cssStart];let cssEnd=cssStart+1,escaped=false;for(;cssEnd<source.length;cssEnd++){const c=source[cssEnd];if(escaped){escaped=false;continue;}if(c==='\\'){escaped=true;continue;}if(c===quote)break;}
const css=vm.runInNewContext(source.slice(cssStart,cssEnd+1),{}, {timeout:1000});
fs.writeFileSync('src/features/extracted-app/workspace-header-original.css',css+'\n');
const code=`import * as icons from 'lucide-react';import{workspaceJsx as ea}from'./Workspace';const um=icons,en=icons,cZ=icons,ug=icons,cB=icons,uh=icons,cH=icons,ub=icons,ux=icons;const ue={MathText:({children})=>children};export function OriginalWorkspaceHeader({title:V,label:Z,back:n,save:eg,pdf:ev,openBook,saving:u=false,canSave=true,canPrint=true,activeView='doc',changeView,expanded:k=false,toggleExpand}){const w=activeView,q=false,d=false,f=false,m=false,j=changeView,_=toggleExpand;return ${expression};}`;
fs.writeFileSync('src/features/extracted-app/original-workspace-header.js','// Mechanically extracted workspace header; source backend/export functions are not executed.\n'+transformSync(code,{loader:'js',format:'esm'}).code);
fs.writeFileSync('reference/teachpad/app-port/workspace-header-source.json',JSON.stringify({file,sha256:crypto.createHash('sha256').update(source).digest('hex'),scope:'Original workspace header and original inline stylesheet. Canonical Musaned renderer, editing and lifecycle retained.',visualVerification:'PENDING'},null,2)+'\n');
