import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';import {tmpdir} from 'node:os';import {join} from 'node:path';
import {demoTeacherCatalog} from '../server/local/demo-catalog.ts';
import {readTeacherCatalog} from '../server/local/profile-db.ts';
import {makeCurriculumRepository} from '../src/data/teacher-curriculum.ts';
import {assessmentScope,subjectAssessmentScheme,schoolAssessmentConfig} from '../src/assessment-style/school-assessments.ts';
import {isSupportedExamDocumentType} from '../src/lib/exam-types.ts';
import {validateRequest} from '../server/service.ts';
import {defaultConfig,mixTotal} from '../src/lib/generation.ts';
import {developmentGrounding,developmentPackKeys} from '../server/local/development-generation.ts';
import {packIdentity} from '../server/curriculum/grounding-pack.ts';
import {openAIPilotStore} from '../server/local/openai-ledger.ts';
import {defaultOpenAIModels} from '../server/openai-responses.ts';
import {assembleVisualArtifact} from '../server/curriculum/visual-pilot.ts';
import {withSchoolAssessment} from '../server/curriculum/school-assessments.ts';
import {visualArtifactStore} from '../server/local/visual-artifacts.ts';
import {signalScope} from '../src/lib/edit-signal-audit.ts';
const demo=demoTeacherCatalog(readTeacherCatalog()),repo=makeCurriculumRepository(demo.tree),unit=demo.outline.find(u=>u.pageStart===63)!,lesson=unit.lessons[0];
const principal={id:'local-teacher-1',local:true as const,teachingPairs:[demo.pair,demo.practical.pair],catalog:demo.tree};
const scopeFor=(practical:boolean)=>developmentGrounding({task:'exam',documentType:'monthly_exam',selection:{...(practical?demo.practical.coordinates:demo.coordinates),unitId:unit.id,lessonId:lesson.id},config:defaultConfig('exam',lesson.id)},principal,true);
test('separate industrial subjects share exactly one edition/PDF while preserving distinct assignments and operator provenance',()=>{
 const theory=repo.resolve({...demo.coordinates,unitId:unit.id,lessonId:lesson.id}).snapshot!;
 const practical=repo.resolve({...demo.practical.coordinates,unitId:unit.id,lessonId:lesson.id}).snapshot!;
 assert.notEqual(theory.subject.id,practical.subject.id);assert.equal(practical.subject.label,'التدريب العملي');
 assert.equal(theory.bookEditionId,practical.bookEditionId);assert.notEqual(theory.assignmentId,practical.assignmentId);
 assert.equal(practical.sourceAssignmentId,theory.assignmentId);assert.equal(practical.mappingOrigin,'OPERATOR_SUBJECT_CLASSIFICATION');
 assert.equal(practical.currentApplicability,'CURRENT_UNCONFIRMED');assert.equal(practical.officialPdfUrl,theory.officialPdfUrl);
 assert.equal(repo.getTeachingSubjects(demo.coordinates.gradeId,demo.coordinates.branchId,demo.coordinates.specializationId).filter(s=>[theory.subject.id,practical.subject.id].includes(s.id)).length,2);
});
test('separate subjects have 100/200 totals, four generated assessments and qualitative outside generation',()=>{
 const base={branchLabel:'الفرع الصناعي',gradeId:'grade-11',specializationId:demo.coordinates.specializationId};
 for(const [subjectId,marks,qualitative,total] of [[demo.coordinates.subjectId,[10,20,10,40],20,100],[demo.practical.subjectId,[20,40,20,80],40,200]] as const){
  const scope=assessmentScope({...base,subjectId}),scheme=subjectAssessmentScheme(scope);
  assert.deepEqual(scheme.assessments.map(a=>a.marks),marks);
  assert.equal(scheme.totalMarks,total);assert.equal(scheme.generatedMarks,total-qualitative);
  assert.deepEqual(scheme.nonGeneratedComponents,[{id:'qualitative',label:'تقويم نوعي',marks:qualitative,generatable:false}]);
  for(const policy of scheme.assessments){const config=schoolAssessmentConfig(policy.type,scope,defaultConfig('exam',lesson.id));assert.equal(config.target,policy.marks);assert.equal(mixTotal(config),policy.marks);}
 }
 assert.equal(subjectAssessmentScheme(assessmentScope({...base,subjectId:'english'})).totalMarks,80);
});
test('same physical pages retain distinct subject-specific generation identities and GroundingPack identities',()=>{
 const a=scopeFor(false),b=scopeFor(true);assert.equal(a.provenance.pdfSha256,b.provenance.pdfSha256);
 assert.deepEqual(a.provenance.physicalPages,b.provenance.physicalPages);assert.notEqual(a.provenance.requestId,b.provenance.requestId);
 assert.equal(b.context.anchor.subject.id,demo.practical.subjectId);assert.notEqual(a.provenance.assignmentId,b.provenance.assignmentId);
 const ai=packIdentity(a,a.lessons[0],a.pages,defaultOpenAIModels.grounding),bi=packIdentity(b,b.lessons[0],b.pages,defaultOpenAIModels.grounding);
 assert.notEqual(ai.key,bi.key);
});
test('a valid theoretical pack cannot satisfy Practical Training even when lesson/PDF/pages are identical',t=>{
 const dir=mkdtempSync(join(tmpdir(),'subject-grounding-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));const path=join(dir,'test.sqlite3'),store=openAIPilotStore(path);t.after(()=>store.close());
 const a=scopeFor(false),b=scopeFor(true);
 for(const scope of [a,b]){
  const identity=packIdentity(scope,scope.lessons[0],scope.pages,defaultOpenAIModels.grounding);
  const pack={...identity,generatedAt:new Date().toISOString(),concepts:[{id:'fixture',label:'مفهوم اختبار',explanation:'دليل اختبار معزول',sourcePages:[67]}],facts:[],definitions:[],relationships:[],scientificNotation:[],tables:[],figures:[],learningObjectivesSuggested:[],questionOpportunities:[]};
  assert.ok(store.claim(identity.key,'test'));store.store(identity.key,'test',JSON.stringify(pack));
  if(scope===a){assert.ok(developmentPackKeys(a,path));assert.throws(()=>developmentPackKeys(b,path),/cached_grounding_pack_missing/);}
 }
 assert.ok(developmentPackKeys(b,path));
});
test('subject spoofing and borrowing a theory-only teacher capability are rejected',()=>{
 assert.throws(()=>developmentGrounding({task:'worksheet',selection:{...demo.coordinates,subjectId:demo.practical.subjectId,unitId:unit.id,lessonId:lesson.id},config:defaultConfig('worksheet',lesson.id)},principal,true),/source_missing/);
 assert.throws(()=>developmentGrounding({task:'worksheet',selection:{...demo.practical.coordinates,unitId:unit.id,lessonId:lesson.id},config:defaultConfig('worksheet',lesson.id)},{...principal,teachingPairs:[demo.pair]},true),/source_missing/);
});
test('practical draft/history/preferences retain the practical subject instead of inheriting the shared book subject',t=>{
 const dir=mkdtempSync(join(tmpdir(),'subject-history-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));const store=visualArtifactStore(join(dir,'history.sqlite3'));
 const scope=scopeFor(true);scope.context.config.target=1;
 const artifact=withSchoolAssessment(assembleVisualArtifact(scope,{name:'offline-fixture',model:'none'},[{title:'تقييم اختبار',instructions:'أجب',questions:[{id:'q1',type:'problem',prompt:'مهمة اختبار',options:[],answer:'حل',marks:1,rubric:'معيار',sourceLessonId:lesson.id,requiresVisualContext:false,sources:[{page:67,printedPage:67}]}],sections:[]}]),scope);
 store.record({requestId:'fixture',teacherId:principal.id,task:'exam',bookEditionId:demo.row.bookEditionId,lessonIds:[lesson.id],pageCount:28,groundingMode:'VALIDATED_CACHED_PACK',provider:'offline-fixture',model:'none',requestedAt:artifact.createdAt,durationMs:0,status:'completed',modelCalls:0},artifact);
 const saved=store.history(principal.id,artifact.id)!.versions[0].snapshot;
 assert.equal(saved.scope.subjectId,demo.practical.subjectId);assert.equal(saved.curriculumSnapshot?.assignmentId,demo.practical.id);
 assert.equal(signalScope(principal.id,saved).subjectId,demo.practical.subjectId);
 assert.equal(signalScope(principal.id,saved).documentType,'monthly_exam');
});

test('preferences for the shared textbook remain isolated by subject even for the same worksheet subtype',async()=>{
 const {scopedPreferences}=await import('../src/lib/teacher-preferences.ts');
 const scope={teacherId:principal.id,documentType:'worksheet',gradeId:'grade-11',subjectId:demo.coordinates.subjectId,semesterId:'0'};
 const preference={id:'theory-only',scope,key:'difficulty' as const,value:'سهل',strength:'STRONG' as const,confidence:1,evidenceCount:3,lessonsCount:2,daysCount:2,firstObserved:'2026-12-04',lastObserved:'2026-12-05',active:true,thresholdMet:true,disabled:false,deleted:false,confirmed:true,global:false};
 assert.equal(scopedPreferences([preference],scope).length,1);
 assert.deepEqual(scopedPreferences([preference],{...scope,subjectId:demo.practical.subjectId}),[]);
});

test('qualitative and obsolete practical single-exam types cannot be generated for either subject',()=>{
 for(const selection of [demo.coordinates,demo.practical.coordinates])for(const documentType of ['qualitative','qualitative_assessment','practical_assessment']){
  assert.equal(isSupportedExamDocumentType(documentType),false);
  assert.throws(()=>validateRequest({task:'exam',documentType,selection:{...selection,semesterId:'0',unitId:unit.id,lessonId:lesson.id},config:defaultConfig('exam',lesson.id)}),/unsupported_document_type/);
 }
});
