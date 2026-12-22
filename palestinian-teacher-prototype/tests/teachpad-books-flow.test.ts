import {test} from 'node:test';
import assert from 'node:assert/strict';
import {bookChapters,bookTool,readerScope,type BookDetailsData} from '../src/features/extracted-app/book-flow.ts';
const lesson=(id:string,page?:number,endPage?:number)=>({id,title:'عنوان مشترك',page,endPage,groundingReady:true});
test('book flow retains canonical unit and lesson identities despite duplicate Arabic titles',()=>{
 const details:BookDetailsData={pageCount:40,units:[{id:'unit-a',title:'أ',lessons:[lesson('one',3,9),lesson('two',10,23)]},{id:'unit-b',title:'ب',lessons:[lesson('three',24,40)]}]};
 const chapters=bookChapters(details);
 assert.deepEqual(chapters.map(c=>[c.id,c.source_id,c.unitId,c.number,c.page,c.endPage]),[['one','one','unit-a',1,3,9],['two','two','unit-a',2,10,23],['three','three','unit-b',3,24,40]]);
 assert.deepEqual(readerScope(chapters,40,'two'),{startPage:10,pageCount:14});
 assert.deepEqual(readerScope(chapters,40,'__book__'),{startPage:1,pageCount:40});
 assert.equal(readerScope(chapters,40,'unknown'),null);
});
test('missing or invalid page coordinates cannot become an invented chapter preview',()=>{
 const chapters=bookChapters({pageCount:10,units:[{id:'u',title:'وحدة',lessons:[lesson('one',2),lesson('missing'),lesson('nan',NaN),lesson('outside',99)]}]});
 for(const c of chapters)assert.equal(readerScope(chapters,10,c.id),null);
 assert.deepEqual(bookChapters(null),[]);
});
test('book tools select existing canonical document contracts and reject source-only generators',()=>{
 assert.equal(bookTool('/dashboard/worksheets/new'),'worksheet');
 assert.equal(bookTool('/dashboard/lesson-plans/new'),'lesson_plan');
 assert.equal(bookTool('/dashboard/notes-generator'),'exam');
 for(const p of ['/dashboard/presentation-generator','/dashboard/activity-generator','/unknown'])assert.equal(bookTool(p),null);
});
