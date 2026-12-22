import fs from 'node:fs';
import vm from 'node:vm';
import * as t from 'react/jsx-runtime';
import * as icons from 'lucide-react';
import {renderToStaticMarkup} from 'react-dom/server';
import crypto from 'node:crypto';
const file='reference/teachpad/capture-runs/source-full-2026-12-10/source/presentation/1440/light/assets/0018.js',source=fs.readFileSync(file,'utf8');
function end(start,open,close){let depth=0,quote=null,escaped=false;for(let i=start;i<source.length;i++){const c=source[i];if(quote){if(escaped)escaped=false;else if(c==='\\')escaped=true;else if(c===quote)quote=null;continue;}if(['"',"'",'`'].includes(c)){quote=c;continue;}if(c===open)depth++;if(c===close&&!--depth)return i+1;}throw Error('Unclosed source fragment');}
const array=source.indexOf('O=[')+2,themes=vm.runInNewContext(source.slice(array,end(array,'[',']')),{}, {timeout:1000});
const start=source.indexOf('(0,t.jsxs)("div"',source.indexOf('3===eq&&')),call=source.indexOf('("div"',start),fragment=source.slice(start,end(call,'(',')'));
const element=vm.runInNewContext(fragment,{t,O:themes,eI:'Light',e$:()=>{},eR:()=>{},ts:()=>{},ti:false,e2:false,tm:()=>{},F:{cn:(...v)=>v.filter(Boolean).join(' ')},i:icons,g:icons,o:icons},{timeout:1000});
fs.mkdirSync('reference/teachpad/app-port/compiled-fragments',{recursive:true});fs.writeFileSync('reference/teachpad/app-port/compiled-fragments/presentation-theme.html',renderToStaticMarkup(element));
fs.writeFileSync('reference/teachpad/app-port/compiled-fragments/presentation-theme-source.json',JSON.stringify({file,sha256:crypto.createHash('sha256').update(source).digest('hex'),url:'https://teachpad.in/dashboard/presentation-generator',adaptation:'Pure third-step JSX expression and theme registry rendered offline with original icon equivalents. No hooks, queries, backend, tracking or provider functions executed.'},null,2)+'\n');
