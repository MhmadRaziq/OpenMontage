import type {CurriculumCoordinates,CurriculumRepository} from '../../data/teacher-curriculum.ts';
import type {Task} from '../../types.ts';
import type {FlowGroups} from './ToolSourceChoices.tsx';
const contextKey=(s:CurriculumCoordinates)=>JSON.stringify([s.gradeId,s.branchId??'',s.specializationId??'']);
export function curriculumToolGroups(repository:CurriculumRepository,paths:{coordinates:CurriculumCoordinates}[],scope:CurriculumCoordinates,ids:string[],task:Task,change:(s:CurriculumCoordinates)=>void,development=false):FlowGroups{
 const books=[...new Map(paths.flatMap(p=>repository.listTeacherBooks(p.coordinates).filter(b=>b.subject.id===p.coordinates.subjectId)).map(b=>[b.id,b])).values()];
 const context=repository.resolve(scope),grade=context.grade?.id??scope.gradeId;
 const current={...scope,gradeId:grade};
 const contexts=[...new Map(paths.map(p=>[contextKey(p.coordinates),p.coordinates])).values()];
 const matching=books.filter(b=>contextKey(b.coordinates)===contextKey(current));
 const subjects=[...new Map(matching.map(b=>[b.subject.id,b.subject])).values()];
 const subjectBooks=matching.filter(b=>b.subject.id===scope.subjectId);
 const book=scope.assignmentId?repository.getTeacherBook(scope.assignmentId,scope):undefined;
 const units=book?.book.units??[];
 return {
  grade:contexts.map(c=>{
   const {grade,branch,specialization}=repository.resolve(c);
   const track=[branch?.key==='general'?undefined:branch?.labelAr,specialization?.labelAr].filter(Boolean);
   const label=[grade?.labelAr,...track].filter(Boolean).join(' · ');
   return {id:contextKey(c),label,visualLabel:track.length?label:String(grade?.grade??''),selected:contextKey(c)===contextKey(current),choose:()=>change({gradeId:c.gradeId,branchId:c.branchId,specializationId:c.specializationId})};
  }),
  subject:subjects.map(s=>({id:s.id,label:s.label,selected:s.id===scope.subjectId,choose:()=>change({gradeId:current.gradeId,branchId:scope.branchId,specializationId:scope.specializationId,subjectId:s.id})})),
  book:subjectBooks.map(b=>({id:b.id,label:b.book.title,secondary:[b.subject.label,b.book.editionLabel].filter(Boolean).join(' · '),selected:b.id===scope.assignmentId,choose:()=>change({...b.coordinates,assignmentId:b.id})})),
  lesson:units.flatMap(unit=>unit.lessons.map(lesson=>({id:lesson.id,label:lesson.title,unit:{id:unit.id,label:unit.title},selected:ids.includes(lesson.id),disabled:!development&&!lesson.hasSource,choose:()=>{
   const selected=task==='lesson_plan'?[lesson.id]:ids.includes(lesson.id)?ids.filter(id=>id!==lesson.id):[...ids,lesson.id];
   const selectedUnits=units.filter(u=>u.lessons.some(l=>selected.includes(l.id))),first=selectedUnits.flatMap(u=>u.lessons.map(l=>({...l,unitId:u.id}))).find(l=>l.id===selected[0]);
   change({...scope,lessonIds:selected,unitIds:selectedUnits.map(u=>u.id),unitId:first?.unitId,lessonId:first?.id});
  }}))),
 };
}
