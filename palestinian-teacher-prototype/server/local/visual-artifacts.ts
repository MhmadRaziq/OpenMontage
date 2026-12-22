import {validateDocumentHeader} from '../../src/document-engine/header-settings.ts';
import {classifyCalibrationEvidence} from '../../src/lib/quality-calibration.ts';
import {reviewFingerprint,validReview, type ReviewInput, type TeacherDocumentReview} from '../../src/lib/document-review.ts';
import {applyQuickEdit,printReadiness,recheckEditedDocument,editedConfig,type QuickCommand,type PrintApproval} from '../../src/lib/quick-edit.ts';
import {readQuickEditContext} from './quick-edit-context.ts';
import {qualityFingerprint} from '../../src/lib/generation-quality.ts';
import { closeSync, existsSync, mkdirSync, openSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { GenerationError, questionTypes } from "../../src/lib/generation-contract.ts";
import type { Artifact, Question, Section } from "../../src/types.ts";
import { appendVersion, createHistory, documentContent, duplicateHistory, type DocumentHistory, type DocumentVersion } from "../../src/lib/document-history.ts";
import { migrateProfileDb } from "./profile-db.ts";
import { defaultProfileDb } from "./profile-db.ts";

export const visualDbPath = (profileDb = defaultProfileDb) => profileDb + ".artifacts.sqlite3";
const invalid = () => new GenerationError("invalid_request");
type RecordRow = { original: string; draft: string | null };
type UsageEntry = {
  requestId: string; teacherId: string; task: Artifact["type"]; bookEditionId: string;
  lessonIds: string[]; pageCount: number; groundingMode: string; provider: string; model: string;
  requestedAt: string; durationMs: number; status: string; modelCalls: number;
  renderMs?: number; modelLoadMs?: number; modelGenerationMs?: number; modelTotalMs?: number;
  initialSchema?: "pass" | "fail"; repair?: "started" | "passed" | "failed";
  inputTokens?: number; outputTokens?: number; providerReportedCost?: number;
};

export function visualArtifactStore(filename: string) {
  const path = resolve(filename);
  function withDb<T>(run: (db: DatabaseSync) => T) {
    mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
    closeSync(openSync(path, "a", 0o600));
    migrateProfileDb(path);
    const db = new DatabaseSync(path);
    try {
      db.exec("PRAGMA busy_timeout=3000; PRAGMA foreign_keys=ON");
      return run(db);
    } finally {
      db.close();
    }
  }
  const assemble = ({ original, draft }: RecordRow): Artifact => ({
    ...JSON.parse(original), ...(draft && JSON.parse(draft)),
  });
  function writeVersion(db: DatabaseSync, owner: string, id: string, version: DocumentVersion) {
    db.prepare("INSERT INTO document_versions VALUES (?,?,?,?,?,?,?,?,?,?)").run(id,owner,version.number,version.id,
      version.kind,version.createdAt,JSON.stringify(version.snapshot),JSON.stringify(version.fromOriginal),JSON.stringify(version.fromPrevious),version.restoredFrom??null);
  }
  function writeNewHistory(db: DatabaseSync, owner: string, history: DocumentHistory) {
    db.prepare("INSERT INTO document_history_metadata VALUES (?,?,?)").run(history.documentId,history.originalAvailable?1:0,history.duplicateOf??null);
    for (const version of history.versions) writeVersion(db,owner,history.documentId,version);
  }
  function readHistory(db: DatabaseSync, owner: string, id: string): DocumentHistory | undefined {
    const row = db.prepare("SELECT original,draft FROM visual_artifacts WHERE owner=? AND id=?").get(owner,id) as RecordRow|undefined;
    if (!row) return;
    const versions = db.prepare("SELECT * FROM document_versions WHERE owner=? AND artifact_id=? ORDER BY version_number").all(owner,id);
    if (!versions.length) {
      // Backfill only from existing persisted data; never invent an earlier AI version.
      let history = createHistory(JSON.parse(row.original));
      const current = assemble(row);
      if (documentContent(current)!==documentContent(history.versions[0].snapshot)) {
        history=appendVersion(history,current,'EDITED');
        history.versions[1].kind='LEGACY';
      }
      writeNewHistory(db,owner,history);
      return history;
    }
    const meta = db.prepare("SELECT * FROM document_history_metadata WHERE artifact_id=?").get(id)!;
    return {schemaVersion:1,documentId:id,originalAvailable:meta.original_available===1,
      reviews:db.prepare('SELECT record FROM document_teacher_reviews WHERE owner=? AND artifact_id=? ORDER BY created_at,id').all(owner,id).map(r=>JSON.parse(String(r.record)) as TeacherDocumentReview),
      ...(meta.duplicate_of?{duplicateOf:String(meta.duplicate_of)}:{}),versions:versions.map(v=>({
        id:String(v.version_id),number:Number(v.version_number),kind:v.kind as DocumentVersion['kind'],createdAt:String(v.created_at),
        snapshot:JSON.parse(String(v.snapshot)),fromOriginal:JSON.parse(String(v.from_original)),fromPrevious:JSON.parse(String(v.from_previous)),
        ...(v.restored_from!==null?{restoredFrom:Number(v.restored_from)}:{}),
      }))};
  }
  function transaction<T>(db: DatabaseSync, action:()=>T) {
    db.exec('BEGIN IMMEDIATE');
    try { const result=action();db.exec('COMMIT');return result; }
    catch(error){db.exec('ROLLBACK');throw error;}
  }
  return {
    list(owner: string) {
      if (!existsSync(path)) return [];
      return withDb((db) => (db.prepare("SELECT original, draft FROM visual_artifacts WHERE owner=? ORDER BY generated_at DESC")
        .all(owner) as RecordRow[]).map(assemble));
    },
    record(entry: UsageEntry, artifact?: Artifact) {
      withDb((db) => {
        db.exec("BEGIN IMMEDIATE");
        try {
          if (artifact) {
            db.prepare("INSERT INTO visual_artifacts VALUES (?, ?, ?, ?, NULL)")
              .run(artifact.id, entry.teacherId, artifact.createdAt, JSON.stringify(artifact));
            writeNewHistory(db,entry.teacherId,createHistory(artifact));
          }
          db.prepare("INSERT INTO visual_generation_log VALUES (?, ?, ?, ?)")
            .run(entry.requestId, entry.teacherId, entry.requestedAt, JSON.stringify(entry));
          db.exec("COMMIT");
        } catch (error) {
          db.exec("ROLLBACK");
          throw error;
        }
      });
    },
    historyExamples(owner: string) {
      if(!existsSync(path)) return [];
      return withDb(db=>transaction(db,()=>{
        const rows=db.prepare('SELECT id,original,draft FROM visual_artifacts WHERE owner=?').all(owner) as unknown as (RecordRow & {id:string})[];
        const excluded=new Set((db.prepare('SELECT artifact_id FROM document_calibration_exclusions WHERE owner=?').all(owner) as unknown as {artifact_id:string}[]).map(row=>row.artifact_id));
        return rows.filter(row=>!excluded.has(row.id)).flatMap(row=>{const history=readHistory(db,owner,row.id);return history?[{history,current:assemble(row)}]:[];});
      }));
    },
    history(owner: string, id: string) {
      if (!existsSync(path)) return;
      return withDb(db=>transaction(db,()=>readHistory(db,owner,id)));
    },
    reviewCalibration(owner:string) {
      if(!existsSync(path))return [];
      return withDb(db=>{
        const excluded=new Set((db.prepare('SELECT artifact_id FROM document_calibration_exclusions WHERE owner=?').all(owner) as unknown as {artifact_id:string}[]).map(row=>row.artifact_id));
        return db.prepare('SELECT * FROM document_review_calibration_evidence WHERE owner=? ORDER BY created_at,review_id').all(owner)
          .filter(row=>!excluded.has(String(row.artifact_id)))
          .map(row=>{
            const review=JSON.parse(String(row.review_record)) as TeacherDocumentReview;
            const snapshot=JSON.parse(String(row.document_snapshot)) as Artifact;
            const current=db.prepare('SELECT original,draft FROM visual_artifacts WHERE owner=? AND id=?').get(owner,review.artifactId) as RecordRow;
            const currentVersion=db.prepare('SELECT MAX(version_number) n FROM document_versions WHERE owner=? AND artifact_id=?').get(owner,review.artifactId)!;
            const quality=snapshot.generationMeta?.quality;
            return {review,snapshotFingerprint:reviewFingerprint(snapshot),scope:snapshot.scope,documentType:snapshot.generationMeta?.schoolAssessment?.documentType??snapshot.generationMeta?.assessmentEngine?.documentType??snapshot.type,
              current:review.version===Number(currentVersion.n)&&review.fingerprint===reviewFingerprint(assemble(current)),quality,
              classifications:classifyCalibrationEvidence({before:quality?.issuesFound??[],originalFingerprint:review.fingerprint,finalFingerprint:review.fingerprint,
                review:{status:'HUMAN_CONFIRMED',originalFingerprint:review.fingerprint,finalFingerprint:review.fingerprint,annotations:[]}}),rulesChanged:false};
          });
      });
    },
    calibrationExclusions(owner:string) {
      if(!existsSync(path))return [];
      return withDb(db=>db.prepare('SELECT artifact_id,reason,created_at FROM document_calibration_exclusions WHERE owner=? ORDER BY created_at,artifact_id').all(owner));
    },
    excludeFromCalibration(owner:string,id:string,reason:string) {
      if(!existsSync(path))return;
      return withDb(db=>{
        const row=db.prepare('SELECT id FROM visual_artifacts WHERE owner=? AND id=?').get(owner,id);
        if(!row)throw new GenerationError('not_found');
        db.prepare('INSERT INTO document_calibration_exclusions VALUES (?,?,?,?) ON CONFLICT(artifact_id) DO UPDATE SET reason=excluded.reason,created_at=excluded.created_at')
          .run(id,owner,reason,new Date().toISOString());
        return {artifactId:id,owner,reason};
      });
    },
    review(owner:string,id:string,input:ReviewInput) {
      if(!existsSync(path))return;
      return withDb(db=>transaction(db,()=>{
        const row=db.prepare('SELECT original,draft FROM visual_artifacts WHERE owner=? AND id=?').get(owner,id) as RecordRow|undefined;
        if(!row)return;
        const history=readHistory(db,owner,id)!;
        if(!validReview(input,assemble(row))||reviewFingerprint(history.versions.at(-1)!.snapshot)!==input.fingerprint)throw invalid();
        if(history.versions.at(-1)!.number!==input.version)throw new GenerationError('document_history_conflict');
        const review:TeacherDocumentReview={id:crypto.randomUUID(),artifactId:id,reviewerId:owner,reviewType:'HUMAN',createdAt:new Date().toISOString(),
          fingerprint:input.fingerprint,version:input.version,decision:input.decision,questions:{...input.questions}};
        db.prepare('INSERT INTO document_teacher_reviews VALUES (?,?,?,?,?,?,?)').run(review.id,id,owner,review.version,review.fingerprint,review.createdAt,JSON.stringify(review));
        return review;
      }));
    },
    historyAction(owner: string, id: string, input: { action: 'save'|'finalize'|'restore'|'duplicate'; expectedVersion: number; artifact?: unknown; version?: number;quick?:QuickCommand;printApproval?:PrintApproval;approval?:{version:number;fingerprint:string} }) {
      if (!existsSync(path)) return;
      return withDb(db=>transaction(db,()=>{
        const history=readHistory(db,owner,id);
        if(!history) return;
        if(!Number.isSafeInteger(input.expectedVersion)||history.versions.at(-1)!.number!==input.expectedVersion)
          throw new GenerationError('document_history_conflict');
        const row=db.prepare('SELECT original,draft FROM visual_artifacts WHERE owner=? AND id=?').get(owner,id) as RecordRow;
        if(input.action==='duplicate') {
          const result=duplicateHistory(history,assemble(row));
          db.prepare('INSERT INTO visual_artifacts VALUES (?,?,?,?,?)').run(result.artifact.id,owner,result.artifact.createdAt,
            JSON.stringify(result.history.versions[0].snapshot),JSON.stringify(result.artifact));
          writeNewHistory(db,owner,result.history);
          return result;
        }
        const restored=input.action==='restore'?history.versions.find(v=>v.number===input.version):undefined;
        if(input.action==='restore'&&!restored) throw invalid();
        if(!['save','finalize','restore'].includes(input.action)) throw invalid();
        const current=assemble(row);
        if(input.quick&&input.printApproval)throw invalid();
        let artifact:Artifact;
        if(input.quick){
          if(input.action!=='save')throw invalid();
          artifact=applyQuickEdit(current,input.quick,readQuickEditContext(db,current));
        }else if(input.printApproval){
          if(input.action!=='finalize')throw invalid();
          artifact=printReadiness(current,input.printApproval,readQuickEditContext(db,current));
        }else{
          const candidate=restored?.snapshot??input.artifact;
          const base=restored?.snapshot??current;
          artifact={...base,...editableDraft(candidate,base),saved:current.saved};
          artifact.creationConfig=editedConfig(artifact);
          // Legacy saves remain available, while their quality is now recomputed.
          artifact=recheckEditedDocument(artifact,readQuickEditContext(db,artifact));
        }
        if(input.action==='finalize'&&input.approval){
          const fingerprint=reviewFingerprint(current);
          const approvedVersion=input.approval.version;
          const approvedFingerprint=input.approval.fingerprint;
          if(approvedVersion!==input.expectedVersion||approvedFingerprint!==fingerprint||reviewFingerprint(artifact)!==fingerprint)throw invalid();
          const existingApproval=current.generationMeta?.finalApproval;
          if(current.generationMeta?.artifactState==='FINAL'&&current.generationMeta.reviewStatus==='APPROVED'&&
            existingApproval?.reviewerId===owner&&existingApproval.fingerprint===fingerprint&&
            documentContent(artifact)===documentContent(current))return {artifact:current,history};
          const prior=db.prepare('SELECT record FROM document_teacher_reviews WHERE owner=? AND artifact_id=? AND version_number=? AND fingerprint=? ORDER BY created_at,id LIMIT 1')
            .get(owner,id,approvedVersion,fingerprint) as {record:string}|undefined;
          let review=prior?JSON.parse(prior.record) as TeacherDocumentReview:undefined;
          if(review?.decision!=='READY')review=undefined;
          if(!review){
            review={id:crypto.randomUUID(),artifactId:id,reviewerId:owner,reviewType:'HUMAN',createdAt:new Date().toISOString(),fingerprint,version:approvedVersion,decision:'READY',questions:{}};
            db.prepare('INSERT INTO document_teacher_reviews VALUES (?,?,?,?,?,?,?)').run(review.id,id,owner,review.version,review.fingerprint,review.createdAt,JSON.stringify(review));
            history.reviews=[...(history.reviews??[]),review];
          }
          artifact.generationMeta={...artifact.generationMeta!,artifactState:'FINAL',reviewStatus:'APPROVED',
            finalApproval:{reviewerId:owner,approvedAt:review.createdAt,version:review.version,fingerprint:review.fingerprint}};
        }else if(input.action==='save'&&current.generationMeta?.artifactState==='FINAL'&&qualityFingerprint(artifact)!==qualityFingerprint(current)){
          artifact.generationMeta={...artifact.generationMeta!,artifactState:'DRAFT',reviewStatus:'HUMAN_REVIEW_REQUIRED'};
          delete artifact.generationMeta.finalApproval;
        }
        const next=appendVersion(history,artifact,input.action==='restore'?'RESTORED':input.action==='finalize'?'FINAL':'EDITED',restored?.number);
        if(next!==history) writeVersion(db,owner,id,next.versions.at(-1)!);
        db.prepare('UPDATE visual_artifacts SET draft=? WHERE owner=? AND id=?').run(JSON.stringify(artifact),owner,id);
        return {artifact,history:next};
      }));
    },
    update(owner: string, id: string, input: unknown) {
      if (!existsSync(path)) return;
      return withDb((db) => transaction(db,()=> {
        const row = db.prepare("SELECT original, draft FROM visual_artifacts WHERE id=? AND owner=?").get(id, owner) as RecordRow | undefined;
        if (!row) return;
        const history=readHistory(db,owner,id);
        const original = JSON.parse(row.original) as Artifact;
        const current=assemble(row);
        const draft = {...editableDraft(input,current),generationMeta:current.generationMeta,creationConfig:current.creationConfig,lastQuickEdit:current.lastQuickEdit,printReadiness:current.printReadiness};
        const changed=qualityFingerprint({...current,...draft})!==qualityFingerprint(current);
        if(changed){delete draft.printReadiness;if(draft.generationMeta?.quality)draft.generationMeta={...draft.generationMeta,quality:{...draft.generationMeta.quality,status:'NEEDS_RECHECK'}};
          if(current.generationMeta?.artifactState==='FINAL'){draft.generationMeta={...draft.generationMeta!,artifactState:'DRAFT',reviewStatus:'HUMAN_REVIEW_REQUIRED'};delete draft.generationMeta.finalApproval;}}

        db.prepare("UPDATE visual_artifacts SET draft=? WHERE id=? AND owner=?")
          .run(JSON.stringify(draft), id, owner);
        if(changed&&current.generationMeta?.artifactState==='FINAL'&&history){
          const next=appendVersion(history,{...original,...draft},'EDITED');
          if(next!==history)writeVersion(db,owner,id,next.versions.at(-1)!);
        }
        return { ...original, ...draft };
      }));
    },
  };
}

function editableDraft(input: unknown, original: Artifact) {
  if (!input || typeof input !== "object") throw invalid();
  const { title, instructions, schoolName, saved, target, questions, sections } = input as Artifact;
  const edited = input as Artifact;
  const text = (value: unknown, max: number): value is string => typeof value === "string" && value.length <= max;
  const integer = (value: unknown, min: number, max: number): value is number =>
    typeof value === "number" && Number.isSafeInteger(value) && value >= min && value <= max;
  if (!text(title, 2000) || !text(instructions, 16000) || !text(schoolName, 160) || typeof saved !== "boolean" ||
    (original.type === "lesson_plan" ? target !== undefined && !integer(target, 0, 5000) : !integer(target, 0, 5000)) ||
    !Array.isArray(questions) || questions.length > 160 ||
    !Array.isArray(sections) || sections.length !== original.sections.length ||
    (original.type === "lesson_plan" && questions.length > 0)) throw invalid();
  const unique = new Set<string>();
  const editedQuestions = questions.map((question): Question => {
    if (!question || !text(question.id, 100) || !question.id || unique.has(question.id) || !questionTypes.includes(question.type) ||
      !integer(question.marks, 1, 200) || !text(question.prompt, 16000) || !text(question.rubric, 16000) ||
      !text(question.answer, 16000) || (question.expression !== undefined && !text(question.expression, 2000)) ||
      !Array.isArray(question.options) || question.options.length > 4 ||
      !question.options.every((option) => text(option, 2000))) throw invalid();
    unique.add(question.id);
    const existing = original.questions.find((entry) => entry.id === question.id);
    const anchor = !existing&&question.derivedFromQuestionId?original.questions.find(entry=>entry.id===question.derivedFromQuestionId):undefined;
    if(question.derivedFromQuestionId&&!existing&&!anchor)throw invalid();
    const prior=existing??anchor;
    let parts=prior?.parts;
    if(question.parts!==undefined){
      if(!Array.isArray(question.parts)||!prior?.parts||question.parts.length!==prior.parts.length)throw invalid();
      const ids=new Set<string>();parts=question.parts.map((part,index)=>{const source=anchor?prior.parts![index]:prior.parts!.find(p=>p.id===part.id);
        if(!source||!text(part.id,100)||!part.id||ids.has(part.id)||!text(part.prompt,16000)||!text(part.answer,16000)||!text(part.rubric,16000)||!integer(part.marks,1,200))throw invalid();
        ids.add(part.id);return {...source,id:part.id,prompt:part.prompt,answer:part.answer,rubric:part.rubric,marks:part.marks};});
    }else if(anchor)parts=undefined;
    if(existing&&original.scope.subjectId==='subject-practical-training'&&original.generationMeta?.schoolAssessment?.documentType==='monthly_exam'&&
      (question.marks!==existing.marks||parts?.some((p,i)=>p.marks!==existing.parts?.[i]?.marks)))throw invalid();
    if(question.problemStatement!==undefined&&question.problemStatement!==null&&!text(question.problemStatement,16000))throw invalid();
    let items=anchor?undefined:prior?.items;
    if(question.items!==undefined){
      if(!Array.isArray(question.items)||question.items.length>160) throw invalid();
      const itemIds=new Set<string>();
      items=question.items.map(item=>{
        if(!item||!text(item.id,100)||!item.id||itemIds.has(item.id)||!text(item.prompt,16000)||!integer(item.marks,1,200)||
          (item.label!==undefined&&!text(item.label,2000))||(item.answer!==undefined&&!text(item.answer,16000))||(item.rubric!==undefined&&!text(item.rubric,16000))) throw invalid();
        itemIds.add(item.id);
        return {...prior?.items?.find(old=>old.id===item.id),id:item.id,prompt:item.prompt,marks:item.marks,label:item.label,answer:item.answer,rubric:item.rubric};
      });
    }
    return { ...prior, items, parts, problemStatement:question.problemStatement??(anchor?undefined:prior?.problemStatement),
      ...(anchor?{derivedFromQuestionId:anchor.id,questionType:question.type==='short'&&!parts?'short_answer':anchor.questionType,sourceExercise:parts?anchor.sourceExercise:undefined}:{}), id: question.id, type: question.type, marks: question.marks, prompt: question.prompt,
      rubric: question.rubric, answer: question.answer, expression: question.expression, options: question.options,
      reviewAnswer: question.reviewAnswer === undefined ? prior?.reviewAnswer : question.reviewAnswer === true, sources: prior?.sources, sourceLessonId: prior?.sourceLessonId,
      sourceEvidence: prior?.sourceEvidence, answerEvidence: prior?.answerEvidence,
      requiresVisualContext: prior?.requiresVisualContext };
  });
  const sectionIds = new Set<string>();
  const editedSections = sections.map((section): Section => {
    const prior = original.sections.find(entry=>entry.id===section?.id);
    if (!prior || !section || sectionIds.has(section.id) || !text(section.title, 2000) || !text(section.text, 16000) ||
      (section.minutes !== undefined && !integer(section.minutes, 1, 120))) throw invalid();
    sectionIds.add(section.id);
    const questionIds=section.questionIds??prior.questionIds;
    if(questionIds!==undefined&&(!Array.isArray(questionIds)||questionIds.some(id=>!unique.has(id))||new Set(questionIds).size!==questionIds.length))throw invalid();
    return { ...prior, title: section.title, text: section.text, minutes: section.minutes,questionIds };
  });
  if(editedSections.some(s=>s.questionIds!==undefined)){
    const mapped=editedSections.flatMap(s=>s.questionIds??[]);
    if(mapped.length!==questions.length||new Set(mapped).size!==questions.length)throw invalid();
  }
  const duration=edited.duration??original.duration,difficulty=edited.difficulty??original.difficulty,approach=edited.approach??original.approach;
  if(!integer(duration,0,1000)||!text(difficulty,200)||!text(approach,2000)) throw invalid();
  let documentHeader;try{documentHeader=validateDocumentHeader(edited.documentHeader);}catch{throw invalid();}
  const printSettings=edited.printSettings;
  if(printSettings!==undefined && (!printSettings||typeof printSettings!=='object'||
    (printSettings.fontSize!==undefined&&!integer(printSettings.fontSize,8,40))||
    (printSettings.showAnswers!==undefined&&typeof printSettings.showAnswers!=='boolean')||
    (printSettings.answerMode!==undefined&&!['none','separate'].includes(printSettings.answerMode))||
    (printSettings.pageBreaks!==undefined&&(!Array.isArray(printSettings.pageBreaks)||printSettings.pageBreaks.length>200||!printSettings.pageBreaks.every(x=>text(x,100)))))) throw invalid();
  return { ...(edited.manualQuestionOrder===true?{manualQuestionOrder:true}:{}),documentHeader, title, instructions, schoolName, saved, target, duration,difficulty,approach,
    ...(printSettings?{printSettings:{fontSize:printSettings.fontSize,pageBreaks:printSettings.pageBreaks,showAnswers:printSettings.showAnswers,answerMode:printSettings.answerMode}}:{}), questions: editedQuestions,
    sections: editedSections, updatedAt: new Date().toISOString() };
}
