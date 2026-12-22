import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createRequire} from 'node:module';
import vm from 'node:vm';
import {build} from 'esbuild';
const code=(await build({stdin:{contents:`import React from'react';import{renderToStaticMarkup}from'react-dom/server';import{ToolFlow}from'./src/features/extracted-app/ToolFlow';import{SourceWorkspace}from'./src/features/extracted-app/Workspace';const choice={id:'owned',label:'درس فلسطيني',selected:true,choose:()=>{}};const groups={grade:[{...choice,label:'الثامن'}],subject:[{...choice,label:'العلوم'}],book:[{...choice,label:'كتاب العلوم'}],lesson:[choice]};const config={rows:[{type:'mcq',enabled:true,count:4,marks:1},{type:'true_false',enabled:true,count:3,marks:1},{type:'short',enabled:true,count:3,marks:2},{type:'problem',enabled:false,count:2,marks:3}],target:13,duration:45,difficulty:'متوازن',approach:'تفاعلي',instructions:'',lessonIds:['owned']};export function renderWorkspace(canPrint=false){return renderToStaticMarkup(React.createElement(SourceWorkspace,{title:'وثيقة فلسطينية',label:'ورقة عمل',back:()=>{},save:()=>{},pdf:()=>{},busy:false,canSave:true,canPrint},React.createElement('p',{},'محتوى المستند المعتمد')));}export function render(tool,step){return renderToStaticMarkup(React.createElement(ToolFlow,{tool,step,groups,config,setConfig:()=>{},back:()=>{},next:()=>{},previous:()=>{},assistant:()=>{},generate:['worksheet','lesson_plan'].includes(tool)?()=>{}:undefined}));}`,resolveDir:process.cwd(),loader:'jsx'},bundle:true,format:'cjs',platform:'node',write:false,loader:{'.css':'empty'},external:['react','react-dom','react-dom/server','react/jsx-runtime','lucide-react'],plugins:[{name:'vite-json-globs-for-ssr-test',setup(build){build.onLoad({filter:/extracted-app\/.*\.tsx$/},args=>{let contents=fs.readFileSync(args.path,'utf8');contents=contents.replace(/import\.meta\.glob(?:<[^>]+>)?\(([^)]+)\)/g,(_all,argsText)=>{const file=/['"]([^'"]+\.json)['"]/.exec(argsText)?.[1];if(!file)throw Error('Unexpected glob');return JSON.stringify({[file]:JSON.parse(fs.readFileSync(path.resolve(path.dirname(args.path),file),'utf8'))});});return {contents,loader:'tsx'};});}}]})).outputFiles[0].text;
const context={module:{exports:{}},exports:null,require:createRequire(import.meta.url),URL,URLSearchParams,console};context.exports=context.module.exports;vm.runInNewContext(code,context);
test('all eleven extracted steps render Arabic with owned curriculum and no foreign actions',()=>{
 for(const tool of ['worksheet','lesson_plan','notes','presentation','activity'])for(const step of tool==='presentation'?[1,2,3]:[1,2]){
  const html=context.module.exports.render(tool,step),visible=html.replace(/<[^>]*>/g,' ');
  assert.match(html,/data-tool-action="(?:step_next|generate)"/);assert.doesNotMatch(html,/href="\/(?:dashboard|elif)/);assert.doesNotMatch(visible,/Ganita|Large Numbers|Hindi|Urdu|Customize|Generate |Class \/ Grade|Classroom|selected:/,`${tool}/${step}`);
  if(step===1)assert.match(visible,/درس فلسطيني/);
  if(['notes','presentation','activity'].includes(tool))assert.match(html,/data-unavailable-reason="TOOL_NOT_IMPLEMENTED"/);
 }
});

test('original workspace header binds own save/PDF policy and retains the canonical content outlet',()=>{
 const html=context.module.exports.renderWorkspace(false);assert.match(html,/workspace-header/);assert.match(html,/document_save/);assert.match(html,/document_pdf/);assert.match(html,/حفظ كمسودة/);assert.match(html,/محتوى المستند المعتمد/);assert.match(html,/<button[^>]*data-elif-action="document_pdf"[^>]*disabled/);assert.doesNotMatch(html,/NCERT Textbook|Export PDF|Close workspace/);
 const printable=context.module.exports.renderWorkspace(true);assert.doesNotMatch(printable,/<button[^>]*data-elif-action="document_pdf"[^>]*disabled/);
});
