import test from 'node:test';
import assert from 'node:assert/strict';
import {buildTeacherGenerationRequest,buildLiveTeacherGenerationRequest,monthlyExamConfigForLesson} from '../src/lib/generation-request.ts';
import {defaultConfig} from '../src/lib/generation.ts';
import {documentTypeFromSearch,monthlyExamCreateHref} from '../src/lib/creation-route.ts';
const selection={gradeId:'grade-08',subjectId:'science',semester:1,assignmentId:'official-375efc827963afb6f9',unitId:'unit-01',lessonId:'lesson-01-01'};
const tasks: readonly ('worksheet' | 'lesson_plan')[] = ['worksheet','lesson_plan'];
for(const task of tasks)test(`wizard ${task} request preserves exact scope and options offline`,()=>{
  const config=defaultConfig(task,selection.lessonId),before=JSON.stringify({selection,config});
  const request=buildLiveTeacherGenerationRequest({task,selection,config});
  assert.equal(request.task,task);assert.deepEqual(request.selection,selection);assert.equal('documentType' in request,false);assert.equal(JSON.stringify({selection,config}),before);
  assert.notEqual(request.config.lessonIds,config.lessonIds);
  if(task==='worksheet'){
    assert.deepEqual(request.config,config);
    assert.notEqual(request.config.rows,config.rows);
  }else{
    // lesson_plan omits assessment fields (rows, target)
    assert.ok(!('rows' in request.config));
    assert.ok(!('target' in request.config));
    const expectedKeys = new Set(['duration','difficulty','instructions','approach','lessonIds']);
    assert.deepEqual(new Set(Object.keys(request.config)), expectedKeys);
  }
});
test('wizard monthly exam carries explicit subtype from route into the existing builder',()=>{
  const href=monthlyExamCreateHref('');const subtype=documentTypeFromSearch(new URL(href,'http://localhost').search);
  assert.equal(subtype,'monthly_exam');const request=buildLiveTeacherGenerationRequest({task:'exam',documentType:subtype,selection,config:monthlyExamConfigForLesson(selection.lessonId)});
  assert.equal(request.task,'exam');assert.equal(request.documentType,'monthly_exam');assert.deepEqual(request.selection,selection);assert.equal(request.config.duration,35);
});
test('wizard ordinary live exam remains blocked without explicit supported subtype',()=>{
  assert.throws(()=>buildLiveTeacherGenerationRequest({task:'exam',selection,config:defaultConfig('exam',selection.lessonId)}),/document_type_required/);
});
test('wizard fixture request shape remains independent of visual wrappers',()=>{
  const request=buildTeacherGenerationRequest({task:'worksheet',selection,config:defaultConfig('worksheet',selection.lessonId)});
  assert.deepEqual(Object.keys(request).sort(),['config','selection','task']);assert.deepEqual(Object.keys(request.selection).sort(),Object.keys(selection).sort());
});