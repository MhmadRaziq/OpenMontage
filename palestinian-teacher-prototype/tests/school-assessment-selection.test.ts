import test from 'node:test';
import assert from 'node:assert/strict';
import {assessmentScope,resolveSchoolAssessment,schoolAssessmentConfig,schoolAssessmentTypes,schoolAssessmentDefaults} from '../src/assessment-style/school-assessments.ts';
import {selectedContent,toggleContentUnit} from '../src/lib/content-selection.ts';
import {defaultConfig,mixTotal} from '../src/lib/generation.ts';
import {defaultOpenAIModels} from '../server/openai-responses.ts';
import {validateRequest} from '../server/service.ts';
import {buildLiveTeacherGenerationRequest} from '../src/lib/generation-request.ts';
import {demoTeacherCatalog} from '../server/local/demo-catalog.ts';
import {readTeacherCatalog} from '../server/local/profile-db.ts';
import {developmentGrounding} from '../server/local/development-generation.ts';
import {schoolPolicyForScope} from '../server/curriculum/school-assessments.ts';
import {packIdentity,type LessonGroundingPack} from '../server/curriculum/grounding-pack.ts';
import {checkedDraft,generationEvidenceRegistry} from '../server/curriculum/cached-openai.ts';
const academic={path:'academic' as const,gradeId:'grade-11',subjectId:'mathematics'};
const vocational={path:'vocational' as const,gradeId:'grade-11',subjectId:'subject-specialization-mobile-applications',specializationId:'specialization-mobile-applications'};
for(const [type,marks] of [['daily_exam',10],['monthly_exam',20],['daily_exam_2',10],['final_exam',40]] as const)test(`${type}: correct default marks and exact distribution`,()=>{
 const config=schoolAssessmentConfig(type,vocational,defaultConfig('exam','l1'));
 assert.equal(config.target,marks);assert.equal(mixTotal(config),marks);
 const request=buildLiveTeacherGenerationRequest({task:'exam',documentType:type,selection:{gradeId:'grade-11',subjectId:'mobile',semester:0,unitId:'u1',lessonId:'l1'},config});
 assert.equal(validateRequest({...request,selection:{...request.selection,semesterId:'0'}}).documentType,type);
});
test('practical is vocational-only and a specific 2x override cannot leak into academic/other-grade/other-subject scopes',()=>{
 assert.equal(resolveSchoolAssessment('monthly_exam',{...academic,subjectId:'subject-practical-training'}),undefined);
 const rules=[...schoolAssessmentDefaults,{id:'configured-industrial-2x',type:'monthly_exam' as const,path:'vocational' as const,gradeId:vocational.gradeId,subjectId:vocational.subjectId,specializationId:vocational.specializationId,marks:40,maximumMultiplier:2}];
 const rule=resolveSchoolAssessment('monthly_exam',vocational,rules)!;assert.equal(rule.maximumMultiplier,2);assert.equal(rule.marks,40);
 for(const scope of [academic,{...vocational,gradeId:'grade-12'},{...vocational,subjectId:'english'}])assert.equal(resolveSchoolAssessment('monthly_exam',scope,rules)!.marks,20);
 assert.equal(assessmentScope({branchLabel:'الفرع الصناعي'}).path,'vocational');
});
const units=[{id:'u1',title:'أ',pageEnd:9,lessons:[{id:'a',title:'درس أ',pageStart:1,pageEnd:4},{id:'b',title:'درس ب',pageStart:5,pageEnd:9}]},{id:'u2',title:'ب',pageEnd:18,lessons:[{id:'c',title:'درس ج',pageStart:10,pageEnd:18}]}];
test('single/multi lesson, whole-unit, cross-unit, clear, independent deselection and exact page union',()=>{
 assert.deepEqual(selectedContent(units,['a']),{lessonIds:['a'],unitIds:['u1'],pages:4,invalidIds:[]});
 const full=toggleContentUnit([],units[0]);assert.deepEqual(full,['a','b']);assert.equal(selectedContent(units,full).pages,9);
 assert.deepEqual(toggleContentUnit(full,units[0]),[]);
 assert.equal(selectedContent(units,['a','c']).pages,13);assert.deepEqual(selectedContent(units,['a','c']).unitIds,['u1','u2']);
 assert.equal(selectedContent(units,[]).pages,0);
 assert.equal(selectedContent([{id:'u',title:'unknown',lessons:[{id:'x',title:'x',pageStart:4}]}],['x']).pages,undefined);
});
const demo=demoTeacherCatalog(readTeacherCatalog()),unit=demo.outline.find(u=>u.pageStart===63)!,principal={id:'local-teacher-1',local:true as const,teachingPairs:[demo.pair],catalog:demo.tree};
for(const type of ['worksheet',...schoolAssessmentTypes] as const)test(`${type}: multi-unit real scope retains lesson IDs and page ownership without a provider`,()=>{
 const lessons=[demo.outline[0].lessons[0],unit.lessons[0]],config=defaultConfig(type==='worksheet'?'worksheet':'exam',lessons[0].id);config.lessonIds=lessons.map(l=>l.id);
 const subjectCoordinates=demo.coordinates;
 const scopedPrincipal=principal;
 const value={task:type==='worksheet'?'worksheet' as const:'exam' as const,documentType:type,selection:{...subjectCoordinates,unitId:demo.outline[0].id,lessonId:lessons[0].id},config};
 const scope=developmentGrounding(value,scopedPrincipal,true);assert.deepEqual(scope.provenance.lessonIds,config.lessonIds);
 assert.equal(new Set(scope.context.lessons.map(l=>l.unitId)).size,2);
 assert.ok(scope.lessons[0].pages.every(p=>p<scope.lessons[1].pages[0]));
 if(type!=='worksheet')assert.equal(schoolPolicyForScope(scope)?.documentType,type);
});
test('multi-lesson evidence rejects another lesson\'s refs even when all pages belong to the selected book',()=>{
 const ids=unit.lessons.slice(0,2).map(l=>l.id),config=defaultConfig('worksheet',ids[0]);config.lessonIds=ids;config.target=2;config.rows=config.rows.map(r=>({...r,enabled:r.type==='mcq',count:2,marks:1}));
 const scope=developmentGrounding({task:'worksheet',selection:{...demo.coordinates,unitId:unit.id,lessonId:ids[0]},config},principal,true);
 const packs:LessonGroundingPack[]=scope.lessons.map(lesson=>({...packIdentity(scope,lesson,scope.pages.filter(p=>lesson.pages.includes(p.physicalPage)),defaultOpenAIModels.grounding),generatedAt:new Date().toISOString(),concepts:[{id:'same-local-id',label:'مفهوم',explanation:'تفسير اختبار',sourcePages:[lesson.pages[0]]}],facts:[],definitions:[],relationships:[],scientificNotation:[],tables:[],figures:[],learningObjectivesSuggested:[],questionOpportunities:[]}));
 const registry=generationEvidenceRegistry(packs);assert.equal(new Set(registry.map(r=>r.id)).size,2);
 const questions=scope.lessons.map((l,i)=>({type:'mcq',marks:1,lessonId:l.id,prompt:'سؤال '+i,options:['أ','ب','ج','د'],answer:'أ',rubric:'علامة',expression:null,sourcePages:[l.pages[0]],sourceEvidence:[registry.find(r=>r.lessonId===l.id)!.id],answerEvidence:[registry.find(r=>r.lessonId===l.id)!.id],requiresVisualContext:false}));
 const raw={title:'اختبار',instructions:'أجب',insufficientSource:false,lowConfidence:false,groundingSuspect:false,questions};
 checkedDraft(raw,scope,packs);
 const wrong=structuredClone(raw);wrong.questions[0].answerEvidence=questions[1].answerEvidence;
 assert.throws(()=>checkedDraft(wrong,scope,packs),/unsupported_evidence/);
});

test('only practical subject is doubled; theory and academic subjects remain 10/20/10/40',()=>{
 const industrial=assessmentScope({branchLabel:'الفرع الصناعي',gradeId:'grade-11',subjectId:vocational.subjectId,specializationId:vocational.specializationId});
 let config=defaultConfig('exam','lesson');
 for(const [type,marks] of [['daily_exam',20],['monthly_exam',40],['daily_exam_2',20],['final_exam',80]] as const){
  config=schoolAssessmentConfig(type,industrial,config);assert.equal(config.target,marks/2);assert.equal(mixTotal(config),marks/2);
  const practical=schoolAssessmentConfig(type,{...industrial,subjectId:'subject-practical-training'},config);assert.equal(practical.target,marks);assert.equal(mixTotal(practical),marks);
  const academicSubject={...industrial,subjectId:'english',vocationalSubject:false};assert.equal(resolveSchoolAssessment(type,academicSubject)!.marks,marks/2);
 }
 config=schoolAssessmentConfig('monthly_exam',industrial,config);assert.equal(mixTotal(config),20,'switching types does not multiply prior marks again');
 assert.equal(schoolAssessmentConfig('final_exam',{...industrial,subjectId:'subject-practical-training'},config).target,80);
});

test('trusted source scope rejects academic practical training and invalid source anchors',()=>{
 const lesson=unit.lessons[0],config=defaultConfig('exam',lesson.id);
 const scope=developmentGrounding({task:'exam',documentType:'monthly_exam',selection:{...demo.practical.coordinates,unitId:unit.id,lessonId:lesson.id},config},{...principal,teachingPairs:[demo.practical.pair]},true);
 const academicScope=structuredClone(scope);academicScope.context.anchor.branch={id:'academic',label:'الفرع العلمي'};
 assert.throws(()=>schoolPolicyForScope(academicScope),/assessment_not_available/);
 const missingAnchor={...defaultConfig('worksheet','a'),lessonIds:['b']};
 assert.throws(()=>validateRequest({task:'worksheet',selection:{gradeId:'g',subjectId:'s',semesterId:'1',unitId:'u',lessonId:'a'},config:missingAnchor}),/invalid_request/);
});
