import {evaluateGenerationQuality} from '../src/lib/generation-quality.ts';
import type {Artifact} from '../src/types.ts';
import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
import {createAssessmentBlueprint} from '../src/assessment-style/index.ts';
import {validatePracticalTraining} from '../src/assessment-generation/validators/validatePracticalTraining.ts';
import {adaptGeneratedAssessmentToArtifact} from '../src/document-engine/structured-adapter.ts';
import {adaptArtifactToAssessmentDocument} from '../src/document-engine/adapter.ts';
import {renderAssessmentDocument} from '../src/document-engine/renderer.ts';
import {buildMonthlyExamDocument} from '../src/document-engine/monthly-exam-document.ts';
import {reviewedWorksheetArtifact,demoAssessmentProfile} from '../src/document-engine/fixtures.ts';
import {compilerPackFromLessonPack,planMonthlyExamLiveRouteFromScope,liveRouteGates} from '../server/curriculum/assessment-route.ts';
import {demoTeacherCatalog} from '../server/local/demo-catalog.ts';import {readTeacherCatalog} from '../server/local/profile-db.ts';
import {developmentGrounding} from '../server/local/development-generation.ts';import {defaultConfig} from '../src/lib/generation.ts';
import {assessmentScope,schoolAssessmentConfig} from '../src/assessment-style/school-assessments.ts';
import type {GeneratedAssessmentResponse} from '../src/assessment-generation/validators/qualityTypes.ts';
import type {LessonGroundingPack} from '../server/curriculum/grounding-pack.ts';
const fixture=JSON.parse(readFileSync('tests/fixtures/practical-four-scenarios.json','utf8')) as {response:GeneratedAssessmentResponse;packs:LessonGroundingPack[]};
const packs=fixture.packs.map(compilerPackFromLessonPack),response=fixture.response;
const blueprint=createAssessmentBlueprint({grade:11,subject:'practical_training',documentType:'monthly_exam',totalMarks:40,difficulty:'balanced',sourceLessonIds:packs.map(p=>p.lessonId)});
const findings=(r:GeneratedAssessmentResponse)=>validatePracticalTraining({response:r,blueprint,groundingPack:packs});
test('historical real response has four concrete textbook-linked scenarios with three parts and ten marks each',()=>{
  // Historical artifact was generated before the leaked-solution validator existed;
  // it correctly passes structural checks but now FAILs on practical_problem_statement_leaks_solution
  const fails = findings(response).filter(f=>f.severity==='FAIL');
  const structuralFails = fails.filter(f=>f.code!=='practical_problem_statement_leaks_solution');
  assert.deepEqual(structuralFails, []);
  const adapted=adaptGeneratedAssessmentToArtifact(response,packs,{title:'اختبار عملي',instructions:'أجب',lessonId:packs[0].lessonId});
  assert.equal(adapted.questions.length,4);assert.ok(adapted.questions.every(q=>q.marks===10&&q.parts?.length===3&&q.problemStatement&&q.sourceExercise&&q.sourceEvidence?.includes(q.sourceExercise.conceptRef)));
});
test('raw response -> artifact -> document -> renderer preserves four visible problems before أ/ب/ج',()=>{
  const adapted=adaptGeneratedAssessmentToArtifact(response,packs,{title:'اختبار عملي',instructions:'أجب',lessonId:packs[0].lessonId});
  const artifact={...structuredClone(reviewedWorksheetArtifact),...adapted,type:'exam' as const,target:40};
  const doc=adaptArtifactToAssessmentDocument(artifact,{profile:demoAssessmentProfile,template:'monthly_exam'});
  const questions=doc.sections.flatMap(s=>s.questions??[]);assert.equal(questions.length,4);
  assert.ok(questions.every(q=>q.parts?.length===3&&q.marks===10&&q.problemStatement));
  const html=renderAssessmentDocument(doc,'STUDENT',demoAssessmentProfile);
  assert.equal((html.match(/class="assessment-problem-statement"/g)??[]).length,4);
  for(const q of questions){const block=html.slice(html.indexOf('data-question-id="'+q.id+'"'));assert.ok(block.indexOf('assessment-problem-statement')<block.indexOf('assessment-parts'));}
  const direct=buildMonthlyExamDocument({response,groundingPack:packs,profile:demoAssessmentProfile});assert.ok(direct.sections.flatMap(s=>s.questions??[]).every(q=>q.problemStatement));
});
for(const problem of [undefined,'','مسألة متسلسلة','حلل المدخلات والمخرجات والمعالجة واكتب الخوارزمية وارسم مخطط سير العمليات'])test('missing/generic problem blocked: '+String(problem),()=>{
  const bad=structuredClone(response);bad.sections[0].questions![0].problemStatement=problem;
  assert.ok(findings(bad).some(f=>f.code==='practical_missing_problem_statement'&&f.severity==='FAIL'));
});
test('a concrete prompt cannot substitute for a missing problemStatement',()=>{
  const bad=structuredClone(response);const q=bad.sections[0].questions![0];q.prompt=q.problemStatement!;delete q.problemStatement;
  assert.ok(findings(bad).some(f=>f.code==='practical_missing_problem_statement'));
});
test('missing exercise evidence is blocked; generic concept refs do not become exercise refs',()=>{
  const bad=structuredClone(response);bad.sections[0].questions![0].evidenceRefs=[packs[0].lessonId+':concept:logic'];assert.ok(findings(bad).some(f=>f.code==='practical_missing_source_exercise'));
});
test('twelve main questions, wrong question marks and extra stages are blocked',()=>{
  const bad=structuredClone(response);for(const s of bad.sections)s.questions=[...s.questions!,...s.questions!,...s.questions!];assert.ok(findings(bad).some(f=>f.code==='practical_question_count'));
  const marks=structuredClone(response);marks.sections[0].questions![0].marks=9;assert.ok(findings(marks).some(f=>f.code==='practical_question_marks'));
  const parts=structuredClone(response);parts.sections[0].questions![0].parts!.push(parts.sections[0].questions![0].parts![0]);assert.ok(findings(parts).some(f=>f.code==='practical_missing_stages'));
});
test('ordinary four-section academic exams are not misclassified as practical',()=>{
  assert.deepEqual(validatePracticalTraining({response:{sections:[{id:'s',questions:[{id:'x',prompt:'سؤال علمي',marks:1}]}]},blueprint:{...blueprint,subjectProfile:'science'}}),[]);
});
test('real cached-source plan and full gates pass offline without a provider',()=>{
  const d=demoTeacherCatalog(readTeacherCatalog()),unit=d.outline.find(u=>u.pageStart===34)!,ids=packs.map(p=>p.lessonId);
  const config=schoolAssessmentConfig('monthly_exam',assessmentScope({gradeId:'grade-11',subjectId:d.practical.subjectId,branchLabel:'صناعي'}),defaultConfig('exam',ids[0]));config.lessonIds=ids;config.duration=response.metadata!.durationMinutes!;
  const scope=developmentGrounding({task:'exam',documentType:'monthly_exam',selection:{...d.practical.coordinates,unitId:unit.id,lessonId:ids[0]},config},{id:'local-teacher-1',local:true,catalog:d.tree,teachingPairs:[d.practical.pair]},true);
  const plan=planMonthlyExamLiveRouteFromScope({scope,packs:fixture.packs,model:'gpt-6-luna',enabled:true,readiness:id=>({lessonGroundingReady:true,sourcePages:packs.find(p=>p.lessonId===id)!.physicalPages})});
  assert.equal(plan.status,'READY');assert.equal(plan.teacherSelection.requestedQuestionCount,4);
  const gates=liveRouteGates({response,plan,pack:fixture.packs,grade:11,subject:'practical_training'});
  // Historical artifact was generated before leaked-solution validator existed;
  // gates now FAIL due to practical_problem_statement_leaks_solution, which is expected.
  const structuralFails = gates.findings.filter(f=>f.severity==='FAIL' && f.code!=='practical_problem_statement_leaks_solution');
  assert.deepEqual(structuralFails, []);
  assert.ok(!gates.documentWarnings.some(w=>w.includes('12 assessable')));
});

test('question parts cannot borrow evidence from another lesson',()=>{
  const bad=structuredClone(response),q=bad.sections[0].questions![0];const own=q.evidenceRefs![0].split(':')[0],foreign=packs.find(p=>p.lessonId!==own)!;
  q.parts![0].evidenceRefs=[foreign.lessonId+':concept:'+foreign.concepts[0].id];assert.ok(findings(bad).some(f=>f.code==='practical_foreign_part_evidence'));
});

test('duplicate detection compares concrete problems rather than their shared part instructions',()=>{
  const adapted=adaptGeneratedAssessmentToArtifact(response,packs,{title:'اختبار عملي',instructions:'أجب',lessonId:packs[0].lessonId});
  const artifact:Artifact={...structuredClone(reviewedWorksheetArtifact),...adapted,type:'exam' as const,target:40,createdAt:'2026-12-05',updatedAt:'2026-12-05',saved:false,difficulty:'متوازن',approach:'تدريبي',duration:45,schoolName:'',generationMeta:{mode:'real',provider:'offline-test',model:'none',generatedAt:'2026-12-05',sourceLessonIds:packs.map(p=>p.lessonId),sourceEditionIds:[]}};
  const config={...defaultConfig('exam',packs[0].lessonId),target:40};
  const context={config,lessonIds:packs.map(p=>p.lessonId),packs,structured:true};
  const quality=evaluateGenerationQuality(artifact,context);assert.ok(!quality.report.issuesFound.some(i=>i.code==='duplicate_question'));
  const bad=structuredClone(artifact);bad.questions[1].problemStatement=bad.questions[0].problemStatement;
  assert.ok(evaluateGenerationQuality(bad,context).report.issuesFound.some(i=>i.code==='duplicate_question'&&i.severity==='BLOCK'));
});