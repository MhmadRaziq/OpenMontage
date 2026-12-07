/** Offline, read-only real-state audit. Never imports a provider or a mutating store. */
import {DatabaseSync} from 'node:sqlite';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync,existsSync,mkdirSync} from 'node:fs';
import {resolve} from 'node:path';
import {loadEnv} from 'vite';
import type {Artifact,Config} from '../src/types.ts';
import {documentDiff,canonical} from '../src/lib/document-history.ts';
import {evaluateGenerationQuality,qualityFingerprint,type QualityIssue} from '../src/lib/generation-quality.ts';
import {classifyCalibrationEvidence} from '../src/lib/quality-calibration.ts';
import {validatePack,type LessonGroundingPack} from '../server/curriculum/grounding-pack.ts';
const dir='reference/teacher-memory/quality-calibration';mkdirSync(dir,{recursive:true});
const baselineMode=process.argv.includes('--baseline');
const baselinePath=resolve(dir,'BASELINE.json');
if(baselineMode&&existsSync(baselinePath))throw Error('Baseline already exists; refusing overwrite');
const env=loadEnv('development',process.cwd(),['LOCAL_TEACHER_DB']);
const dbPath=resolve((env.LOCAL_TEACHER_DB||'data/teacher-platform.sqlite3')+'.artifacts.sqlite3');
const db=new DatabaseSync(dbPath,{readOnly:true});
const sha=(text:string)=>createHash('sha256').update(text).digest('hex');
function stateHash(){const tables=db.prepare("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name").all();return sha(canonical(tables.map(t=>[t.name,db.prepare('SELECT * FROM "'+String(t.name).replaceAll('"','""')+'"').all().map(r=>canonical(r)).sort()])));}
const beforeHash=stateHash();
try{
 const tableExists=(name:string)=>!!db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name=?").get(name);
 const versions=tableExists('document_versions')?db.prepare('SELECT kind,snapshot FROM document_versions').all():[];
 const finals=versions.filter(v=>v.kind==='FINAL');
 const packs:LessonGroundingPack[]=db.prepare("SELECT payload FROM lesson_grounding_cache WHERE status='VALID'").all().flatMap(row=>{
  try{const p=JSON.parse(String(row.payload)) as LessonGroundingPack;validatePack(p,p.physicalPages);return[p];}catch{return[];}
 });
 const rows=db.prepare('SELECT id,original,draft FROM visual_artifacts ORDER BY id').all();
 const infer=(a:Artifact):Config=>({target:a.target,duration:a.duration,difficulty:a.difficulty,approach:a.approach,instructions:a.instructions,lessonIds:a.scope.lessonIds,
  rows:(['mcq','true_false','short','problem'] as const).map(type=>{const qs=a.questions.filter(q=>q.type===type);return{type,enabled:!!qs.length,count:Math.max(1,qs.length),marks:qs[0]?.marks??1};})});
 const records=rows.map(row=>{
  const original=JSON.parse(String(row.original)) as Artifact;
  const draft=row.draft?{...original,...JSON.parse(String(row.draft))} as Artifact:undefined;
  const selected=packs.filter(p=>original.scope.lessonIds.includes(p.lessonId)&&p.bookEditionId===original.scope.bookEdition&&(!original.generationMeta?.visualGrounding||p.pdfSha256===original.generationMeta.visualGrounding.pdfSha256));
  const context={config:original.creationConfig??infer(original),packs:selected,lessonIds:original.scope.lessonIds,
   allowedPages:original.generationMeta?.visualGrounding?.physicalPages??selected.flatMap(p=>p.physicalPages),
   structured:!!original.generationMeta?.assessmentEngine,upstreamAssessmentValidated:!!original.generationMeta?.assessmentEngine,
   documentType:original.generationMeta?.assessmentEngine?.documentType??original.type};
  const report=evaluateGenerationQuality(original,context).report;
  const draftReport=draft?evaluateGenerationQuality(draft,context).report:undefined;
  return {artifactId:String(row.id),type:original.type,subtype:context.documentType,originalFingerprint:qualityFingerprint(original),draftFingerprint:draft?qualityFingerprint(draft):null,
   reviewStatus:'UNCONFIRMED' as const,matchedValidPackCount:selected.length,contextOrigin:original.creationConfig?'persisted_creation_config':'reconstructed_from_artifact',
   originalIssues:report.issuesFound,draftIssues:draftReport?.issuesFound??null,
   draftChanges:draft?documentDiff(original,draft).map(s=>({kind:s.kind,path:s.path})):[],
   classifications:classifyCalibrationEvidence({before:report.issuesFound.filter(i=>i.severity!=='BLOCK'),after:draftReport?.issuesFound.filter(i=>i.severity!=='BLOCK'),originalFingerprint:qualityFingerprint(original),finalFingerprint:undefined})};
 });
 const evidence={schemaVersion:1,status:'INSUFFICIENT_TEACHER_FINAL_EVIDENCE',policyScope:['Arabic clarity','difficulty limitations','concept repetition','weak semantic grounding','question balance'],policyValidation:'PROVISIONAL_NOT_EMPIRICALLY_FITTED',engineHash:sha(readFileSync('src/lib/generation-quality.ts','utf8')),policyHash:existsSync('src/lib/semantic-warning-policy.ts')?sha(readFileSync('src/lib/semantic-warning-policy.ts','utf8')):null,databaseReadOnly:true,
  stateHash:beforeHash,inventory:{documents:rows.length,worksheets:records.filter(r=>r.type==='worksheet').length,exams:records.filter(r=>r.type==='exam').length,lessonPlans:records.filter(r=>r.type==='lesson_plan').length,
   historyVersions:versions.length,finalVersions:finals.length,editedDrafts:records.filter(r=>r.draftFingerprint).length,reviewedDocuments:0},
  classificationCounts:{TRUE_POSITIVE:0,FALSE_POSITIVE:0,MISSED_ISSUE:0,UNCERTAIN:records.reduce((n,r)=>n+r.classifications.length,0)},documents:records};
 if(baselineMode){writeFileSync(baselinePath,JSON.stringify(evidence,null,2)+'\n',{flag:'wx'});}
 else{
  const baseline=JSON.parse(readFileSync(baselinePath,'utf8')) as typeof evidence;
  if(baseline.stateHash!==beforeHash)throw Error('Persistent data changed since baseline; do not compare unmatched corpora');
  const counters=(items:QualityIssue[])=>({blocking:items.filter(i=>i.severity==='BLOCK').length,warning:items.filter(i=>i.severity==='WARNING'&&(!('level' in i)||i.level!=='info')).length,info:items.filter(i=>'level'in i&&i.level==='info').length});
  const changes=records.map(row=>{const prior=baseline.documents.find(p=>p.artifactId===row.artifactId)!;
   const blocks=(items:QualityIssue[])=>canonical(items.filter(i=>i.severity==='BLOCK').map(i=>({code:i.code,path:i.path})).sort((a,b)=>canonical(a).localeCompare(canonical(b))));
   return {artifactId:row.artifactId,before:counters(prior.originalIssues),after:counters(row.originalIssues),blockingFindingsUnchanged:blocks(prior.originalIssues)===blocks(row.originalIssues)};
  });
  writeFileSync(resolve(dir,'CALIBRATION-EVIDENCE.json'),JSON.stringify({...evidence,comparison:changes,empiricalPrecision:null,empiricalRecall:null,measuredFalsePositiveReduction:null,
   requiredEvidence:'Fresh teacher-confirmed final versions and explicit per-rule adjudications for worksheet, monthly exam and lesson plan; a changed or accepted draft alone is insufficient.',
   limitation:'Operator confirmed only an edited draft is available. No human final or approval was inferred; synthetic tests are excluded from empirical counts.'},null,2)+'\n');
 }
 if(stateHash()!==beforeHash)throw Error('Read-only state preservation failed');
 console.log(JSON.stringify({baseline:baselineMode,inventory:evidence.inventory,classifications:evidence.classificationCounts,persistentStateChanged:false,providerCalls:0}));
}finally{db.close();}
