import {demoTeacherCatalog} from '../../server/local/demo-catalog.ts';
import {readTeacherCatalog} from '../../server/local/profile-db.ts';
import type {TeacherTree} from '../../src/data/teacher-curriculum.ts';
/** A projection, not a parallel catalog: retain real IDs, ranges, provenance and statuses. */
export function grade11CatalogFixture(){
 const data=demoTeacherCatalog(readTeacherCatalog()),ids=new Set([data.row.assignmentId,data.practical.id]);
 const grade=data.tree.grades.find(g=>g.grade===11)!;const branch=grade.branches.find(b=>b.id===data.row.branchId)!;
 const specialization=branch.specializations.find(s=>s.id===data.row.specializationId)!;
 const tree:TeacherTree={...data.tree,grades:[{...grade,branches:[{...branch,semesters:[],specializations:[specialization]}]}],
  subjects:data.tree.subjects.filter(s=>[data.row.subjectId,data.practical.subjectId].includes(s.id)),
  books:{[data.row.bookEditionId]:data.tree.books[data.row.bookEditionId]},assignments:Object.fromEntries(Object.entries(data.tree.assignments).filter(([id])=>ids.has(id))),unavailable:[]};
 return {...data,tree};
}
