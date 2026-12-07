import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {initialState} from '../src/lib/storage.ts';
import {evaluateGenerationQuality,qualityFingerprint,type QualityContext} from '../src/lib/generation-quality.ts';
import {classifyCalibrationEvidence,type CalibrationReview} from '../src/lib/quality-calibration.ts';
import {qualityIssuePolicy} from '../src/lib/semantic-warning-policy.ts';
import {appendVersion,createHistory} from '../src/lib/document-history.ts';
import type {GroundingPack} from '../src/assessment-generation/compiler/compilerTypes.ts';

/** Synthetic regression cases only; never included in teacher calibration totals. */
function specimen(){
 const a=structuredClone(initialState().artifacts[0]);a.id=crypto.randomUUID();a.type='worksheet';a.scope.subjectId='science';a.scope.subjectLabel='العلوم';a.sections=[];
 const lessonId=a.scope.lessonIds[0];
 a.questions=a.questions.slice(0,2).map((q,i)=>({...q,id:'cal-q'+i,type:'short' as const,expression:undefined,prompt:i?'صف أداة فحص العينة.':'ما وظيفة العدسة؟',answer:'صياغة مستقلة تحتاج مراجعة',options:[],marks:1,rubric:'علامة للإجابة الصحيحة',items:undefined,
  sourceLessonId:lessonId,sourceEvidence:[lessonId+':concept:lens'],answerEvidence:[lessonId+':concept:lens'],sources:[{page:8}]}));
 a.target=2;a.difficulty='متوازن';a.duration=45;a.approach='تلقائي';
 a.generationMeta={mode:'real',provider:'synthetic-calibration',generatedAt:a.createdAt,sourceLessonIds:[lessonId],sourceEditionIds:[a.scope.bookEdition]};
 const pack:GroundingPack={lessonId,lessonTitle:'درس تجريبي',physicalPages:[8],concepts:[{id:'lens',label:'العدسة',explanation:'تكبر العدسة الصورة.',sourcePages:[8]}],facts:[],definitions:[],relationships:[],scientificNotation:[],figures:[],tables:[],learningObjectivesSuggested:[],questionOpportunities:[]};
 const config={...a.creationConfig!,duration:45,target:2,difficulty:a.difficulty,approach:a.approach,lessonIds:[lessonId],rows:a.creationConfig!.rows.map(r=>({...r,count:2,marks:1,enabled:r.type==='short'}))};
 const context:QualityContext={config,packs:[pack],lessonIds:[lessonId],allowedPages:[8]};a.creationConfig=config;
 return{a,context};
}
const issues=()=>{const{a,context}=specimen();return evaluateGenerationQuality(a,context).report.issuesFound;};
test('a paraphrase/true-false answer and absence of a semantic oracle remain low-confidence information, never proof of error',()=>{
 const {a,context}=specimen();a.questions[0].type='true_false';a.questions[0].answer='صحيح';context.structured=true;
 const r=evaluateGenerationQuality(a,context);const semantic=r.report.issuesFound.filter(i=>i.code==='answer_semantics_requires_review'||i.code==='grade_difficulty_requires_review');
 assert.ok(semantic.length>=2);assert.ok(semantic.every(i=>i.level==='info'&&i.confidence==='LOW'&&i.basis==='REVIEW_REQUIRED'));
 assert.equal(r.report.remainingWarnings.length,0);assert.equal(r.report.score,100);assert.equal(r.report.humanReviewRequired,true);assert.equal(r.report.calibration?.empiricallyValidated,false);
});
test('mathematical notation, isolated scientific labels and English subject prose do not generate Arabic clarity noise',()=>{
 const {a,context}=specimen();a.questions[0].prompt='40 × 10 = ؟';a.questions[1].prompt='DNA';
 assert.ok(!evaluateGenerationQuality(a,context).report.issuesFound.some(i=>i.code==='arabic_wording_review'));
 a.scope.subjectId='english';a.scope.subjectLabel='اللغة الإنجليزية';a.questions[0].prompt='Describe the main function of this lens.';
 assert.ok(!evaluateGenerationQuality(a,context).report.issuesFound.some(i=>i.code==='arabic_wording_review'));
 a.scope.subjectId='science';a.scope.subjectLabel='العلوم';const issue=evaluateGenerationQuality(a,context).report.issuesFound.find(i=>i.code==='arabic_wording_review')!;
 assert.equal(issue.level,'warning');assert.equal(issue.confidence,'MEDIUM');
});
test('a long primary-grade prompt remains a low-confidence readability warning, not a blocking judgment',()=>{
 const {a,context}=specimen();a.scope.gradeId='grade-03';a.questions[0].prompt=Array.from({length:36},(_,i)=>'كلمة'+i).join(' ');
 const issue=evaluateGenerationQuality(a,context).report.issuesFound.find(i=>i.code==='grade_readability_review')!;assert.equal(issue.level,'warning');assert.equal(issue.confidence,'LOW');
});
test('shared concepts with distinct cognitive demands are informational; repeated same demand remains a warning',()=>{
 const {a,context}=specimen();a.questions[0].prompt='اشرح العلاقة بين العدسة والشريحة عند فحص العينة بالمجهر وحدد خصائص اللون';
 a.questions[1].prompt='احسب العلاقة بين العدسة والشريحة عند فحص العينة بالمجهر وحدد مقدار التكبير';
 let issue=evaluateGenerationQuality(a,context).report.issuesFound.find(i=>i.code==='repeated_concept_demand');assert.equal(issue?.level,'info');assert.equal(issue.confidence,'LOW');
 a.questions[1].prompt='اشرح العلاقة بين العدسة والشريحة عند فحص العينة بالمجهر وحدد مقدار التكبير';
 issue=evaluateGenerationQuality(a,context).report.issuesFound.find(i=>i.code==='repeated_concept_demand');assert.equal(issue?.level,'warning');assert.equal(issue.confidence,'MEDIUM');
});
test('an explicitly uniform requested mix is respected; structured cognitive types are not collapsed to legacy short-answer',()=>{
 const {a,context}=specimen();a.questions=Array.from({length:5},(_,i)=>({...structuredClone(a.questions[0]),id:'q'+i,prompt:'وضح الهدف رقم '+i,expression:undefined}));
 a.target=5;context.config.target=5;context.config.rows.find(r=>r.type==='short')!.count=5;
 assert.ok(!evaluateGenerationQuality(a,context).report.issuesFound.some(i=>i.code==='limited_question_diversity'));
 context.structured=true;context.config.rows[0].enabled=true;a.questions.forEach((q,i)=>q.questionType=i%2?'comparison':'explanation');
 assert.ok(!evaluateGenerationQuality(a,context).report.issuesFound.some(i=>i.code==='limited_question_diversity'));
});
test('marks, exact/near duplicates, answer consistency, corruption and evidence boundaries retain blocking/HIGH behavior',()=>{
 const changes=[
  (a:ReturnType<typeof specimen>['a'])=>{a.questions[0].marks=20;},
  (a:ReturnType<typeof specimen>['a'])=>{a.questions[1].prompt=a.questions[0].prompt;},
  (a:ReturnType<typeof specimen>['a'])=>{a.questions[0].answer='';},
  (a:ReturnType<typeof specimen>['a'])=>{a.questions[0].answerEvidence=['forged'];},
  (a:ReturnType<typeof specimen>['a'])=>{a.questions[0].sources=[{page:99}];},
  (a:ReturnType<typeof specimen>['a'])=>{a.questions[0].prompt='نص\uFFFD';},
 ];
 for(const change of changes){const{a,context}=specimen();change(a);const blocks=evaluateGenerationQuality(a,context).report.issuesFound.filter(i=>i.severity==='BLOCK');
  assert.ok(blocks.length);assert.ok(blocks.every(i=>i.level==='blocking'&&i.confidence==='HIGH'&&i.basis==='STRUCTURAL'));
 }
});
test('all non-structural policy outcomes are non-blocking and print risk remains unchanged',()=>{
 for(const code of ['answer_semantics_requires_review','arabic_wording_review','grade_difficulty_requires_review','repeated_concept_demand','limited_question_diversity','print_overflow_risk'])assert.notEqual(qualityIssuePolicy(code,false,false).level,'blocking');
 const {a,context}=specimen();a.questions[0].prompt='كلمة'.repeat(300);assert.equal(evaluateGenerationQuality(a,context).report.issuesFound.find(i=>i.code==='print_overflow_risk')?.level,'warning');
});
test('draft changes, disappearing warnings and unchanged final prose are not automatic true/false-positive labels',()=>{
 const before=issues(),one=before[0];
 const results=classifyCalibrationEvidence({before,after:[],originalFingerprint:'before',finalFingerprint:'after'});assert.ok(results.every(i=>i.classification==='UNCERTAIN'));
 const unlabelled:CalibrationReview={status:'HUMAN_CONFIRMED',originalFingerprint:'before',finalFingerprint:'after',annotations:[]};
 assert.ok(classifyCalibrationEvidence({before,after:before,originalFingerprint:'before',finalFingerprint:'after',review:unlabelled}).every(i=>i.classification==='UNCERTAIN'));
 assert.ok(one);
});
test('synthetic adjudications produce TP/FP/missed only with fresh explicit per-rule annotations; stale/conflicting labels are uncertain',()=>{
 const before=issues(),fp=before[0],tp=before[1];const review:CalibrationReview={status:'HUMAN_CONFIRMED',originalFingerprint:'before',finalFingerprint:'after',annotations:[
  {code:fp.code,path:fp.path,decision:'FALSE_POSITIVE',reason:'Synthetic reviewer fixture: paraphrase is supported.'},
  {code:tp.code,path:tp.path,decision:'TRUE_POSITIVE',reason:'Synthetic reviewer fixture: issue confirmed.'},
  {code:'grade_readability_review',path:'questions',decision:'MISSED_ISSUE',reason:'Synthetic reviewer fixture: missed readability problem.'},
 ]};
 let result=classifyCalibrationEvidence({before,after:[],originalFingerprint:'before',finalFingerprint:'after',review});assert.deepEqual(result.map(r=>r.classification).sort(),['FALSE_POSITIVE','MISSED_ISSUE','TRUE_POSITIVE','UNCERTAIN'].sort());
 result=classifyCalibrationEvidence({before,after:[],originalFingerprint:'changed',finalFingerprint:'after',review});assert.ok(result.every(i=>i.classification==='UNCERTAIN'));
 review.annotations.push({...review.annotations[0]});result=classifyCalibrationEvidence({before,originalFingerprint:'before',finalFingerprint:'after',review});assert.equal(result.find(r=>r.code===fp.code&&r.path===fp.path)?.classification,'UNCERTAIN');
});
test('calibration confidence/levels persist through history and metadata-only observations do not create versions',()=>{
 const {a,context}=specimen();const reviewed=evaluateGenerationQuality(a,context).artifact;const h=createHistory(reviewed);const baseline=JSON.stringify(h);
 const edited=structuredClone(reviewed);edited.questions[0].prompt+=' فسر.';const next=appendVersion(h,edited,'FINAL');
 assert.equal(next.versions[1].snapshot.generationMeta!.quality!.status,'NEEDS_RECHECK');assert.equal(next.versions[0].snapshot.generationMeta!.quality!.informationalFindings![0].confidence,'LOW');
 assert.equal(JSON.stringify(h),baseline);assert.equal(appendVersion(next,edited,'FINAL').versions.length,2);assert.notEqual(qualityFingerprint(reviewed),qualityFingerprint(edited));
});
test('real calibration evidence counts no draft/fixture as human reviewed and preserves all blocking findings',()=>{
 const evidence=JSON.parse(readFileSync('reference/teacher-memory/quality-calibration/CALIBRATION-EVIDENCE.json','utf8'));
 const approved=evidence.documents.filter((d:{reviewStatus:string})=>d.reviewStatus==='APPROVED');
 assert.equal(evidence.inventory.reviewedDocuments,evidence.teacherReviewStatistics.reviewedDocuments);assert.ok(approved.length>=1);
 assert.equal(approved.length,evidence.teacherReviewStatistics.approved);
 assert.equal(approved[0].artifactId,'50d91a70-20cc-4eed-aa2a-41c8c074f48b');
 assert.equal(approved[0].reviewType,'HUMAN');assert.equal(approved[0].version,2);
 assert.equal(approved[0].draftFingerprint,'6777:78ddeb09');assert.ok(approved[0].reviewId);
 assert.equal(approved[0].qualityComparison.documentAgreement,true);
 assert.equal(approved[0].qualityComparison.warnings,0);
 assert.ok(approved[0].classifications.every((c:{classification:string})=>c.classification==='UNCERTAIN'));
 assert.equal(evidence.teacherReviewStatistics.rejected,0);
 for(const reference of approved){assert.equal(reference.reviewType,'HUMAN');assert.ok(reference.reviewId);assert.ok(reference.version>0);}assert.equal(evidence.inventory.editedDrafts,1);assert.equal(evidence.inventory.lessonPlans,0);
 assert.equal(evidence.classificationCounts.TRUE_POSITIVE,0);assert.equal(evidence.classificationCounts.FALSE_POSITIVE,0);assert.equal(evidence.classificationCounts.MISSED_ISSUE,0);
 assert.ok(evidence.classificationCounts.UNCERTAIN>0);assert.ok(evidence.comparison.every((r:{blockingFindingsUnchanged:boolean})=>r.blockingFindingsUnchanged));assert.equal(evidence.empiricalPrecision,null);assert.equal(evidence.empiricalRecall,null);
});

test('Calibration Pass 1 counts four distinct fresh documents with subtype separation and no inferred semantic labels',()=>{
 const pass=JSON.parse(readFileSync('reference/teacher-memory/quality-calibration/CALIBRATION-PASS-1.json','utf8'));
 assert.equal(pass.inventory.reviewed,4);assert.equal(pass.subtypes.worksheet.reviewed,3);assert.equal(pass.subtypes.monthly_exam.reviewed,1);
 assert.equal(new Set(pass.documents.map((d:{artifactId:string})=>d.artifactId)).size,4);
 assert.equal(pass.inventory.approved,4);assert.equal(pass.inventory.warningLevelFindings,0);assert.equal(pass.inventory.blockingFindings,0);
 assert.equal(pass.inventory.informationalFindings,38);
 assert.deepEqual(pass.classifications,{TRUE_POSITIVE:0,FALSE_POSITIVE:0,MISSED_ISSUE:0,UNCERTAIN:38});
 assert.deepEqual(pass.rulesChanged,[]);assert.equal(pass.providerCalls,0);assert.equal(pass.databaseUnchanged,true);
 const monthly=pass.documents.find((d:{subtype:string})=>d.subtype==='monthly_exam');
 assert.equal(monthly.artifactId,'f96244cd-e806-449c-a3bf-a01024600455');assert.equal(monthly.reviewType,'HUMAN');assert.ok(monthly.reviewId);
 assert.equal(monthly.version,1);assert.equal(monthly.draftFingerprint,'13383:a95162d');
 assert.equal(pass.questionFeedbackCount,0);assert.equal(pass.confidence.empiricalPrecision,null);assert.equal(pass.confidence.empiricalRecall,null);
 assert.equal(pass.missedIssues.nonSemanticObservations[0].semanticCalibrationUse,false);
});
