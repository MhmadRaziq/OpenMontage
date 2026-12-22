import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { demoTeacherCatalog,demoTeacherId } from './demo-catalog.ts';
import { readTeacherCatalog } from './profile-db.ts';
import { makeCurriculumRepository } from '../../src/data/teacher-curriculum.ts';
import type { TextbookGenerationRequest } from '../../src/data/textbook-pilot.ts';
import { GenerationError } from '../../src/lib/generation-contract.ts';
import { validateRequest } from '../service.ts';
import type { Principal } from '../curriculum/teacher-access.ts';
import type { DevelopmentGeneration } from '../../src/data/development-generation.ts';
import type { Grounding } from '../curriculum/visual-pilot.ts';
import {inspectGenerationReadiness,requireReadyPackKeys} from '../curriculum/generation-readiness.ts';
export const digest=(value: string|Uint8Array)=>createHash('sha256').update(value).digest('hex');
export function developmentProviderRequestId(input: {
 scopeRequestId: string; evidenceVersion: string; task: Grounding["context"]["task"];
 teacherId: string; requestToken: string | string[] | undefined;
}) {
 const {scopeRequestId,evidenceVersion,task,teacherId,requestToken}=input;
 const identity = (task === "worksheet" || task === "lesson_plan") && typeof requestToken === "string" && requestToken
  ? [scopeRequestId,evidenceVersion,teacherId,requestToken]
  : [scopeRequestId,evidenceVersion];
 return digest(JSON.stringify(identity));
}
export function developmentGenerationCapability(principal: Principal,enabled:boolean):DevelopmentGeneration|undefined {
 if(!enabled||process.env.NODE_ENV==='production'||principal.id!==demoTeacherId||!principal.local||principal.catalog?.localDemo?.ownerId!==principal.id)return;
 const demo=demoTeacherCatalog(readTeacherCatalog());
 return {ownerId:principal.id,assignmentId:demo.row.assignmentId,bookEditionId:demo.row.bookEditionId,mode:'guarded',subjectAssignments:[{assignmentId:demo.row.assignmentId,subjectId:demo.row.subjectId,pair:demo.pair},{assignmentId:demo.practical.id,subjectId:demo.practical.subjectId,pair:demo.practical.pair}].filter(a=>principal.teachingPairs.includes(a.pair)).map(({assignmentId,subjectId})=>({assignmentId,subjectId}))};
}
export function developmentGrounding(value:unknown,principal:Principal,enabled:boolean):Grounding {
 const capability=developmentGenerationCapability(principal,enabled);
 if(!capability)throw new GenerationError('source_unreviewed');
 const request=value as TextbookGenerationRequest|null;
 if(!request?.selection||!capability.subjectAssignments?.some(a=>a.assignmentId===request.selection.assignmentId&&a.subjectId===request.selection.subjectId))throw new GenerationError('source_missing');
 const demo=demoTeacherCatalog(readTeacherCatalog()),repo=makeCurriculumRepository(demo.tree);
 const resolved=repo.resolve(request.selection),anchor=resolved.snapshot;
 if(!anchor?.lesson||!anchor.unit||anchor.assignmentId!==request.selection.assignmentId)throw new GenerationError('source_missing');
 const input=validateRequest({...request,selection:{gradeId:anchor.grade.id,subjectId:request.selection.subjectId,semesterId:String(anchor.semester.number),unitId:anchor.unit.id,lessonId:anchor.lesson.id}});
 const stored=readFileSync(`curriculum-data/catalog/editions/${capability.bookEditionId}/extracted/pages.jsonl`,'utf8').trim().split('\n').map(line=>JSON.parse(line) as {page:number;printedPage:number|null;text:string});
 const textProvenance={sourceTextHash:digest('IMAGE_ONLY_NO_EXTRACTED_TEXT'),lessonSourceHash:digest(demo.book.file.sha256+input.config.lessonIds.join(',')),normalizationVersion:'image-only-v1',reviewVersion:null};
 const lessons=input.config.lessonIds.map(id=>{
  const unit=demo.outline.find(u=>u.lessons.some(l=>l.id===id)),lesson=unit?.lessons.find(l=>l.id===id);
  if(!unit||!lesson?.pageStart)throw new GenerationError('source_missing');
  const next=unit.lessons.filter(l=>l.pageStart>lesson.pageStart).sort((a,b)=>a.pageStart-b.pageStart)[0];
  const end=lesson.pageEnd??(next?next.pageStart-1:unit.pageEnd);
  if(!end||end<lesson.pageStart||end>demo.book.file.pageCount)throw new GenerationError('source_missing');
  const raw=stored.filter(p=>p.page>=lesson.pageStart&&p.page<=end);
  if(raw.length!==end-lesson.pageStart+1)throw new GenerationError('source_missing');
  // Damaged extracted text is excluded entirely. The rendered page is authoritative.
  const pages=raw.map(p=>({page:p.page,printedPage:p.printedPage,text:'',charCount:0,extractionQuality:'IMAGE_ONLY',glyphErrors:0,hasFigures:true}));
  return {id,unitId:unit.id,titleAr:lesson.title,status:'AUTO_EXTRACTED' as const,startPdfPage:lesson.pageStart,endPdfPage:end,startPrintedPage:raw[0].printedPage??lesson.pageStart,endPrintedPage:raw.at(-1)!.printedPage??end,confidence:'MEDIUM' as const,needsReview:true,
   pages,text:'',assignmentId:anchor.assignmentId,bookEditionId:capability.bookEditionId,fileSha256:demo.book.file.sha256,textProvenance,
   approval:{unit:unit.id,lesson:lesson.title,textApproved:false,boundaryApproved:false,boundaryHash:null,status:'UNREVIEWED',textStatus:'UNREVIEWED',boundaryStatus:'UNREVIEWED',startPdfPage:lesson.pageStart,endPdfPage:end,visualDependency:true,...textProvenance},
   sourceSpans:pages.map(p=>({pdfPage:p.page,startChar:0,endChar:0}))};
 });
 const selected=lessons.find(l=>l.id===anchor.lesson!.id);if(!selected)throw new GenerationError('source_missing');
 const pages=[...new Map(lessons.flatMap(l=>l.pages).map(p=>[p.page,p])).values()].sort((a,b)=>a.page-b.page);
 const units=demo.outline.map(u=>({id:u.id,titleAr:u.title,status:'AUTO_EXTRACTED' as const,startPdfPage:u.pageStart,endPdfPage:u.pageEnd??u.pageStart,reviewStartPdfPage:u.pageStart}));
 const identity={assignmentId:anchor.assignmentId,bookEditionId:capability.bookEditionId,pdfSha256:demo.book.file.sha256,unitId:selected.unitId,lessonIds:input.config.lessonIds,physicalPages:pages.map(p=>p.page),groundingMode:'VISUAL_ONLY' as const,sourceTextHash:textProvenance.sourceTextHash,rightsStatus:demo.book.rights,pages:pages.map(p=>({physicalPage:p.page,printedPage:p.printedPage??undefined,textSource:'NONE' as const}))};
 return {context:{task:input.task,documentType:input.documentType,config:input.config,input,anchor,lessons,pages,chunks:[],units,provenance:textProvenance},provenance:{...identity,requestId:digest(JSON.stringify([identity,input]))},lessons:lessons.map(l=>({id:l.id,title:l.titleAr,pages:l.pages.map(p=>p.page)})),pages:pages.map(p=>({physicalPage:p.page,printedPage:p.printedPage??undefined,bookEditionId:capability.bookEditionId,pdfSha256:demo.book.file.sha256,textSource:'NONE'}))};
}
export function developmentPackKeys(scope:Grounding,path:string):Record<string,string> {
 return requireReadyPackKeys(inspectGenerationReadiness(scope,path,{developmentOverride:true}));
}
