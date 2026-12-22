import test from 'node:test';
import assert from 'node:assert/strict';
import {resolveMonthlyExamBlueprint} from '../src/assessment-style/monthly-exam.ts';
import {assessmentScope,schoolAssessmentConfig} from '../src/assessment-style/school-assessments.ts';
import {defaultConfig} from '../src/lib/generation.ts';
import {practicalTrainingSubjectId} from '../src/data/school-subjects.ts';
import {validatePracticalTraining} from '../src/assessment-generation/validators/validatePracticalTraining.ts';
import {compileAssessmentPrompt} from '../src/assessment-generation/compiler/compileAssessmentPrompt.ts';
import {buildPromptInput,groundingSignalsFromPack,normalizeTeacherDifficulty,teacherSelectionDiagnostics,type TeacherAssessmentRequest} from '../src/assessment-generation/live-route.ts';
import {validateResponseSchema} from '../src/assessment-generation/response-gates.ts';
import {adaptGeneratedAssessmentToArtifact} from '../src/document-engine/structured-adapter.ts';
import {answerSpaceForQuestion} from '../src/document-engine/answer-space.ts';
import {buildLiveTeacherGenerationRequest} from '../src/lib/generation-request.ts';
import {GenerationError,practicalAssessmentTypes} from '../src/lib/generation-contract.ts';
import type {GroundingPack} from '../src/assessment-generation/compiler/compilerTypes.ts';
import type {GeneratedAssessmentResponse,GeneratedQuestion} from '../src/assessment-generation/validators/qualityTypes.ts';

const pack:GroundingPack={packKey:'offline-kotlin',lessonId:'lesson-kotlin',lessonTitle:'البرمجة العملية',physicalPages:[12,13],printedPages:[8,9],
 concepts:[1,2,3,4,5].map((n)=>({id:`exercise-${n}`,label:`تمرين برمجي ${n}`,explanation:`اكتب برنامجاً يطبق مهارة ${n} باستخدام بيانات التمرين.`,sourcePages:[12+(n%2)]})),
 facts:[],definitions:[],relationships:[],scientificNotation:[],tables:[],figures:[],learningObjectivesSuggested:[],
 questionOpportunities:[{suggestedType:'problem | programming_exercise',conceptIds:[1,2,3,4,5].map(n=>`exercise-${n}`),sourcePages:[12,13]}]};
function question(n:number,prompt?:string,marks=10):GeneratedQuestion{
 const ref=`${pack.lessonId}:concept:exercise-${n}`;
 const tasks=[
  {prompt:'اكتب برنامج Kotlin يقرأ عددين ويطبع مجموعهما في IntelliJ IDEA.',code:'fun main() { val values = readLine()!!.trim().split(" ").map { it.toInt() }; println(values.sum()) }',explanation:'تقرأ الشفرة عددين وتطبع مجموعهما.',cases:[['2 3\n','5'],['10 -2\n','8']]},
  {prompt:'اكتب برنامج Kotlin يقرأ عددين ويطبع حاصل ضربهما.',code:'fun main() { val values = readLine()!!.trim().split(" ").map { it.toInt() }; println(values[0] * values[1]) }',explanation:'تقرأ الشفرة عددين وتطبع حاصل ضربهما.',cases:[['2 3\n','6'],['4 -2\n','-8']]},
  {prompt:'اكتب برنامجاً يقرأ ثلاثة أعداد ويطبع العدد الأكبر باستخدام if.',code:'fun main() { val values = readLine()!!.trim().split(" ").map { it.toInt() }; val largest = if (values[0] > values[1]) values[0] else values[1]; println(if (largest > values[2]) largest else values[2]) }',explanation:'تقارن الشفرة الأعداد وتطبع الأكبر.',cases:[['2 8 3\n','8'],['10 -2 4\n','10']]},
  {prompt:'اكتب برنامج Kotlin يقرأ ثلاثة أعداد ويحسب مجموعها باستخدام حلقة for.',code:'fun main() { val values = readLine()!!.trim().split(" ").map { it.toInt() }; var total = 0; for (value in values) total += value; println(total) }',explanation:'تجمع الشفرة القيم داخل حلقة ثم تطبع الناتج.',cases:[['2 3 4\n','9'],['10 -2 1\n','9']]},
  {prompt:'اكتب برنامجاً يقرأ ثلاث علامات في مصفوفة ويطبع أعلى علامة.',code:'fun main() { val values = readLine()!!.trim().split(" ").map { it.toInt() }; val marks = arrayOf(values[0], values[1], values[2]); println(marks.maxOrNull()) }',explanation:'تخزن الشفرة العلامات في مصفوفة ثم تطبع أعلاها.',cases:[['2 8 3\n','8'],['10 -2 4\n','10']]},
 ];
 const task=tasks[(n-1)%tasks.length]!;const code=task.code;
 const first=Math.floor(marks*.3),second=Math.floor(marks*.4);
 return {id:`task-${n}`,kind:'practical_scenario',questionType:'practical_scenario',prompt:prompt??task.prompt,problemStatement:task.prompt,marks,
  options:null,parts:[],items:[],visualRef:null,comparisonSubjects:null,comparisonDimensions:null,cognitiveLevel:'application',difficulty:'balanced',expectedAnswer:code,rubric:[{point:'قراءة المدخلات',marks:first},{point:'تنفيذ المعالجة والطباعة',marks:second},{point:'تحقق السلوك والمخرجات',marks:marks-first-second}],evidenceRefs:[ref],
  practicalReference:{language:'kotlin',code,explanation:task.explanation,testCases:task.cases.map(([input,expectedOutput])=>({input,expectedOutput:`${expectedOutput}\n`}))}};
}
function response(qs:GeneratedQuestion[]):GeneratedAssessmentResponse{return{metadata:{title:'تقييم عملي',documentType:'monthly_exam',totalMarks:qs.reduce((sum,q)=>sum+q.marks,0),durationMinutes:60,sourceLessonIds:[pack.lessonId]},sections:qs.map((q,i)=>({id:`s${i+1}`,title:`المهمة ${i+1}`,purpose:'تنفيذ مهمة برمجية',marks:q.marks,evidenceRefs:q.evidenceRefs,questions:[q]}))};}
const blueprint=(marks:number)=>resolveMonthlyExamBlueprint({grade:11,subject:'practical_training',documentType:'monthly_exam',totalMarks:marks,difficulty:'balanced',sourceLessonIds:[pack.lessonId]});
test('Grade 11 Practical Training task count and marks scale across all four assessments',()=>{
 const scope=assessmentScope({gradeId:'grade-11',subjectId:practicalTrainingSubjectId,branchLabel:'صناعي'}),types=['daily_exam','monthly_exam','daily_exam_2','final_exam'] as const;
 const marks=[20,40,20,80],counts=[2,4,2,5];
 types.forEach((type,i)=>{const config=schoolAssessmentConfig(type,scope,defaultConfig('exam','lesson-kotlin'));const problem=config.rows.find(r=>r.type==='problem')!;
  assert.equal(config.target,marks[i]);assert.equal(problem.count,counts[i]);assert.equal(problem.enabled,true);assert.ok(config.rows.filter(r=>r.enabled).every(r=>r.type==='problem'));});
 for(const total of marks){const b=resolveMonthlyExamBlueprint({grade:11,subject:'practical_training',documentType:'monthly_exam',totalMarks:total,difficulty:'balanced'});
  assert.equal(b.sections.length,counts[marks.indexOf(total)]);assert.equal(b.sections.reduce((sum,s)=>sum+s.marks,0),total);}
});
test('Practical Training requests stay assessment-typed and route through the Kotlin task contract for all four types',()=>{
 const ids=['lesson-kotlin','lesson-kotlin-2','lesson-kotlin-3','lesson-kotlin-4'];
 const expected=[20,40,20,80];
 for(const [index,type] of practicalAssessmentTypes.entries()){
  const raw={task:'exam' as const,documentType:type,selection:{gradeId:'grade-11',subjectId:practicalTrainingSubjectId,assignmentId:'assignment-practical',unitId:'unit-practical',lessonId:ids[0],lessonIds:ids},config:{...defaultConfig('exam',ids[0]),lessonIds:ids}};
  const request=buildLiveTeacherGenerationRequest(raw);
  assert.equal(request.task,'exam');assert.equal(request.documentType,type);assert.equal(request.config.target,expected[index]);
  assert.deepEqual(request.config.rows.filter(row=>row.enabled).map(row=>row.type),['problem']);
  assert.equal(request.config.rows.find(row=>row.type==='problem')?.count,[2,4,2,5][index]);
  assert.deepEqual(request.config.lessonIds,ids);
  const planRequest={...request,task:'exam' as const,documentType:'monthly_exam' as const};
  const selectionDiagnostics=teacherSelectionDiagnostics(planRequest,normalizeTeacherDifficulty(request.config.difficulty));
  const bp=resolveMonthlyExamBlueprint({grade:11,subject:'practical_training',documentType:'monthly_exam',totalMarks:request.config.target,difficulty:'balanced',groundingSignals:groundingSignalsFromPack(pack),sourceLessonIds:ids});
  const compiled=compileAssessmentPrompt(buildPromptInput({request:planRequest,pack,blueprint:bp,documentType:'monthly_exam',grade:11,subject:'practical_training',difficulty:'balanced',selectionDiagnostics,packs:[pack]}));
  assert.match(compiled.generationInstructions,/Kotlin/u);assert.match(compiled.generationInstructions,/IntelliJ/u);
  const generated=response(bp.sections.map((section,i)=>question(i+1,undefined,section.marks)));
  generated.metadata!.documentType='monthly_exam';generated.metadata!.totalMarks=request.config.target;generated.metadata!.durationMinutes=request.config.duration;generated.metadata!.sourceLessonIds=ids;
  const schema=validateResponseSchema(generated,compiled.responseSchema);assert.equal(schema.ok,true,schema.errors.join('; '));
  const findings=validatePracticalTraining({response:generated,blueprint:bp,groundingPack:pack});
  assert.deepEqual(findings.filter(f=>f.severity==='FAIL'),[],type);
  const artifact=adaptGeneratedAssessmentToArtifact(generated,pack,{title:'تقييم عملي',instructions:'نفذ المهام',lessonId:ids[0]!});
  assert.equal(artifact.questions.length,bp.sections.length);assert.equal(artifact.title,'تقييم عملي');
  assert.ok(artifact.questions.every(q=>q.type==='problem'&&q.questionType==='practical_scenario'&&q.practicalReference));
 }
 assert.throws(()=>buildLiveTeacherGenerationRequest({task:'worksheet',selection:{gradeId:'grade-11',subjectId:practicalTrainingSubjectId},config:defaultConfig('worksheet','lesson-kotlin')}),
  (error:unknown)=>error instanceof GenerationError&&error.code==='practical_assessment_type_required');
});
test('coding tasks require executable Kotlin, a proposed answer key, and a source exercise',()=>{
 const findings=validatePracticalTraining({response:response([question(1),question(2,`أكمل برنامج Kotlin حتى يقرأ عددين ويطبع حاصل ضربهما في IntelliJ.`)]),blueprint:blueprint(20),groundingPack:pack});
 assert.deepEqual(findings.filter(f=>f.severity==='FAIL'),[]);
 const missing=structuredClone(question(1));delete missing.practicalReference;
 assert.ok(validatePracticalTraining({response:response([missing]),blueprint:blueprint(10),groundingPack:pack}).some(f=>f.code==='practical_reference_solution_incomplete'));
 const noSource=question(1);noSource.evidenceRefs=[];
 assert.ok(validatePracticalTraining({response:response([noSource]),blueprint:blueprint(10),groundingPack:pack}).some(f=>f.code==='practical_requires_source_exercise'));
});
test('Practical Training schema requires Kotlin reference code and forbids theory types',()=>{
 const scope=assessmentScope({gradeId:'grade-11',subjectId:practicalTrainingSubjectId,branchLabel:'صناعي'});
 const config=schoolAssessmentConfig('monthly_exam',scope,defaultConfig('exam',pack.lessonId));
 const request:TeacherAssessmentRequest={task:'exam',documentType:'monthly_exam',selection:{gradeId:'grade-11',subjectId:practicalTrainingSubjectId,assignmentId:'assignment-practical',unitId:'unit-practical',lessonId:pack.lessonId},config};
 const selectionDiagnostics=teacherSelectionDiagnostics(request,normalizeTeacherDifficulty(config.difficulty));
 const bp=resolveMonthlyExamBlueprint({grade:11,subject:'practical_training',documentType:'monthly_exam',totalMarks:40,difficulty:'balanced',groundingSignals:groundingSignalsFromPack(pack),sourceLessonIds:[pack.lessonId]});
 const compiled=compileAssessmentPrompt(buildPromptInput({request,pack,blueprint:bp,documentType:'monthly_exam',grade:11,subject:'practical_training',difficulty:'balanced',selectionDiagnostics,packs:[pack]}));
 assert.equal(bp.sections.length,4);assert.ok(JSON.stringify(compiled.generationInstructions).includes('teacher-only'));assert.ok(!JSON.stringify(compiled.generationInstructions).includes('compiled and executed'));
 const schemaCheck=validateResponseSchema(response([question(1),question(2),question(3),question(4)]),compiled.responseSchema);assert.equal(schemaCheck.ok,true,schemaCheck.errors.join('; '));
 const schema=compiled.responseSchema.properties as {sections:{items:{properties:{questions:{items:{anyOf?:{properties:Record<string,unknown>}[];properties?:Record<string,unknown>}}}}}};
 const qSchema=(schema.sections.items.properties.questions.items.anyOf?.[0]??schema.sections.items.properties.questions.items.properties!) as Record<string,unknown>;
 const props=qSchema.properties as Record<string,unknown>;
 assert.ok(((props.practicalReference as {properties:Record<string,unknown>}).properties).code);
 assert.deepEqual((props.questionType as {enum:string[]}).enum,['practical_scenario']);
});
test('MCQ, true/false, definitions, and recall-only tasks are hard blocked',()=>{
 for(const [type,prompt] of [['mcq','اختر الإجابة الصحيحة حول تعريف الخوارزمية.'],['true_false','صح أم خطأ: Kotlin لغة برمجة.'],['definition','عرّف مفهوم الحلقة التكرارية.'],['short_answer','اذكر أنواع البيانات في Kotlin.']] as const){
  const q=question(1,prompt);q.questionType=type;q.kind=type;
  const findings=validatePracticalTraining({response:response([q]),blueprint:blueprint(10),groundingPack:pack});
  assert.ok(findings.some(f=>f.code==='practical_disallows_theory_only'),type);
  assert.ok(findings.some(f=>f.code==='practical_requires_executable_task'),type);
 }
});
test('duplicate and near-duplicate programming tasks remain question-targeted warnings',()=>{
 const first=question(1,'اكتب برنامج Kotlin يقرأ أربع علامات ثم يحسب المتوسط ويطبع النتيجة داخل IntelliJ IDEA.');
 const exact=question(2,'اكتب برنامج Kotlin يقرأ أربع علامات ثم يحسب المتوسط ويطبع النتيجة داخل IntelliJ IDEA.');
 const near=question(3,'اكتب برنامج Kotlin يقرأ أربع علامات ثم يحسب المتوسط ويطبع الناتج باستخدام IntelliJ IDEA.');
 first.problemStatement=first.prompt;exact.problemStatement=exact.prompt;near.problemStatement=near.prompt;
 const findings=validatePracticalTraining({response:response([first,exact,near]),blueprint:blueprint(30),groundingPack:pack});
 const exactIssue=findings.find(f=>f.code==='practical_duplicate_task');assert.equal(exactIssue?.severity,'WARNING');assert.equal(exactIssue?.path,'sections[1].questions[0]');
 const nearIssue=findings.find(f=>f.code==='practical_near_duplicate_task');assert.equal(nearIssue?.severity,'WARNING');assert.equal(nearIssue?.path,'sections[1].questions[0]');
});
test('all assessment types pass static Practical Training validation without a server compiler',()=>{
 for(const [documentType,total,count] of [['daily_exam',20,2],['monthly_exam',40,4],['daily_exam_2',20,2],['final_exam',80,5]] as const){
  const b=blueprint(total);const qs=Array.from({length:count},(_,i)=>question(i+1,undefined,b.sections[i]!.marks));const generated=response(qs);generated.metadata!.documentType=documentType;generated.metadata!.totalMarks=total;
  const findings=validatePracticalTraining({response:generated,blueprint:blueprint(total),groundingPack:pack});
  assert.deepEqual(findings.filter(f=>f.severity==='FAIL'),[],documentType);
 }
});
test('static reference checks reject placeholders and missing task-required constructs',()=>{
 const placeholder=question(1);placeholder.practicalReference!.code='// TODO: write the solution here';
 assert.ok(validatePracticalTraining({response:response([placeholder]),blueprint:blueprint(10),groundingPack:pack}).some(f=>f.code==='practical_reference_solution_incomplete'));
 const mismatch=question(1);mismatch.practicalReference!.code='fun main() { println("done") }';
 assert.ok(validatePracticalTraining({response:response([mismatch]),blueprint:blueprint(10),groundingPack:pack}).some(f=>f.code==='practical_task_solution_mismatch'));
});
test('adaptation preserves textbook evidence and shows reference solution only in the teacher answer key',()=>{
 const r=response([question(1)]),artifact=adaptGeneratedAssessmentToArtifact(r,pack,{title:'تقييم عملي',instructions:'نفذ المهام',lessonId:pack.lessonId});
 const q=artifact.questions[0]!;assert.equal(q.type,'problem');assert.deepEqual(q.practicalReference?.testCases,question(1).practicalReference!.testCases);
 assert.equal(q.sourceExercise?.lessonId,pack.lessonId);assert.deepEqual(q.sources?.map(s=>s.page),[13]);
 assert.match(q.answer,/حل نموذجي مقترح/);assert.match(q.answer,/fun main/);assert.match(q.answer,/الناتج المتوقع: 5/);assert.match(q.answer,/الائتمان الجزئي/);assert.equal(q.questionType,'practical_scenario');
 assert.equal(answerSpaceForQuestion({id:q.id,kind:'calculation',questionType:q.questionType,prompt:q.prompt,answerSpaceHint:q.answerSpaceHint}).lines,14);
});
test('theory subjects are not forced through the Practical Training contract',()=>{
 const other={...blueprint(20),subjectProfile:'science' as const};
 assert.deepEqual(validatePracticalTraining({response:response([question(1,'عرّف الحلقة.')]),blueprint:other,groundingPack:pack}),[]);
});
