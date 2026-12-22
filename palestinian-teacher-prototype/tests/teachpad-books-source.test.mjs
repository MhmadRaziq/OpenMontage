import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {buildSync} from 'esbuild';
import {createRequire} from 'node:module';
import vm from 'node:vm';
const code=buildSync({stdin:{contents:`import React from 'react';import{renderToStaticMarkup}from'react-dom/server';import{OriginalBookDetails,OriginalBookReader}from'./src/features/extracted-app/original-books.js';import{BookSourceProvider}from'./src/features/extracted-app/BookSourceRuntime';const chapter={id:'lesson-1',source_id:'lesson-1',title:'درس تجريبي',chapter_title:'درس تجريبي',number:1,unitId:'unit-1',page:3,endPage:5,groundingReady:true};const data={bookId:'book-1',title:'العلوم',subject:'العلوم',grade:'الثامن',chapters:[chapter],pageCount:12,image:props=>React.createElement('img',{src:props.url,alt:props.alt}),tool:()=>{},reader:OriginalBookReader};export function render(kind='details'){return renderToStaticMarkup(React.createElement(BookSourceProvider,{value:data},React.createElement(kind==='details'?OriginalBookDetails:OriginalBookReader,kind==='details'?{book:{title:data.title,subject:data.subject,cover_image_url:'/api/curriculum/books/book-1/cover'},board:{name:'المنهاج الفلسطيني'},classItem:{name:'الثامن'},chapters:[chapter],loadingChapters:false,expandedChapterId:'lesson-1',onToggleChapter:()=>{},onBack:()=>{}}:{sourceId:kind==='book'?'__book__':'lesson-1',isExpanded:true,onClose:()=>{}})));}`,resolveDir:process.cwd(),loader:'jsx'},bundle:true,format:'cjs',platform:'node',external:['react','react-dom','react-dom/server','react/jsx-runtime','lucide-react'],write:false}).outputFiles[0].text;
const ctx={module:{exports:{}},exports:null,require:createRequire(import.meta.url),URL,URLSearchParams,console};ctx.exports=ctx.module.exports;vm.runInNewContext(code,ctx);
test('book detail and reader are extracted from fingerprinted source chunks',()=>{
 const manifest=JSON.parse(readFileSync('reference/teachpad/app-port/books-source-manifest.json','utf8'));
 for(const source of manifest.sources)assert.equal(createHash('sha256').update(readFileSync(source.file)).digest('hex'),source.sha256);
 const original=readFileSync('src/features/extracted-app/original-books.js','utf8');
 assert.match(original,/tvTurnPageForward/);assert.match(original,/\.44s cubic-bezier/);assert.match(original,/noiseBuffer/);assert.match(original,/C\.soundsEnabled/);
 assert.doesNotMatch(original,/https:\/\/teachpad\.in/);
});
test('actual source details render Arabic chapter tools with canonical lesson ids',()=>{
 const html=ctx.module.exports.render();assert.match(html,/اختر الدرس/);assert.match(html,/قراءة الدرس في الكتاب/);assert.match(html,/bg-gradient-to-br/);assert.match(html,/data-unavailable-reason="UNSUPPORTED_TOOL"/);
 assert.doesNotMatch(html,/>SELECT YOUR CHAPTER</);assert.doesNotMatch(html,/href="\/dashboard/);
 assert.match(readFileSync('src/features/extracted-app/original-books.js','utf8'),/canonicalLessonId: s2.id/);
});
test('reader uses actual PDF pages and chapter-relative pagination in source DOM',()=>{
 const chapter=ctx.module.exports.render('chapter');assert.match(chapter,/\/page\?number=3/);assert.match(chapter,/tv-content-sheet tv-pdf-sheet/);assert.match(chapter,/tv-page-indicator-text/);assert.match(chapter,/من 3/);assert.doesNotMatch(chapter.split('<style>')[0],/elif-md/);
 const book=ctx.module.exports.render('book');assert.match(book,/\/page\?number=1/);assert.match(book,/من 12/);
});
