/** Revalidate the SAME canary output offline; preserve original response/content/history. No providers. */
import {readFile,writeFile} from 'node:fs/promises';import {DatabaseSync} from 'node:sqlite';
import {defaultProfileDb,readTeacherCatalog} from '../server/local/profile-db.ts';import {visualDbPath} from '../server/local/visual-artifacts.ts';
import {demoTeacherCatalog} from '../server/local/demo-catalog.ts';import {developmentGrounding} from '../server/local/development-generation.ts';
import {planMonthlyExamLiveRouteFromScope,liveRouteGates,compilerPackFromLessonPack} from '../server/curriculum/assessment-route.ts';
import {evaluateGenerationQuality,qualityFingerprint} from '../src/lib/generation-quality.ts';
import type {Artifact} from '../src/types.ts';import type {LessonGroundingPack} from '../server/curriculum/grounding-pack.ts';
const path='reference/demo/GRADE11-PRACTICAL-PROBLEM-STATEMENT-CANARY.json';
const report=JSON.parse(await readFile(path,'utf8')) as Record<string,any>;
if(!report.savedDraftId||report.providerCalls?.luna!==1||report.providerCalls?.terra!==0)throw Error('SINGLE_CANARY_REQUIRED');
const db=new DatabaseSync(visualDbPath(defaultProfileDb));
try{
 const row=db.prepare('SELECT original,draft FROM visual_artifacts WHERE owner=? AND id=?').get('local-teacher-1',report.savedDraftId) as {original:string;draft:string|null}|undefined;
 if(!row)throw Error('DRAFT_MISSING');
 const original=JSON.parse(row.original) as Artifact;const current=row.draft?{...original,...JSON.parse(row.draft)} as Artifact:original;
 if(current.generationMeta?.artifactState!=='DRAFT'||db.prepare('SELECT id FROM document_teacher_reviews WHERE artifact_id=? LIMIT 1').get(current.id))throw Error('UNREVIEWED_DRAFT_REQUIRED');
 const config=current.creationConfig!;const snapshot=current.curriculumSnapshot!;const d=demoTeacherCatalog(readTeacherCatalog());
 const scope=developmentGrounding({task:'exam',documentType:'monthly_exam',selection:{...d.practical.coordinates,unitId:current.scope.unitIds[0],lessonId:current.scope.lessonIds[0]},config},{id:'local-teacher-1',local:true,catalog:d.tree,teachingPairs:[d.practical.pair]},true);
 if(current.scope.subjectId!==d.practical.subjectId||!snapshot)throw Error('WRONG_SUBJECT');
 const provenance=current.generationMeta!.visualGrounding!;
 const responseRow=db.prepare("SELECT provider_attempt_id,structured_response FROM provider_response_diagnostics WHERE logical_request_id=? AND validation_state='VALIDATION_PASS'").get(provenance.requestId) as {provider_attempt_id:string;structured_response:string}|undefined;
 if(!responseRow)throw Error('RAW_RESPONSE_NOT_FOUND');
 const raw=JSON.parse(responseRow.structured_response);
 const packs=current.generationMeta!.cachedGrounding!.packs.map(p=>{const r=db.prepare("SELECT payload FROM lesson_grounding_cache WHERE cache_key=? AND status='VALID'").get(p.key) as {payload:string}|undefined;if(!r)throw Error('PACK_MISSING');return JSON.parse(r.payload) as LessonGroundingPack;});
 const plan=planMonthlyExamLiveRouteFromScope({scope,packs,model:'gpt-6-luna',enabled:true,readiness:id=>({lessonGroundingReady:true,sourcePages:packs.find(p=>p.lessonId===id)!.physicalPages})});
 const gates=liveRouteGates({response:raw,plan,pack:packs,grade:11,subject:'practical_training'});
 if(gates.status==='FAIL')throw Error('OFFLINE_GATES_FAIL:'+JSON.stringify(gates));
 const checked=structuredClone(current);checked.generationMeta!.assessmentEngine={...checked.generationMeta!.assessmentEngine!,validationStatus:gates.status,validationStage:gates.stage,warnings:gates.documentWarnings};
 const result=evaluateGenerationQuality(checked,{config,packs:packs.map(compilerPackFromLessonPack),allowedPages:provenance.physicalPages,lessonIds:config.lessonIds,documentType:'monthly_exam',structured:true,upstreamAssessmentValidated:true});
 if(result.report.status!=='PASS')throw Error('OFFLINE_QUALITY_NOT_PASS:'+JSON.stringify(result.report.remainingWarnings));
 const before=qualityFingerprint(current),after=qualityFingerprint(result.artifact);
 if(before!==after)throw Error('CONTENT_CHANGED_DURING_REVALIDATION');
 db.exec('BEGIN IMMEDIATE');
 try{
  const change=db.prepare('UPDATE visual_artifacts SET draft=? WHERE owner=? AND id=? AND original=? AND draft IS ?').run(JSON.stringify(result.artifact),'local-teacher-1',current.id,row.original,row.draft);
  if(change.changes!==1)throw Error('CONCURRENT_DRAFT_CHANGE');db.exec('COMMIT');
 }catch(error){db.exec('ROLLBACK');throw error;}
 report.offlineRevalidation={timestamp:new Date().toISOString(),providerAttemptId:responseRow.provider_attempt_id,contentFingerprint:before,contentUnchanged:true,originalAndHistoryPreserved:true,oldQuality:current.generationMeta!.quality,newQuality:{status:result.report.status,score:result.report.score},providerCalls:0};
 report.quality={status:result.report.status,score:result.report.score,warnings:gates.documentWarnings};report.evidenceValidation=gates.status+'@'+gates.stage;
 await writeFile(path,JSON.stringify(report,null,2)+'\n');
 console.log(JSON.stringify({id:current.id,quality:report.quality,evidenceValidation:report.evidenceValidation,contentUnchanged:true,providerCalls:0}));
}finally{db.close();}
