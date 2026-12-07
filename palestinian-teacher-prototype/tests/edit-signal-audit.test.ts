import assert from 'node:assert/strict';
import test from 'node:test';
import {initialState} from '../src/lib/storage.ts';
import {appendVersion,createHistory,documentDiff,duplicateHistory,canonical} from '../src/lib/document-history.ts';
import {assessEditSignal,auditHistorySignals,signalScope} from '../reference/teacher-memory/edit-signal-audit.ts';

const fixture=()=>initialState().artifacts[0];
function finalized(edit:(a:ReturnType<typeof fixture>)=>void){
 const original=fixture(),edited=structuredClone(original);edit(edited);
 const history=appendVersion(createHistory(original),edited,'FINAL');
 return {original,edited,history};
}
for(const [name,edit,kind] of [
 ['count',(a:ReturnType<typeof fixture>)=>{a.questions.pop();},'question_count_changed'],
 ['type',(a:ReturnType<typeof fixture>)=>{a.questions[0].type='short';},'question_type_changed'],
 ['difficulty',(a:ReturnType<typeof fixture>)=>{a.difficulty='سهل';},'difficulty_changed'],
 ['marks',(a:ReturnType<typeof fixture>)=>{a.questions[0].marks++;},'marks_changed'],
 ['answer',(a:ReturnType<typeof fixture>)=>{a.questions[0].answer='تصحيح';},'answer_key_changed'],
] as const)test(`existing history fixture captures strong ${name} evidence without learning`,()=>{
 const {history}=finalized(edit);const audit=auditHistorySignals(history,'teacher-a');
 const signal=audit.signals.find(s=>s.signal.kind===kind)!;assert.equal(signal.classification,'STRONG');
 assert.equal(audit.reason,'PROVISIONAL_SINGLE_DOCUMENT_OBSERVATIONS_NOT_PREFERENCES');
 if(kind==='answer_key_changed'){assert.equal(signal.preferenceCandidate,false);assert.equal(signal.minimumDistinctDocuments,null);}
 else assert.ok(signal.minimumDistinctDocuments!>=3);
});
test('section order is strong only for a true permutation, not add/remove or duplicate IDs',()=>{
 const {history}=finalized(a=>{a.sections=[{id:'one',title:'أ',text:'أ'},{id:'two',title:'ب',text:'ب'}];});
 // Build an existing plan fixture with both sections before the edit.
 const a=initialState().artifacts.find(a=>a.type==='lesson_plan')!,b=structuredClone(a);b.sections.reverse();
 const signal=documentDiff(a,b).find(s=>s.kind==='section_order_changed')!;
 assert.equal(assessEditSignal(signal).classification,'STRONG');
 for(const after of [['one'],['one','one']])assert.equal(assessEditSignal({kind:'section_order_changed',path:'sections.order',before:['one','two'],after}).classification,'IGNORED');
 assert.equal(auditHistorySignals(history,'teacher-a').signals.find(s=>s.signal.kind==='section_order_changed')?.classification,'IGNORED');
});
test('wording, punctuation, whitespace and formatting never become strong structural preferences',()=>{
 for(const [after,classification] of [['صياغة أوضح','WEAK'],['أجب،','IGNORED'],['  أجب  ','IGNORED']] as const){
  const {history}=finalized(a=>{a.questions[0].prompt=after;});
  const baseline=history.versions[0].snapshot;baseline.questions[0].prompt='أجب';
  history.versions.at(-1)!.fromOriginal=documentDiff(baseline,history.versions.at(-1)!.snapshot);
  const signal=auditHistorySignals(history,'teacher-a').signals.find(s=>s.signal.path.endsWith('.prompt'))!;
  assert.equal(signal.classification,classification);
 }
 assert.equal(assessEditSignal({kind:'formatting_changed',path:'printSettings',before:{fontSize:12},after:{fontSize:14}}).classification,'WEAK');
 assert.equal(assessEditSignal({kind:'formatting_changed',path:'title',before:'عنوان',after:'عنوان!'}).classification,'IGNORED');
 assert.equal(assessEditSignal({kind:'formatting_changed',path:'schoolName',before:'أ',after:'ب'}).classification,'IGNORED');
 assert.equal(assessEditSignal({kind:'formatting_changed',path:'printSettings',before:{showAnswers:false},after:{showAnswers:true}}).preferenceCandidate,false);
});
test('repeated saves and finalize do not multiply one document observation',()=>{
 const a=fixture(),b={...a,difficulty:'سهل'};let history=createHistory(a);
 history=appendVersion(history,b,'EDITED');history=appendVersion(history,{...b,title:'عنوان آخر'},'EDITED');history=appendVersion(history,{...b,title:'عنوان آخر'},'FINAL');
 const audit=auditHistorySignals(history,'teacher-a');assert.equal(audit.signals.filter(s=>s.signal.kind==='difficulty_changed').length,1);
 assert.equal(audit.version,4);assert.equal(audit.signals.find(s=>s.signal.kind==='difficulty_changed')?.minimumDistinctDocuments,3);
});
test('reversed or restored changes contribute no surviving preference observation',()=>{
 const a=fixture();let history=appendVersion(createHistory(a),{...a,difficulty:'سهل'},'EDITED');
 history=appendVersion(history,a,'FINAL');assert.deepEqual(auditHistorySignals(history,'teacher-a').signals,[]);
 const changed=finalized(a=>{a.difficulty='سهل';});
 const restored=appendVersion(changed.history,changed.original,'RESTORED',1);
 assert.equal(auditHistorySignals(restored,'teacher-a').reason,'LATEST_STATE_NOT_EXPLICIT_FINAL');
 assert.deepEqual(auditHistorySignals(appendVersion(restored,changed.original,'FINAL'),'teacher-a').signals,[]);
});
test('drafts, legacy baselines, duplicates and unknown owner stay ineligible',()=>{
 const {edited,history}=finalized(a=>{a.difficulty='سهل';});
 assert.equal(auditHistorySignals(createHistory(edited),'teacher-a').status,'IGNORED');
 assert.equal(auditHistorySignals(appendVersion(createHistory(edited,'LEGACY'),edited,'FINAL'),'teacher-a').reason,'AI_BASELINE_UNAVAILABLE');
 const duplicate=duplicateHistory(history,edited);
 assert.equal(auditHistorySignals(appendVersion(duplicate.history,duplicate.artifact,'FINAL'),'teacher-a').reason,'DUPLICATE_LINEAGE_NOT_INDEPENDENT_DOCUMENT');
 assert.equal(auditHistorySignals(history,'').reason,'TEACHER_SCOPE_MISSING');
});
test('scope isolates teacher, document subtype, grade, subject and semester',()=>{
 const a=fixture(),base=signalScope('teacher-a',a);
 for(const other of [signalScope('teacher-b',a),signalScope('teacher-a',{...a,type:'lesson_plan'}),
  signalScope('teacher-a',{...a,scope:{...a.scope,gradeId:'grade-08'}}),signalScope('teacher-a',{...a,scope:{...a.scope,subjectId:'science'}}),
  signalScope('teacher-a',{...a,scope:{...a.scope,semesterId:'2'}})])assert.notEqual(canonical(other),canonical(base));
 const exam={...a,type:'exam' as const};assert.notEqual(canonical(signalScope('teacher-a',exam)),canonical(signalScope('teacher-a',{...exam,generationMeta:{...exam.generationMeta!,assessmentEngine:{...exam.generationMeta?.assessmentEngine!,documentType:'monthly_exam'}}})));
});
test('nested item changes are captured once at leaf level; top-level count is not nested item count',()=>{
 const a=fixture();a.questions[0].items=[{id:'sub',prompt:'أجب',marks:1,answer:'أ'}];
 const b=structuredClone(a);b.questions[0].items![0].marks=2;b.questions[0].items![0].answer='ب';b.questions[0].items!.push({id:'new',prompt:'قارن',marks:1});
 const history=appendVersion(createHistory(a),b,'FINAL');const audit=auditHistorySignals(history,'teacher-a');
 assert.equal(audit.signals.find(s=>s.signal.path.endsWith('.items'))?.classification,'IGNORED');
 assert.equal(audit.signals.filter(s=>s.signal.kind==='marks_changed'&&s.signal.path.includes('.items.')).length,1);
 assert.equal(audit.signals.filter(s=>s.signal.kind==='question_added').length,1);
 assert.equal(audit.signals.some(s=>s.signal.kind==='question_count_changed'),false);
 assert.equal(audit.signals.find(s=>s.signal.kind==='question_order_changed')?.classification,undefined);
});
test('membership changes are not section/question reorders and type namespaces cannot double-count',()=>{
 const {history}=finalized(a=>{a.questions[0].questionType='short_answer';a.questions[0].type='short';a.questions.pop();});
 // A known previous canonical type is required; metadata appearing for the first time is ignored.
 history.versions[0].snapshot.questions[0].questionType='multiple_choice';history.versions.at(-1)!.fromOriginal=documentDiff(history.versions[0].snapshot,history.versions.at(-1)!.snapshot);
 const audit=auditHistorySignals(history,'teacher-a');
 assert.equal(audit.signals.filter(s=>s.signal.kind==='question_type_changed'&&s.preferenceCandidate).length,1);
 assert.equal(audit.signals.find(s=>s.signal.kind==='question_order_changed')?.classification,'IGNORED');
});
test('unknown fields and math/content corrections are not promoted; diff tampering fails closed',()=>{
 for(const signal of [{kind:'unknown',path:'x',before:1,after:2},{kind:'wording_changed',path:'questions.q.expression',before:'1.2',after:'12'}])assert.equal(assessEditSignal(signal).preferenceCandidate,false);
 const {history}=finalized(a=>{a.difficulty='سهل';});const frozen=canonical(history);
 auditHistorySignals(history,'teacher-a');assert.equal(canonical(history),frozen,'audit is read-only');
 history.versions.at(-1)!.fromOriginal=[];assert.equal(auditHistorySignals(history,'teacher-a').reason,'DIFF_SNAPSHOT_MISMATCH');
});
