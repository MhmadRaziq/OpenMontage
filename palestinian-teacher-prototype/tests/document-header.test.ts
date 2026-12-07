import test from 'node:test';import assert from 'node:assert/strict';import {mkdtempSync,rmSync} from 'node:fs';import {tmpdir} from 'node:os';import {join} from 'node:path';
import {validateDocumentHeader} from '../src/document-engine/header-settings.ts';
import {visualArtifactStore} from '../server/local/visual-artifacts.ts';import {initialState} from '../src/lib/storage.ts';
import {adaptArtifactToAssessmentDocument} from '../src/document-engine/adapter.ts';import {renderAssessmentDocument} from '../src/document-engine/renderer.ts';
import {qualityFingerprint} from '../src/lib/generation-quality.ts';
const header={schoolName:'مدرسة الاختبار',directorate:'رام الله',title:'اختبار مهارات عملية',day:'الأحد',date:'2026-12-06',durationMinutes:50,grade:'الحادي عشر الصناعي',section:'ب',semester:'الفصل الأول',academicYear:'2026/2027',instructions:'اقرأ المسألة جيدا.\nأجب عن الأجزاء الثلاثة.',showEmblem:false};
test('header edits are versioned, restore defaults, survive reopen and keep source/content/owner isolation',t=>{
 const dir=mkdtempSync(join(tmpdir(),'header-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));const path=join(dir,'test.sqlite3'),store=visualArtifactStore(path),a=structuredClone(initialState().artifacts.find(a=>a.type==='exam')!);
 store.record({requestId:'test',teacherId:'teacher-a',task:'exam',bookEditionId:a.scope.bookEdition,lessonIds:a.scope.lessonIds,pageCount:1,groundingMode:'VISUAL_ONLY',provider:'mock',model:'mock',requestedAt:a.createdAt,durationMs:0,status:'completed',modelCalls:0},a);
 const edited={...a,documentHeader:header};assert.notEqual(qualityFingerprint(edited),qualityFingerprint(a));
 const next=store.historyAction('teacher-a',a.id,{action:'save',expectedVersion:1,artifact:edited})!;
 assert.equal(next.history.versions.length,2);assert.ok(next.history.versions[1].fromOriginal.some(s=>s.path==='documentHeader'));
 const reopened=visualArtifactStore(path).list('teacher-a')[0];assert.deepEqual(reopened.documentHeader,header);assert.deepEqual(reopened.scope,a.scope);assert.deepEqual(reopened.questions,a.questions);assert.equal(reopened.curriculumSnapshot,a.curriculumSnapshot);
 assert.deepEqual(visualArtifactStore(path).list('teacher-b'),[]);
 const reset=store.historyAction('teacher-a',a.id,{action:'save',expectedVersion:2,artifact:{...reopened,documentHeader:{}}})!;assert.deepEqual(reset.artifact.documentHeader,{});
 const restored=store.historyAction('teacher-a',a.id,{action:'restore',expectedVersion:3,version:2})!;assert.deepEqual(restored.artifact.documentHeader,header);
});
test('header cannot change subject, assessment type, marks or source identity',()=>{
 for(const key of ['subject','assessmentType','examTypeLabel','marks','target','assignmentId','sourcePages'])assert.throws(()=>validateDocumentHeader({[key]:'forged'}));
 for(const value of [{durationMinutes:0},{durationMinutes:301},{showEmblem:'yes'},{title:'x'.repeat(301)}])assert.throws(()=>validateDocumentHeader(value));
});
test('header output uses escaped overrides while protecting canonical subject/type and total',()=>{
 const a={...initialState().artifacts.find(a=>a.type==='exam')!,documentHeader:header};const doc=adaptArtifactToAssessmentDocument(a,{template:'monthly_exam'});
 const html=renderAssessmentDocument(doc,'STUDENT',{schoolName:header.schoolName,directorateName:header.directorate});
 for(const text of [header.schoolName,header.directorate,header.title,header.day,header.date,header.grade,header.section,header.semester,header.academicYear,'اقرأ المسألة جيدا.'])assert.ok(html.includes(text),text);
 assert.ok(html.includes(a.scope.subjectLabel));assert.ok(html.includes('اختبار شهري'));assert.ok(!html.includes('data-emblem='));assert.equal(doc.metadata.totalMarks,a.target);
 const malicious=adaptArtifactToAssessmentDocument({...a,documentHeader:{title:'<script>alert(1)</script>'}},{template:'monthly_exam'});assert.ok(renderAssessmentDocument(malicious,'STUDENT').includes('&lt;script&gt;'));
});
