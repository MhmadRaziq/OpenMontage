/** Offline reporting only: no provider imports, no database writes, no rule tuning. */
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {createHash} from 'node:crypto';
import {existsSync,readFileSync,writeFileSync} from 'node:fs';
import {qualityFingerprint} from '../src/lib/generation-quality.ts';
import {classifyCalibrationEvidence} from '../src/lib/quality-calibration.ts';
import type {Artifact} from '../src/types.ts';
import type {TeacherDocumentReview} from '../src/lib/document-review.ts';
const root='reference/teacher-memory/quality-calibration',path=root+'/CALIBRATION-EVIDENCE.json';
const evidence=JSON.parse(readFileSync(path,'utf8'));
const protectedFiles=['src/lib/semantic-warning-policy.ts','src/lib/generation-quality.ts','src/lib/quality-calibration.ts',
 'server/curriculum/grounding-pack.ts','server/curriculum/cached-openai.ts','src/assessment-generation/evidence-refs.ts'];
const sha=(v:string)=>createHash('sha256').update(v).digest('hex');
const hashes=Object.fromEntries(protectedFiles.map(p=>[p,sha(readFileSync(p,'utf8'))]));
const db=new DatabaseSync('data/teacher-platform.sqlite3.artifacts.sqlite3',{readOnly:true});
let report:Record<string,unknown>;
try{
 const stateHash=()=>sha(JSON.stringify(db.prepare("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name").all().map(t=>[t.name,
  db.prepare('SELECT * FROM "'+String(t.name).replaceAll('"','""')+'"').all().map(r=>JSON.stringify(r)).sort()])));
 const stateBefore=stateHash();
 const rows=db.prepare('SELECT * FROM document_review_calibration_evidence WHERE owner=? ORDER BY created_at,review_id').all('local-teacher-1');
 const latest=new Map<string,{review:TeacherDocumentReview;snapshot:Artifact}>();
 for(const row of rows){const review=JSON.parse(String(row.review_record)) as TeacherDocumentReview,snapshot=JSON.parse(String(row.document_snapshot)) as Artifact;
  if(snapshot.scope.gradeId==='grade-11'&&snapshot.scope.subjectId==='subject-specialization-mobile-applications')latest.set(review.artifactId,{review,snapshot});}
 const documents=[...latest.values()].flatMap(({review,snapshot})=>{
  const row=db.prepare('SELECT original,draft FROM visual_artifacts WHERE id=? AND owner=?').get(review.artifactId,'local-teacher-1');assert.ok(row);
  const current={...JSON.parse(String(row.original)),...JSON.parse(String(row.draft??'{}'))} as Artifact;
  const version=Number(db.prepare('SELECT MAX(version_number) n FROM document_versions WHERE artifact_id=? AND owner=?').get(review.artifactId,'local-teacher-1')!.n);
  if(review.version!==version||review.fingerprint!==qualityFingerprint(current)||review.fingerprint!==qualityFingerprint(snapshot))return [];
  assert.equal(review.reviewType,'HUMAN');assert.equal(snapshot.generationMeta?.mode,'real');
  const quality=snapshot.generationMeta?.quality;assert.ok(quality);assert.equal(quality.contentFingerprint,review.fingerprint);
  const subtype=snapshot.generationMeta?.assessmentEngine?.documentType??snapshot.type;
  const classifications=classifyCalibrationEvidence({before:quality.issuesFound,after:quality.issuesFound,originalFingerprint:review.fingerprint,finalFingerprint:review.fingerprint,
   review:{status:'HUMAN_CONFIRMED',originalFingerprint:review.fingerprint,finalFingerprint:review.fingerprint,annotations:[]}});
  const status=review.decision==='READY'?'APPROVED':review.decision==='MINOR_EDIT'?'MINOR_EDIT':'MAJOR_EDIT';
  return [{artifactId:review.artifactId,owner:'local-teacher-1',type:snapshot.type,subtype,scope:snapshot.scope,
   originalFingerprint:review.fingerprint,draftFingerprint:review.fingerprint,reviewStatus:status,reviewType:'HUMAN',reviewId:review.id,reviewerId:review.reviewerId,
   reviewedAt:review.createdAt,version:review.version,positiveReference:status==='APPROVED',questionFeedback:review.questions,
   originalIssues:quality.issuesFound,draftIssues:quality.issuesFound,draftChanges:[],classifications,
   qualityComparison:{engineStatus:quality.status,score:quality.score,teacherDecision:status,documentAgreement:quality.status==='PASS'&&status==='APPROVED',
    blockingIssues:quality.issuesFound.filter(i=>i.level==='blocking').length,warnings:quality.issuesFound.filter(i=>i.level==='warning').length,
    informationalFindings:quality.issuesFound.filter(i=>i.level==='info').length,
    interpretation:'Document-level approval does not adjudicate individual semantic rules. No per-rule TP/FP/missed labels are inferred.'}}];
 });
 const worksheet=documents.filter(d=>d.subtype==='worksheet'),exam=documents.filter(d=>d.subtype==='monthly_exam');
 assert.equal(documents.length,4);assert.equal(worksheet.length,3);assert.equal(exam.length,1);
 assert.ok(documents.every(d=>d.reviewStatus==='APPROVED'));assert.ok(exam.some(d=>d.artifactId==='f96244cd-e806-449c-a3bf-a01024600455'));
 const aggregate=(ds:typeof documents)=>{
  const byRule=new Map<string,{code:string;occurrences:number;documentIds:string[];levels:string[]}>();
  for(const d of ds)for(const i of d.originalIssues){const r=byRule.get(i.code)??{code:i.code,occurrences:0,documentIds:[],levels:[]};r.occurrences++;if(!r.documentIds.includes(d.artifactId))r.documentIds.push(d.artifactId);if(!r.levels.includes(i.level??'unknown'))r.levels.push(i.level??'unknown');byRule.set(i.code,r);}
  return {reviewed:ds.length,approved:ds.filter(d=>d.reviewStatus==='APPROVED').length,rejected:0,needsMinorEdits:0,
   warningLevelFindings:ds.reduce((n,d)=>n+d.qualityComparison.warnings,0),blockingFindings:ds.reduce((n,d)=>n+d.qualityComparison.blockingIssues,0),
   informationalFindings:ds.reduce((n,d)=>n+d.qualityComparison.informationalFindings,0),rules:[...byRule.values()]};
 };
 const counts={TRUE_POSITIVE:0,FALSE_POSITIVE:0,MISSED_ISSUE:0,UNCERTAIN:0};for(const d of documents)for(const c of d.classifications)counts[c.classification]++;
 report={pass:1,generatedAt:new Date().toISOString(),owner:'local-teacher-1',scope:'Grade 11 / Smartphone Applications',
  inventory:aggregate(documents),subtypes:{worksheet:aggregate(worksheet),monthly_exam:aggregate(exam)},lessonCount:new Set(documents.flatMap(d=>d.scope.lessonIds)).size,
  classifications:counts,documents,rulesChanged:[],protectedRuleHashes:hashes,
  repeatedFalsePositives:{confirmed:[],interpretation:'Repeated informational review limitations are not false-positive warnings. Approvals alone do not label individual findings.'},
  missedIssues:{confirmedSemantic:[],unknownWithoutPerRuleFeedback:true,nonSemanticObservations:[{artifactId:'f96244cd-e806-449c-a3bf-a01024600455',issue:'Oversized exam emblem in print preview',basis:'Explicit user screenshot and reproduced CSS cascade defect',resolution:'Fixed by excluding crest from generic image auto-height rule',semanticCalibrationUse:false}]},
  questionFeedbackCount:documents.reduce((n,d)=>n+Object.keys(d.questionFeedback).length,0),
  confidence:{documentApproval:'HIGH: fresh persisted human decisions match exact versions/fingerprints',semanticRuleCalibration:'LOW',examSpecific:'INSUFFICIENT: one monthly exam only',selectionBias:'All four documents approved; no negative or corrective examples',empiricalPrecision:null,empiricalRecall:null},
  recommendation:'Collect more independent Grade 11 reviews, especially monthly exams and corrections/rejections, plus explicit per-question/per-rule feedback before tuning.',
  databaseUnchanged:true,providerCalls:0};
 assert.equal(stateHash(),stateBefore);
 if(!existsSync(root+'/CALIBRATION-PASS-1-BEFORE.json'))writeFileSync(root+'/CALIBRATION-PASS-1-BEFORE.json',JSON.stringify(evidence,null,2)+'\n',{flag:'wx'});
 const selected=new Set(documents.map(d=>d.artifactId));evidence.documents=evidence.documents.filter((d:{artifactId:string})=>!selected.has(d.artifactId));evidence.documents.push(...documents.sort((a,b)=>a.reviewedAt.localeCompare(b.reviewedAt)));
 evidence.inventory.reviewedDocuments=4;evidence.inventory.documents=evidence.documents.length;
 for(const [key,type] of [['worksheets','worksheet'],['exams','exam'],['lessonPlans','lesson_plan']])evidence.inventory[key]=evidence.documents.filter((d:{type:string})=>d.type===type).length;
 evidence.teacherReviewStatistics={reviewedDocuments:4,approved:4,rejected:0};evidence.reviewedBySubtype={worksheet:3,monthly_exam:1};
 evidence.classificationCounts={TRUE_POSITIVE:0,FALSE_POSITIVE:0,MISSED_ISSUE:0,UNCERTAIN:0};for(const d of evidence.documents)for(const c of d.classifications??[])evidence.classificationCounts[c.classification]++;
 evidence.status='CALIBRATION_PASS_1_COMPLETED_NO_RULE_TUNING';evidence.policyValidation='PROVISIONAL_NOT_EMPIRICALLY_FITTED';evidence.limitation='Four Grade 11 documents approved, three worksheets and one monthly exam. No per-question/per-rule adjudications; no reliable semantic false-positive/missed-issue estimates. Historical unreviewed rows are retained and excluded from Pass 1.';
 evidence.reviewedClassificationCounts=counts;
 evidence.inventory.historyVersions=documents.reduce((n,d)=>n+Number(db.prepare('SELECT count(*) n FROM document_versions WHERE owner=? AND artifact_id=?').get('local-teacher-1',d.artifactId)!.n),0);
 evidence.inventory.finalVersions=documents.reduce((n,d)=>n+Number(db.prepare("SELECT count(*) n FROM document_versions WHERE owner=? AND artifact_id=? AND kind='FINAL'").get('local-teacher-1',d.artifactId)!.n),0);
 evidence.historicalRowsExcludedFromPass1=true;
 evidence.latestPass={path:'CALIBRATION-PASS-1.json',reviewed:4,worksheets:3,monthlyExams:1,rulesChanged:false};
 writeFileSync(path,JSON.stringify(evidence,null,2)+'\n');writeFileSync(root+'/CALIBRATION-PASS-1.json',JSON.stringify(report,null,2)+'\n');
 for(const d of documents)writeFileSync(`${root}/REVIEW-${d.artifactId}.json`,JSON.stringify(d,null,2)+'\n');
 for(const p of protectedFiles)assert.equal(sha(readFileSync(p,'utf8')),hashes[p]);
 console.log(JSON.stringify({reviewed:4,worksheets:3,exams:1,classificationCounts:counts,rulesChanged:false,providerCalls:0,databaseUnchanged:true}));
}finally{db.close();}
