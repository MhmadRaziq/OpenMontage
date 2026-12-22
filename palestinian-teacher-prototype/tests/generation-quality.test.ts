import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {evaluateGenerationQuality,runGenerationQuality,GenerationQualityError,qualityFingerprint,type QualityContext} from '../src/lib/generation-quality.ts';
import type {Artifact} from '../src/types.ts';
import type {GroundingPack} from '../src/assessment-generation/compiler/compilerTypes.ts';
import {initialState} from '../src/lib/storage.ts';
import {appendVersion,createHistory} from '../src/lib/document-history.ts';
import {visualArtifactStore} from '../server/local/visual-artifacts.ts';
import {preferenceExamples} from './fixtures/preference-history.ts';
import {learnTeacherPreferences,applyTeacherPreferences} from '../src/lib/teacher-preferences.ts';
import {sectionTypes,timedSections} from '../src/lib/generation-contract.ts';

function fixture(type:Artifact['type']='worksheet'){
 const a=structuredClone(initialState().artifacts[0]);a.id=crypto.randomUUID();a.type=type;a.questions=a.questions.slice(0,2);a.sections=[];
 a.scope.lessonIds=['lesson-test'];a.scope.gradeId='grade-08';a.scope.subjectId='science';
 const pack:GroundingPack={lessonId:'lesson-test',lessonTitle:'درس تجريبي',physicalPages:[8,9],
  concepts:[{id:'one',label:'عدسة',explanation:'العدسة تكبر الصورة.',sourcePages:[8]},
   {id:'two',label:'مجهر',explanation:'المجهر أداة للفحص.',sourcePages:[9]}],facts:[],definitions:[],relationships:[],scientificNotation:[],tables:[],figures:[],learningObjectivesSuggested:[],questionOpportunities:[]};
 a.questions=a.questions.map((q,i)=>({...q,id:'q'+i,type:'short',prompt:i?'وضح استخدام أداة الفحص.':'ما وظيفة العدسة في الجهاز؟',expression:undefined,
 options:[],answer:i?'أداة للفحص':'تكبر الصورة',rubric:'علامتان للإجابة الصحيحة',marks:2,sourceLessonId:'lesson-test',sourceEvidence:[`lesson-test:concept:${i?'two':'one'}`],answerEvidence:[`lesson-test:concept:${i?'two':'one'}`],sources:[{page:i?9:8}],items:undefined}));
 a.target=4;a.difficulty='متوازن';a.duration=45;
 a.generationMeta={mode:'real',provider:'offline-test',generatedAt:a.createdAt,sourceLessonIds:a.scope.lessonIds,sourceEditionIds:[a.scope.bookEdition]};
 const config={...a.creationConfig!,target:4,duration:45,difficulty:'متوازن',lessonIds:['lesson-test'],rows:a.creationConfig!.rows.map(r=>({...r,enabled:r.type==='short',count:2,marks:2}))};
 const context:QualityContext={config,packs:[pack],allowedPages:[8,9],lessonIds:['lesson-test']};a.creationConfig=config;
 return {a,context,pack};
}
const blocking=(a:Artifact,c:QualityContext)=>evaluateGenerationQuality(a,c).report.issuesFound.filter(i=>i.severity==='BLOCK');

test('worksheet and monthly exam pass shared gates without changing contracts or inputs',async()=>{
 for(const type of ['worksheet','exam'] as const){const {a,context}=fixture(type);context.documentType=type==='exam'?'monthly_exam':'worksheet';const before=structuredClone(a);
  const result=await runGenerationQuality(a,context);assert.deepEqual(a,before);assert.equal(result.generationMeta!.quality!.status,'PASS');
  assert.equal(result.questions.length,2);assert.equal(result.target,4);assert.ok(result.generationMeta!.quality!.checksRun.includes('assessment_rules'));
 }
});
test('unknown evidence, cross-lesson evidence and source pages fail closed',async()=>{
 for(const tamper of [(a:Artifact)=>{a.questions[0].answerEvidence=['other:concept:one'];},(a:Artifact)=>{a.questions[0].sources=[{page:15}];},(a:Artifact)=>{a.questions[0].sourceLessonId='other';},(a:Artifact)=>{a.scope.lessonIds=['other'];}]){
  const {a,context}=fixture();tamper(a);await assert.rejects(runGenerationQuality(a,context),GenerationQualityError);
 }
});
test('answer keys require answer evidence, unique MCQ option, complete answers/rubrics and true-false values',()=>{
 const {a,context}=fixture();a.questions[0].answerEvidence=[];assert.ok(blocking(a,context).some(i=>i.code==='missing_evidence'));
 a.questions[0].answerEvidence=['lesson-test:concept:one'];a.questions[0].type='mcq';a.questions[0].options=['أداة للفحص','تصغر الصورة','تخفي الصورة','تحرك الصورة'];a.questions[0].answer='  ا\u0654داة للفحص  ';
 let r=evaluateGenerationQuality(a,context);assert.equal(r.artifact.questions[0].answer,'أداة للفحص');assert.ok(r.report.autoFixes.some(f=>f.code==='answer_option_canonicalized'));
 a.questions[0].answer='جواب مجهول';assert.ok(blocking(a,context).some(i=>i.code==='answer_not_in_options'));
 a.questions[0].type='true_false';assert.ok(blocking(a,context).some(i=>i.code==='invalid_true_false_answer'));
 a.questions[0].rubric='';assert.ok(blocking(a,context).some(i=>i.code==='answer_key_incomplete'));
});
test('deterministic formatting and declared total fixes retain original AI content without changing factual words',()=>{
 const {a,context}=fixture();a.target=20;a.questions[0].prompt='  ما وظيفة  العدسة في الجهاز؟ ';a.questions[0].sourceEvidence!.push(a.questions[0].sourceEvidence![0]);
 const r=evaluateGenerationQuality(a,context);assert.equal(r.artifact.target,4);assert.equal(r.artifact.questions[0].prompt,'ما وظيفة العدسة في الجهاز؟');
 assert.equal(r.report.originalContent!.questions[0].prompt,a.questions[0].prompt);assert.equal(r.artifact.questions[0].sourceEvidence!.length,1);
 context.explicitFields=new Set(['target']);context.config.target=20;assert.ok(blocking(a,context).some(i=>i.code==='marks_total_mismatch'));
});
test('marks mismatches and requested counts are blocked rather than silently moving marks or deleting questions',()=>{
 const {a,context}=fixture('exam');a.questions[0].marks=3;assert.ok(blocking(a,context).some(i=>i.code==='marks_total_mismatch'));
 a.questions[0].marks=2;context.config.rows.find(r=>r.type==='short')!.count=3;assert.ok(blocking(a,context).some(i=>i.code==='requested_question_mix_mismatch'));
});
test('exact and near duplicate questions are detected, including nested items',()=>{
 const {a,context}=fixture();a.questions[1].prompt=a.questions[0].prompt;assert.ok(blocking(a,context).some(i=>i.code==='duplicate_question'));
 a.questions[0].prompt='اشرح وظيفة العدسة داخل المجهر أثناء فحص الشريحة الزجاجية بعناية اليوم';a.questions[1].prompt=a.questions[0].prompt+' فقط';assert.ok(blocking(a,context).some(i=>i.code==='near_duplicate_question'));
 a.questions[1].items=[{id:'nested-a',prompt:a.questions[0].prompt,marks:2,answer:'تكبر الصورة',rubric:'علامتان'}];assert.ok(blocking(a,context).some(i=>i.code==='duplicate_question'));
});
test('partial question repair is limited to affected item, retains identity/marks and reruns evidence checks',async()=>{
 const {a,context}=fixture();a.questions[1].answer='';const first=structuredClone(a.questions[0]);let calls=0;
 const repaired=await runGenerationQuality(a,context,async(target,current)=>{calls++;assert.equal(target.id,a.questions[1]!.id);assert.equal(target.kind,'question');return{...current.questions[1],prompt:'صف دور المجهر في فحص العينة.',answer:'تساعد العدسة على تكبير صورة العينة.',rubric:'علامة لشرح وظيفة العدسة'};});
 assert.equal(calls,1);assert.deepEqual(repaired.questions[0],first);assert.equal(repaired.generationMeta!.quality!.repairs.length,1);
 await assert.rejects(runGenerationQuality(a,context,async(_t,current)=>({...current.questions[1],prompt:'سؤال جديد',answerEvidence:['forged']})),GenerationQualityError);
 await assert.rejects(runGenerationQuality(a,context,async(_t,current)=>({...current.questions[1],marks:20})),GenerationQualityError);
});
test('lesson plan validates required roles and timings and can replace only a damaged section',async()=>{
 const {a,context}=fixture('lesson_plan');a.questions=[];
 a.sections=sectionTypes.map((type,i)=>({id:'s'+i,type,title:'عنوان تعليمي',text:'توجيه تعليمي مستند إلى العدسة.',minutes:timedSections.includes(type)?(type==='main_activity'?30:5):undefined,sourceEvidence:['lesson-test:concept:one'],sources:[{page:8}]}));
 assert.equal(a.sections.reduce((n,s)=>n+(s.minutes??0),0),45);await runGenerationQuality(a,context);
 a.sections[3].text='';let calls=0;const before=structuredClone(a.sections);
 const fixed=await runGenerationQuality(a,context,async(t,current)=>{calls++;assert.equal(t.kind,'section');return{...current.sections[3],text:'توجيه صحيح للمعلم عن العدسة.'};});
 assert.equal(calls,1);assert.deepEqual(fixed.sections.filter((_,i)=>i!==3),before.filter((_,i)=>i!==3));
 a.sections[3].minutes=29;await assert.rejects(runGenerationQuality(a,context),GenerationQualityError);
});
test('structured worksheet section headers may be empty; nested marks and answers are checked without forcing flat mix',async()=>{
 const {a,context}=fixture();context.structured=true;context.upstreamAssessmentValidated=true;
 a.sections=[{id:'activity-1',type:'worksheet',title:'نشاط أول',text:'',questionIds:['q0','q1']}];
 a.questions[0].items=[{id:'part-1',prompt:'ما وظيفة العدسة؟',marks:2,answer:'تكبر الصورة',rubric:'علامتان'}];
 await runGenerationQuality(a,context);
 a.questions[0].items[0].marks=1;assert.ok(blocking(a,context).some(i=>i.code==='item_marks_mismatch'));
});
test('learned preferences are checked but explicit current choices always win',()=>{
 const examples=preferenceExamples(),owner=examples[0].history.versions[0].snapshot.generationMeta?.provider;
 assert.ok(owner);const teacherId='teacher-a';
 // Existing history fixture owner is provided by its history audit scope.
 const memory=learnTeacherPreferences(teacherId,examples);
 // Use an actual inferred owner from prior fixture tests if no evidence is applicable.
 const {a,context}=fixture();context.preferences=memory;context.preferenceScope={teacherId,documentType:'worksheet',gradeId:a.scope.gradeId,subjectId:a.scope.subjectId,semesterId:a.scope.semesterId};
 const learned={id:'difficulty',scope:context.preferenceScope,key:'difficulty' as const,value:'سهل',strength:'STRONG' as const,confidence:1,evidenceCount:3,lessonsCount:2,daysCount:2,firstObserved:a.createdAt,lastObserved:a.createdAt,active:true,thresholdMet:true,disabled:false,deleted:false,confirmed:false,global:false};context.preferences=[learned];
 assert.ok(evaluateGenerationQuality(a,context).report.issuesFound.some(i=>i.code==='learned_preferences_not_applied'));
 context.explicitFields=new Set(['difficulty']);assert.ok(!evaluateGenerationQuality(a,context).report.issuesFound.some(i=>i.code==='learned_preferences_not_applied'));
 context.config=applyTeacherPreferences(context.config,[learned],context.preferenceScope);a.difficulty='سهل';context.explicitFields=new Set();assert.ok(!evaluateGenerationQuality(a,context).report.issuesFound.some(i=>i.code==='learned_preferences_not_applied'));
});
test('Arabic corruption blocks, print risk and unsupported semantic inference stay honest warnings',()=>{
 const {a,context}=fixture();a.questions[0].prompt='نص\uFFFD';assert.ok(blocking(a,context).some(i=>i.code==='broken_or_empty_text'));
 a.questions[0].prompt='كلمة'.repeat(300);a.questions[0].answer='ادعاء غير موجود في المصدر';a.printSettings={fontSize:5};const r=evaluateGenerationQuality(a,context);
 assert.ok(r.report.remainingWarnings.some(i=>i.code==='print_overflow_risk'));assert.ok(r.report.informationalFindings?.some(i=>i.code==='answer_semantics_requires_review'&&i.confidence==='LOW'));
 assert.equal(r.artifact.generationMeta!.reviewStatus,'HUMAN_REVIEW_REQUIRED');
});
test('repairable warnings save and persist as a review-required DRAFT without removing the warning',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'quality-warning-draft-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const {a,context}=fixture();a.questions[0].prompt='ملاحظة تعليمية '.repeat(100);
 const result=await runGenerationQuality(a,context);const report=result.generationMeta!.quality!;
 assert.equal(report.status,'WARNING');assert.ok(report.remainingWarnings.some(issue=>issue.code==='print_overflow_risk'&&issue.path==='questions.0.prompt'));
 assert.equal(result.generationMeta!.artifactState,'DRAFT');assert.equal(result.generationMeta!.reviewStatus,'HUMAN_REVIEW_REQUIRED');
 const store=visualArtifactStore(join(dir,'history.sqlite'));
 store.record({requestId:'warning-draft',teacherId:'teacher-a',task:'worksheet',bookEditionId:a.scope.bookEdition,lessonIds:a.scope.lessonIds,pageCount:2,groundingMode:'VISUAL_ONLY',provider:'offline-test',model:'offline-test',requestedAt:a.createdAt,durationMs:0,status:'completed',modelCalls:0},result);
 const saved=store.list('teacher-a')[0]!;assert.equal(saved.generationMeta!.artifactState,'DRAFT');assert.equal(saved.generationMeta!.reviewStatus,'HUMAN_REVIEW_REQUIRED');assert.ok(saved.generationMeta!.quality!.remainingWarnings.some(issue=>issue.code==='print_overflow_risk'));
});
test('quality metadata, original fixes and history survive SQLite refresh with owner isolation; edits invalidate prior quality',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'quality-v2-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const {a,context}=fixture();a.title='  عنوان  ';const result=await runGenerationQuality(a,context);const path=join(dir,'history.sqlite');let store=visualArtifactStore(path);
 store.record({requestId:'quality-request',teacherId:'teacher-a',task:'worksheet',bookEditionId:a.scope.bookEdition,lessonIds:a.scope.lessonIds,pageCount:2,groundingMode:'VISUAL_ONLY',provider:'offline-test',model:'offline-test',requestedAt:a.createdAt,durationMs:0,status:'completed',modelCalls:0},result);
 store=visualArtifactStore(path);assert.deepEqual(store.list('teacher-a')[0].generationMeta!.quality,JSON.parse(JSON.stringify(result.generationMeta!.quality)));assert.equal(store.list('teacher-b').length,0);
 const h=store.historyExamples('teacher-a')[0].history;assert.equal(h.versions[0].snapshot.generationMeta!.quality!.originalContent!.title,a.title);
 const edited=structuredClone(result);edited.questions[0].prompt+=' وضح.';const next=appendVersion(h,edited,'FINAL');assert.equal(next.versions[1].snapshot.generationMeta!.quality!.status,'NEEDS_RECHECK');assert.equal(h.versions[0].snapshot.generationMeta!.quality!.status,'PASS');assert.equal(appendVersion(next,edited,'FINAL').versions.length,2);
 assert.notEqual(qualityFingerprint(result),qualityFingerprint(edited));
 const history=createHistory(result);assert.equal(history.versions[0].snapshot.generationMeta!.quality!.version,'2');
});

test('targeted cached repair uses the existing provider schema and accepts only one question, never a full document',async()=>{
 const {buildTargetedQualityRepair}=await import('../server/curriculum/cached-openai.ts');
 const {a,context,pack}=fixture();const scope={context:{task:'worksheet',config:context.config,input:{task:'worksheet',config:context.config}},pages:[{physicalPage:8},{physicalPage:9}],lessons:[{id:pack.lessonId,pages:[8,9]}]} as unknown as import('../server/curriculum/visual-pilot.ts').Grounding;
 const target={kind:'question' as const,id:'q1',issues:[]};const plan=buildTargetedQualityRepair(scope,[pack as import('../server/curriculum/grounding-pack.ts').LessonGroundingPack],'offline-model',target,a);
 const old=a.questions[1];const wire={title:'ورقة عمل',instructions:'أجب عن السؤال.',insufficientSource:false,lowConfidence:false,groundingSuspect:false,
  questions:[{...old,prompt:'صف استخدام المجهر في الفحص.',expression:null,lessonId:old.sourceLessonId,sourcePages:[9],requiresVisualContext:false}]};
 const replacement=plan.validate(wire);assert.equal(replacement.id,'q1');assert.equal('marks' in replacement&&replacement.marks,2);
 assert.match(plan.spec.instructions,/exactly one replacement question/u);assert.ok(plan.spec.schema);
 assert.throws(()=>plan.validate({...wire,questions:[...wire.questions,...wire.questions]}));
 assert.throws(()=>plan.validate({...wire,questions:[{...wire.questions[0],answerEvidence:['forged']}]}));
});
test('targeted plan repair accepts one section, validates against preserved siblings and rejects a full plan',async()=>{
 const {buildTargetedQualityRepair}=await import('../server/curriculum/cached-openai.ts');
 const {a,context,pack}=fixture('lesson_plan');a.questions=[];
 a.sections=sectionTypes.map((type,i)=>({id:'s'+i,type,title:'عنوان تعليمي',text:type==='materials'?'سبورة، أوراق.':'توجيه للطلبة عن العدسة.',minutes:timedSections.includes(type)?(type==='main_activity'?30:5):undefined,sourceEvidence:['lesson-test:concept:one'],sources:[{page:8}]}));
 const scope={context:{task:'lesson_plan',config:context.config,input:{task:'lesson_plan',config:context.config}},pages:[{physicalPage:8},{physicalPage:9}],lessons:[{id:pack.lessonId,pages:[8,9]}]} as unknown as import('../server/curriculum/visual-pilot.ts').Grounding;
 const plan=buildTargetedQualityRepair(scope,[pack as import('../server/curriculum/grounding-pack.ts').LessonGroundingPack],'offline-model',{kind:'section',id:'s3',issues:[]},a);
 const wire={title:'عنوان',instructions:'توجيه',insufficientSource:false,lowConfidence:false,groundingSuspect:false,sections:[{type:'main_activity',title:'النشاط',text:'يناقش المعلم وظيفة العدسة.',minutes:30,sourceEvidence:['lesson-test:concept:one'],sourcePages:[8],requiresVisualContext:false}]};
 assert.equal(plan.validate(wire).id,'s3');assert.throws(()=>plan.validate({...wire,sections:[...wire.sections,...wire.sections]}));
 assert.throws(()=>plan.validate({...wire,sections:[{...wire.sections[0],sourcePages:[15]}]}));
});

test('quality freshness metadata is not a teacher preference or an additional meaningful save',()=>{
 const {a,context}=fixture();const quality=evaluateGenerationQuality(a,context).report;
 const examples=preferenceExamples();for(const example of examples){
  example.history.versions[0].snapshot.generationMeta!.quality=structuredClone(quality);
  example.history.versions.at(-1)!.snapshot.generationMeta!.quality={...structuredClone(quality),status:'NEEDS_RECHECK'};
  example.current=structuredClone(example.history.versions.at(-1)!.snapshot);
 }
 const memory=learnTeacherPreferences('teacher-a',examples);assert.ok(memory.some(p=>p.key==='difficulty'&&p.active));
});
test('structural markers alone never support factual questions and explicit subtype is preserved',()=>{
 const {a,context}=fixture();a.questions[0].sourceEvidence=['lesson-test:page:8'];a.questions[0].answerEvidence=['lesson-test:lesson'];
 assert.ok(blocking(a,context).some(i=>i.code==='unsupported_evidence'));
 context.documentType='monthly_exam';assert.ok(blocking(a,context).some(i=>i.code==='document_subtype_mismatch'));
});
