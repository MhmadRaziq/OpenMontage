import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import type { TeacherTree } from '../../src/data/teacher-curriculum.ts';
import { encodeTeachingPath } from '../../src/data/teacher-curriculum.ts';

export const demoTeacherId = 'local-teacher-1';
export const demoNotice = 'حساب تجريبي بكتاب أرشيفي؛ اعتماد الكتاب للعام الحالي غير مؤكد. المستندات أمثلة محلية وليست نتائج توليد أو مراجعات بشرية فعلية.';
const read = <T>(path: string) => JSON.parse(readFileSync(path, 'utf8')) as T;
type Outline = { id:string; title:string; pageStart:number; pageEnd:number|null; lessons:Outline[] };
/** Read the existing archival assignment; never change the production publication or its flags. */
export function demoTeacherCatalog(current: TeacherTree) {
 const rows=read<{grade:number;branchId:string;specializationId:string;subjectId:string;title:string;assignmentId:string;bookEditionId:string;semesterScope:string;currentApplicability:string;archivedOfficialFile:string}[]>('curriculum-data/catalog/assignments.json');
 const row=rows.find(r=>r.grade===11&&r.specializationId==='specialization-mobile-applications'&&r.semesterScope==='annual');
 if(!row||row.currentApplicability!=='CURRENT_UNCONFIRMED')throw Error('demo_catalog_scope_unavailable');
 const books=read<Record<string,{title:string;canonicalUrl:string;rights:string;file:{sha256:string;path:string;pageCount:number}}>>('curriculum-data/catalog/books.json');
 const book=books[row.bookEditionId];
 const seed=read<{outlines:Record<string,Outline[]>}>('curriculum-final/DATABASE-SEED.json');
 const outline=seed.outlines[row.bookEditionId];
 if(!book?.file||!outline?.length)throw Error('demo_catalog_source_unavailable');
 const pdf=readFileSync('curriculum-data/'+book.file.path);
 if(pdf.subarray(0,4).toString()!=='%PDF'||createHash('sha256').update(pdf).digest('hex')!==book.file.sha256)throw Error('demo_catalog_file_mismatch');
 const grade=current.grades.find(g=>g.grade===row.grade)!;
 const branch=grade.branches.find(b=>b.id===row.branchId)!;
 const subject=read<Record<string,string>>('curriculum-data/catalog/subjects.json')[row.subjectId];
 if(!grade||!branch||!subject)throw Error('demo_catalog_labels_unavailable');
 const mapping=read<{mappings:{id:string;subjectId:string;subjectLabelAr:string;grade:number;specializationId:string;sourceAssignmentId:string;mappingOrigin:string}[]}>('curriculum-data/catalog/subject-book-mappings.json').mappings.find(m=>m.sourceAssignmentId===row.assignmentId&&m.grade===row.grade&&m.specializationId===row.specializationId);
 if(!mapping)throw Error('practical_subject_mapping_missing');
 const practicalCoordinates={gradeId:grade.id,branchId:branch.id,specializationId:row.specializationId,semester:0,subjectId:mapping.subjectId,assignmentId:mapping.id};
 const practical={...mapping,coordinates:practicalCoordinates,pair:encodeTeachingPath(practicalCoordinates),bookEditionId:row.bookEditionId};
 const term={number:0,label:'سنوي — الفصلان',subjects:[{id:row.subjectId,bookIds:[row.bookEditionId],assignmentIds:[row.assignmentId]},
  {id:practical.subjectId,bookIds:[row.bookEditionId],assignmentIds:[practical.id]}]};
 const tree:TeacherTree={...current,localDemo:{ownerId:demoTeacherId,notice:demoNotice,defaultSubjectId:row.subjectId},
  subjects:[...current.subjects.filter(s=>s.id!==row.subjectId&&s.id!==practical.subjectId),{id:row.subjectId,label:subject},{id:practical.subjectId,label:practical.subjectLabelAr}],
  grades:current.grades.map(g=>g.id!==grade.id?g:{...g,branches:g.branches.map(b=>b.id!==branch.id?b:{...b,specializations:[...b.specializations,{id:row.specializationId,labelAr:subject,semesters:[term]}]})}),
  books:{...current.books,[row.bookEditionId]:{id:row.bookEditionId,title:book.title,rights:book.rights,current_status:'CURRENT_UNCONFIRMED',file_verified:true,current_applicability_verified:false,
   units:outline.map(u=>({id:u.id,title:u.title,pageEnd:u.pageEnd??undefined,review:'AUTO_EXTRACTED',lessons:u.lessons.map(l=>({id:l.id,title:l.title,review:'AUTO_EXTRACTED',hasSource:false,pageStart:l.pageStart,...(l.pageEnd?{pageEnd:l.pageEnd}:{})}))}))}},
  assignments:{...current.assignments,[row.assignmentId]:{bookEditionId:row.bookEditionId,currentApplicability:'CURRENT_UNCONFIRMED',officialPdfUrl:book.canonicalUrl,provenance:[]},[practical.id]:{bookEditionId:row.bookEditionId,currentApplicability:'CURRENT_UNCONFIRMED',officialPdfUrl:book.canonicalUrl,provenance:[],sourceAssignmentId:row.assignmentId,mappingOrigin:'OPERATOR_SUBJECT_CLASSIFICATION'}}};
 const coordinates={gradeId:grade.id,branchId:branch.id,specializationId:row.specializationId,semester:0,subjectId:row.subjectId,assignmentId:row.assignmentId};
 return {tree,row,book,outline,coordinates,pair:encodeTeachingPath(coordinates),practical};
}
