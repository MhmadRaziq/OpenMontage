import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolveMonthlyExamBlueprint} from '../src/assessment-style/monthly-exam.ts';
import {validatePracticalTraining} from '../src/assessment-generation/validators/validatePracticalTraining.ts';
import type {GroundingPack} from '../src/assessment-generation/compiler/compilerTypes.ts';
import type {GeneratedAssessmentResponse} from '../src/assessment-generation/validators/qualityTypes.ts';

const failed=JSON.parse(readFileSync('tests/fixtures/grade11-practical-monthly-failed-response.json','utf8')) as GeneratedAssessmentResponse;
function groundingFor(response:GeneratedAssessmentResponse):GroundingPack[]{
 const ids=new Map<string,{lessonId:string;pages:Set<number>}>();
 for(const question of response.sections.flatMap(section=>section.questions??[])){
  for(const ref of question.evidenceRefs??[]){const m=/^(.*):concept:(.+)$/u.exec(ref);if(m){const found=ids.get(m[1]!)??{lessonId:m[1]!,pages:new Set<number>()};ids.set(ref,{...found,lessonId:m[1]!});}}
 }
 const lessons=[...new Set([...ids.values()].map(item=>item.lessonId))];
 return lessons.map(lessonId=>{
  const concepts=[...ids.entries()].filter(([,entry])=>entry.lessonId===lessonId).map(([ref])=>({id:ref.slice(`${lessonId}:concept:`.length),label:ref,explanation:'تمرين عملي من الدرس',sourcePages:[44]}));
  return {packKey:`offline-${lessonId}`,lessonId,lessonTitle:'درس عملي',physicalPages:[44,45,48,54],printedPages:[44,45,48,54],concepts,facts:[],definitions:[],relationships:[],scientificNotation:[],tables:[],figures:[],learningObjectivesSuggested:[],questionOpportunities:[{suggestedType:'problem | programming_exercise',conceptIds:concepts.map(concept=>concept.id),sourcePages:[44,45,48,54]}]};
 });
}

test('latest failed Practical Training monthly response no longer misreads مجموعة as a summation task',()=>{
 const blueprint=resolveMonthlyExamBlueprint({grade:11,subject:'practical_training',documentType:'monthly_exam',totalMarks:40,difficulty:'balanced',sourceLessonIds:failed.metadata!.sourceLessonIds});
 const findings=validatePracticalTraining({response:failed,blueprint,groundingPack:groundingFor(failed)});
 const mismatch=findings.filter(issue=>issue.code==='practical_task_solution_mismatch');
 assert.deepEqual(mismatch,[]);
 assert.equal(failed.sections[3]!.questions![0]!.prompt.includes('مجموعة أخرى من القيم'),true);
 const oneDefect=structuredClone(failed);oneDefect.sections[3]!.questions![0]!.practicalReference!.code='fun main() { println("done") }';
 const targeted=validatePracticalTraining({response:oneDefect,blueprint,groundingPack:groundingFor(oneDefect)}).filter(issue=>issue.code==='practical_task_solution_mismatch');
 assert.deepEqual(targeted.map(issue=>({severity:issue.severity,path:issue.path})),[{severity:'FAIL',path:'sections[3].questions[0].practicalReference.code'}]);
});
