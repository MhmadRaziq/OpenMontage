import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import postcss from 'postcss';
import {bookChapters} from '../src/features/extracted-app/book-flow.ts';
import {bindQuestionLayouts,sourceNodes} from '../src/features/extracted-app/tool-flow-bindings.ts';
import {curriculumToolGroups} from '../src/features/extracted-app/tool-curriculum.ts';
import {makeCurriculumRepository,type TeacherTree,type CurriculumCoordinates} from '../src/data/teacher-curriculum.ts';
import type {SourceNode} from '../src/features/extracted-app/Source.tsx';
import type {Config} from '../src/types.ts';
const flows=JSON.parse(readFileSync('src/features/extracted-app/tool-flows.json','utf8')) as Record<string,SourceNode>;
const config:Config={rows:[{type:'mcq',enabled:false,count:3,marks:1},{type:'problem',enabled:true,count:2,marks:3}],lessonIds:[],target:6,duration:45,difficulty:'متوازن',instructions:'',approach:'تفاعلي'};
test('all five source tools have fingerprinted steps and original CSS declarations',()=>{
 assert.equal(Object.keys(flows).length,18);
 const manifest=JSON.parse(readFileSync('reference/teachpad/app-port/tool-flow-sources.json','utf8'));
 for(const value of Object.values(manifest) as {file:string;sha256:string;url:string}[]){assert.equal(new URL(value.url).hostname,'teachpad.in');assert.equal(createHash('sha256').update(readFileSync(value.file)).digest('hex'),value.sha256);}
 const declarations=new Set<string>();for(const source of JSON.parse(readFileSync('reference/teachpad/app-port/tool-flow-css-sources.json','utf8'))){assert.equal(createHash('sha256').update(readFileSync(source.file)).digest('hex'),source.sha256);postcss.parse(readFileSync(source.file,'utf8')).walkDecls(d=>{declarations.add(`${d.prop}:${d.value}`);});}
 postcss.parse(readFileSync('src/features/extracted-app/tool-flow-original.css','utf8')).walkDecls(d=>assert.ok(declarations.has(`${d.prop}:${d.value}`)));
});
test('worksheet expanded/collapsed controls use the actual source row trees and retain canonical counter ownership',()=>{
 const before=JSON.stringify(flows['worksheet:2']),result=bindQuestionLayouts(flows['worksheet:2'],config),nodes=sourceNodes(result);
 const mcq=nodes.find(n=>n.props['data-question-row']==='mcq')!,problem=nodes.find(n=>n.props['data-question-row']==='application_based_questions')!;
 assert.equal(mcq.tag,'button');assert.equal(problem.tag,'div');
 const counters=sourceNodes(problem).filter(n=>n.props['data-tool-action']==='count_input');assert.equal(counters.length,2);assert.deepEqual(counters.map(c=>c.props['data-count-field']),['count','marks']);
 assert.ok(counters.every(c=>c.props['data-question-choice']==='application_based_questions'));
 assert.equal(JSON.stringify(flows['worksheet:2']),before);
});
test('production source choices preserve owned grade/branch/specialization and multi-unit IDs',()=>{
 const tree=JSON.parse(readFileSync('curriculum-final/TEACHER-LIBRARY-TREE.json','utf8')) as TeacherTree;
 const repository=makeCurriculumRepository(tree),path=repository.teachingPath('g8/science')!;
 const book=repository.listTeacherBooks(path.coordinates).find(b=>b.subject.id==='science')!;assert.ok(book);
 tree.books[book.book.id].units=[{id:'unit-a',title:'وحدة أ',review:'HUMAN_REVIEWED',lessons:[{id:'lesson-a',title:'درس أ',review:'HUMAN_REVIEWED',hasSource:true}]},{id:'unit-b',title:'وحدة ب',review:'HUMAN_REVIEWED',lessons:[{id:'lesson-b',title:'درس ب',review:'HUMAN_REVIEWED',hasSource:true}]}];
 let selected:CurriculumCoordinates={...book.coordinates,assignmentId:book.id};
 const originalGroups=curriculumToolGroups(repository,[path],selected,[],'worksheet',next=>{selected=next;},true);
 assert.equal(originalGroups.grade.length,1);assert.ok(originalGroups.book.length>=1);
 const lessons=book.book.units.flatMap(u=>u.lessons.map(l=>({id:l.id,unitId:u.id})));
 assert.equal(lessons.length,2);
 {
  const groups=curriculumToolGroups(repository,[path],selected,[lessons[0].id],'worksheet',next=>{selected=next;},true);
  groups.lesson.find(l=>l.id===lessons[1].id)!.choose();
  assert.deepEqual(selected.lessonIds,[lessons[0].id,lessons[1].id]);assert.equal(selected.assignmentId,book.id);assert.equal(selected.branchId,book.coordinates.branchId);assert.equal(selected.specializationId,book.coordinates.specializationId);
 }
 assert.deepEqual(bookChapters(null),[]);
});

test('vocational context changes retain branch and specialization through book selection',()=>{
 const tree=JSON.parse(readFileSync('curriculum-final/TEACHER-LIBRARY-TREE.json','utf8')) as TeacherTree;
 const grade=tree.grades.find(g=>g.grade===11)!,branch=grade.branches.find(b=>b.key==='industrial')!;
 assert.ok(branch);const term=branch.semesters[0],subject=term.subjects[0];
 branch.specializations.push({id:'fixture-specialization',labelAr:'تخصص اختباري',semesters:[structuredClone(term)]});
 const repository=makeCurriculumRepository(tree),coordinates:CurriculumCoordinates={gradeId:grade.id,branchId:branch.id,specializationId:'fixture-specialization',subjectId:subject.id};
 let next:CurriculumCoordinates={};
 let groups=curriculumToolGroups(repository,[{coordinates}],coordinates,[],'worksheet',scope=>{next=scope;},true);
 groups.grade[0].choose();assert.equal(next.branchId,branch.id);assert.equal(next.specializationId,'fixture-specialization');
 groups=curriculumToolGroups(repository,[{coordinates}],coordinates,[],'worksheet',scope=>{next=scope;},true);
 assert.equal(groups.subject.length,1);groups.subject[0].choose();assert.equal(next.subjectId,subject.id);assert.equal(next.specializationId,'fixture-specialization');
 groups.book[0].choose();assert.equal(next.branchId,branch.id);assert.equal(next.specializationId,'fixture-specialization');assert.ok(next.assignmentId);assert.equal(next.semester,term.number);
});
