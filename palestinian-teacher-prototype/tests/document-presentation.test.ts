import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
import {displayPrompt} from '../src/document-engine/presentation.ts';
import {adaptGeneratedAssessmentToArtifact} from '../src/document-engine/structured-adapter.ts';
import {compilerPackFromLessonPack} from '../server/curriculum/assessment-route.ts';
import {adaptArtifactToAssessmentDocument} from '../src/document-engine/adapter.ts';
import {renderAssessmentDocument} from '../src/document-engine/renderer.ts';
import {reviewedWorksheetArtifact} from '../src/document-engine/fixtures.ts';
import type {GeneratedAssessmentResponse} from '../src/assessment-generation/validators/qualityTypes.ts';import type {LessonGroundingPack} from '../server/curriculum/grounding-pack.ts';
const data=JSON.parse(readFileSync('tests/fixtures/practical-four-scenarios.json','utf8')) as {response:GeneratedAssessmentResponse;packs:LessonGroundingPack[]};
test('display cleanup removes only matching labels and grading annotations, preserves mathematical values',()=>{
 assert.equal(displayPrompt('أ) حلل المسألة (3 علامات)','أ)',3),'حلل المسألة');
 assert.equal(displayPrompt('(ب) اكتب الخوارزمية (٣ علامات)','ب)',3),'اكتب الخوارزمية');
 assert.equal(displayPrompt('احسب (3) × 10 (4 علامات)',undefined,3),'احسب (3) × 10 (4 علامات)');
});
test('practical renderer has one main marks label and one label per part, with immutable source content',()=>{
 const before=JSON.stringify(data);const adapted=adaptGeneratedAssessmentToArtifact(data.response,data.packs.map(compilerPackFromLessonPack),{title:'اختبار عملي',instructions:'أجب',lessonId:data.packs[0].lessonId});
 const doc=adaptArtifactToAssessmentDocument({...reviewedWorksheetArtifact,...adapted,type:'exam',target:40},{template:'monthly_exam'});
 const html=renderAssessmentDocument(doc,'STUDENT');
 assert.equal((html.match(/class="assessment-section-title"/g)??[]).length,4);
 assert.equal((html.match(/class="assessment-question-header"/g)??[]).length,0);
 assert.equal((html.match(/class="assessment-problem-statement"/g)??[]).length,4);
 assert.equal((html.match(/class="assessment-part-header"/g)??[]).length,12);
 assert.equal((html.match(/class="assessment-part-prompt">[أبج]\)/g)??[]).length,0);
 assert.equal(JSON.stringify(data),before);
});
