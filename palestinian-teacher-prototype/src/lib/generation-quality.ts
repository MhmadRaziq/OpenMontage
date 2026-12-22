import {qualityIssuePolicy,arabicClarityConcern,conceptRepetitionConfidence,semanticCalibrationVersion,type QualityLevel,type QualityConfidence} from './semantic-warning-policy.ts';
import type {Artifact,Config,Question,Section} from '../types.ts';
import type {GroundingPack} from '../assessment-generation/compiler/compilerTypes.ts';
import {buildEvidenceCatalog,normalizeArabicText} from '../assessment-generation/evidence-refs.ts';
import {canonical} from './document-history.ts';
import {sectionTypes,timedSections,GenerationError} from './generation-contract.ts';
import {applyTeacherPreferences,type Preference,type PreferenceScope} from './teacher-preferences.ts';

export type QualityIssue={code:string;path:string;severity:'BLOCK'|'WARNING';level:QualityLevel;confidence:QualityConfidence;basis:'STRUCTURAL'|'HEURISTIC'|'REVIEW_REQUIRED';repairable:boolean};
export type QualityReport={version:'2';status:'PASS'|'WARNING'|'BLOCKED'|'NEEDS_RECHECK';score:number;
 calibration?:{version:string;empiricallyValidated:false};informationalFindings?:QualityIssue[];checksRun:string[];issuesFound:QualityIssue[];autoFixes:{code:string;path:string}[];remainingWarnings:QualityIssue[];
 repairs:{kind:'question'|'section';id:string}[];contentFingerprint:string;humanReviewRequired:true;
 originalContent?:Pick<Artifact,'title'|'instructions'|'questions'|'sections'>};
export type QualityContext={config:Config;packs?:GroundingPack[];allowedPages?:number[];lessonIds:string[];
 documentType?:string;structured?:boolean;upstreamAssessmentValidated?:boolean;exactWorksheetSelection?:boolean;exactQuestionMix?:boolean;
 preferences?:Preference[];preferenceScope?:PreferenceScope;explicitFields?:ReadonlySet<keyof Config>};
export type RepairTarget={kind:'question'|'section';id:string;issues:QualityIssue[]};
export type PartialRegenerator=(target:RepairTarget,document:Readonly<Artifact>)=>Promise<Question|Section>;
const checks=['lesson_page_scope','evidence_registry','answer_key','question_diversity','concept_repetition','marks',
 'document_requirements','difficulty','arabic_clarity','teacher_preferences','print_risks','assessment_rules'];
const clean=(s:string)=>s.trim().replace(/[\t\u00a0]+/gu,' ').replace(/ {2,}/gu,' ');
const norm=(s:string)=>normalizeArabicText(s);
const positive=(n:number)=>Number.isSafeInteger(n)&&n>0;
export function qualityFingerprint(a:Artifact){
 const value=canonical({type:a.type,scope:a.scope,title:a.title,instructions:a.instructions,questions:a.questions,sections:a.sections,
  manualQuestionOrder:a.manualQuestionOrder,target:a.target,difficulty:a.difficulty,duration:a.duration,approach:a.approach,printSettings:a.printSettings,documentHeader:a.documentHeader});
 let hash=2166136261;for(let i=0;i<value.length;i++){hash^=value.charCodeAt(i);hash=Math.imul(hash,16777619);}
 return `${value.length}:${(hash>>>0).toString(16)}`;
}
function worksheetComparisonComplete(prompt: string, answer: string, questionType?: string) {
 const comparison = questionType === 'comparison' || /قارن|مقارنة بين|الفرق بين/u.test(prompt);
 if (!comparison) return true;
 const clause = /من حيث\s*[:：]?\s*(.+)/u.exec(prompt)?.[1];
 if (!clause) return false;
 const dimensions = clause.replace(/\s*\([^()]*علام[^()]*\)\s*$/u, '').split(/\s*[،,]\s*|\s+و\s*/u)
  .map(normalizeArabicText).filter(Boolean);
 const coverage = new Set(answer.split(/\r?\n/u).flatMap(line => {
  const match = /^([^:：]+)[:：]([^؛;]+)[؛;]([^؛;]+)$/u.exec(line);
  if (!match || !normalizeArabicText(match[2]) || !normalizeArabicText(match[3])) return [];
  return [normalizeArabicText(match[1])];
 }));
 return dimensions.length > 0 && dimensions.every(dimension => coverage.has(dimension));
}
export function evaluateGenerationQuality(input:Artifact,context:QualityContext):{artifact:Artifact;report:QualityReport}{
 const a=structuredClone(input),issues:QualityIssue[]=[],fixes:QualityReport['autoFixes']=[];
 const mock=a.generationMeta?.mode==='mock';
 const exactWorksheet=a.type==='worksheet'&&context.exactWorksheetSelection===true;
  const issue=(code:string,path:string,block=false,repairable=false,hint?:{level:'info'|'warning';confidence:QualityConfidence})=>{
  const policy=qualityIssuePolicy(code,block,mock);
  issues.push({code,path,severity:block&&!mock?'BLOCK':'WARNING',repairable,...policy,...(!block&&hint?hint:{})});
 };
 const tidy=(value:string,path:string)=>{const next=clean(value);if(next!==value)fixes.push({code:'whitespace_normalized',path});return next;};
 a.title=tidy(a.title,'title');a.instructions=tidy(a.instructions,'instructions');
 const packMap=new Map((context.packs??[]).map(p=>[p.lessonId,p]));
 const catalog=new Map((context.packs??[]).flatMap(p=>[...buildEvidenceCatalog(p)].map(([id,e])=>[id,{...e,lessonId:p.lessonId}] as const)));
 const allowed=new Set(context.allowedPages??context.packs?.flatMap(p=>p.physicalPages)??a.generationMeta?.visualGrounding?.physicalPages??[]);
 const lessons=new Set(context.lessonIds);
 if(canonical([...a.scope.lessonIds].sort())!==canonical([...lessons].sort()))issue('lesson_scope_mismatch','scope.lessonIds',true);
 if(a.duration!==context.config.duration)issue('requested_duration_mismatch','duration',true);
 if(a.approach!==context.config.approach)issue('requested_approach_mismatch','approach',true);
 if(!context.packs?.length)issue('semantic_grounding_requires_review','generationMeta');
 if(context.documentType==='monthly_exam'&&a.type!=='exam')issue('document_subtype_mismatch','type',true);
 if(context.documentType&&a.generationMeta?.assessmentEngine?.documentType&&context.documentType!==a.generationMeta.assessmentEngine.documentType)issue('document_subtype_mismatch','generationMeta.assessmentEngine',true);
 for(const p of context.packs??[])if(!lessons.has(p.lessonId)||p.physicalPages.some(page=>allowed.size&&!allowed.has(page)))issue('pack_scope_mismatch','generationMeta.cachedGrounding',true);
 const checkText=(s:string,path:string)=>{
  if(!s.trim()||s.includes('\uFFFD')||/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/u.test(s))issue('broken_or_empty_text',path,true,true);
  if(s.trim()&&arabicClarityConcern(s,a.scope.subjectId+' '+a.scope.subjectLabel))issue('arabic_wording_review',path);
  if(s.length>900||/\S{65}/u.test(s))issue('print_overflow_risk',path);
 };
 const evidence=(node:{sourceEvidence?:string[];answerEvidence?:string[];sources?:{page:number}[];sourceLessonId?:string},path:string,answer:boolean)=>{
  if(answer&&context.packs?.length&&!node.sourceLessonId)issue('missing_source_lesson',path,true,true);
  if(node.sourceLessonId&&!lessons.has(node.sourceLessonId))issue('source_lesson_mismatch',path,true,true);
  const pages=node.sources?.map(s=>s.page)??[];
  if(!pages.length&&!mock&&(allowed.size>0||context.packs?.length))issue('missing_page_citations',path,true,true);
  if(pages.some(page=>!Number.isSafeInteger(page)||page<1||(allowed.size&&!allowed.has(page))))issue('source_page_not_allowed',path,true,true);
  if(!context.packs?.length)return;
  for(const field of answer?['sourceEvidence','answerEvidence'] as const:['sourceEvidence'] as const){
   const refs=node[field]??[];
   if(!refs.length)issue('missing_evidence',path+'.'+field,true,true);
   const unique=[...new Set(refs)];if(unique.length!==refs.length){node[field]=unique;fixes.push({code:'duplicate_evidence_removed',path:path+'.'+field});}
   const records=unique.map(id=>catalog.get(id));
   if(records.some((r,i)=>!r||!lessons.has(r.lessonId)||(node.sourceLessonId&&node.sourceLessonId!==r.lessonId)||!catalog.has(unique[i])))issue('unsupported_evidence',path+'.'+field,true,true);
   if(!records.some(r=>r&&!['lesson','page','objective'].includes(r.kind)))issue('unsupported_evidence',path+'.'+field,true,true);
   if(pages.some(page=>!records.some(r=>r&&!['lesson','page','objective'].includes(r.kind)&&r.pages.includes(page))))issue('evidence_page_mismatch',path+'.'+field,true,true);
  }
 };
 const seenIds=new Set<string>(),prompts:{text:string;path:string;refs:string[]}[]=[];
 const register=(id:string,prompt:string,path:string,refs:string[]=[])=>{
  if(seenIds.has(id))issue('duplicate_item_identity',path,true);seenIds.add(id);
  const text=norm(prompt);
  if(text)for(const old of prompts){
   if(text===old.text)issue('duplicate_question',path,true,true);
   else{const left=new Set(text.split(' ').filter(t=>t.length>2)),right=new Set(old.text.split(' ').filter(t=>t.length>2));
    const overlap=[...left].filter(t=>right.has(t)).length;
    if(left.size>=5&&right.size>=5&&overlap/Math.max(left.size,right.size)>.85)issue('near_duplicate_question',path,true,true);
    else if(refs.length&&canonical([...refs].sort())===canonical([...old.refs].sort())&&overlap/Math.max(1,Math.min(left.size,right.size))>.6)issue('repeated_concept_demand',path,false,false,conceptRepetitionConfidence(old.text,text));
   }
  }
  prompts.push({text,path,refs});
 };
 a.questions.forEach((q,i)=>{
  const path=`questions.${i}`;
  q.prompt=tidy(q.prompt,path+'.prompt');q.answer=tidy(q.answer,path+'.answer');q.rubric=tidy(q.rubric,path+'.rubric');q.options=q.options.map((o,n)=>tidy(o,path+`.options.${n}`));
  checkText(q.prompt,path+'.prompt');
  if(!q.answer||!q.rubric||q.reviewAnswer)issue('answer_key_incomplete',path,true,true);
  if(q.type==='mcq'){
   if((context.structured?![3,4].includes(q.options.length):q.options.length!==4)||new Set(q.options.map(norm)).size!==q.options.length)issue('invalid_mcq_options',path,true,true);
   if(!q.options.includes(q.answer)){
    const matches=q.options.filter(o=>o.normalize('NFC')===q.answer.normalize('NFC'));
    // Only normalize a unique equivalent option; never infer the factual answer.
    if(matches.length===1){q.answer=matches[0];fixes.push({code:'answer_option_canonicalized',path:path+'.answer'});}
    else issue('answer_not_in_options',path,true,true);
   }
  }
  if(q.type==='true_false'&&!['صحيح','خطأ'].includes(q.answer))issue('invalid_true_false_answer',path,true,true);
  if(!positive(q.marks))issue('invalid_marks',path,true,true);
  if(exactWorksheet&&q.type!=='mcq'&&q.type!=='true_false'&&!worksheetComparisonComplete(q.prompt,q.answer,q.questionType))
   issue('incomplete_comparison_answer',path,true);

  if(q.items?.length){
   if(seenIds.has(q.id))issue('duplicate_item_identity',path,true);seenIds.add(q.id);
   q.items.forEach((item,n)=>{const p=path+`.items.${n}`;item.prompt=tidy(item.prompt,p+'.prompt');checkText(item.prompt,p+'.prompt');register(item.id,item.prompt+' '+(item.label??''),p,q.sourceEvidence);
    if(!item.answer?.trim()||!item.rubric?.trim())issue('item_answer_key_incomplete',p,true,true);
    if(exactWorksheet&&!worksheetComparisonComplete(item.prompt,item.answer??''))issue('incomplete_comparison_answer',p,true);
    if(!positive(item.marks))issue('invalid_marks',p,true,true);
    const support=(q.answerEvidence??[]).map(ref=>catalog.get(ref)?.text??'').join(' ');
    if(item.answer&&!norm(support).includes(norm(item.answer)))issue('item_answer_semantics_requires_review',p);
   });
   if(q.items.reduce((n,item)=>n+item.marks,0)!==q.marks)issue('item_marks_mismatch',path,true,true);
  }else register(q.id,(q.problemStatement?q.problemStatement+' ':'')+q.prompt+' '+(q.expression??''),path,q.sourceEvidence);
  if(q.parts?.length){
   q.parts.forEach((part,n)=>{const p=path+`.parts.${n}`;checkText(part.prompt,p+'.prompt');
    if(!part.answer.trim()||!part.rubric.trim())issue('item_answer_key_incomplete',p,true,true);
    if(!positive(part.marks))issue('invalid_marks',p,true,true);
    evidence({...part,sourceLessonId:q.sourceLessonId},p,false);
   });
   if(q.parts.reduce((n,p)=>n+p.marks,0)!==q.marks)issue('item_marks_mismatch',path,true,true);
  }
  evidence(q,path,true);
  const answers=(q.answerEvidence??[]).map(ref=>catalog.get(ref)?.text??'').join(' ');
  if(!answers||!norm(answers).includes(norm(q.answer))||q.type==='true_false')issue('answer_semantics_requires_review',path);
 });
 if(a.type!=='lesson_plan'){
  const sum=a.questions.reduce((n,q)=>n+q.marks,0);
  // The existing flat worksheet contract specifies marks through its rows;
  // an explicitly edited target remains authoritative. Structured blueprints
  // and exams always use their requested total.
  const expected=a.type==='worksheet'&&!context.structured&&!context.explicitFields?.has('target')
   ?context.config.rows.reduce((n,r)=>n+(r.enabled?r.count*r.marks:0),0):context.config.target;
  if(a.target!==expected&&sum===expected){a.target=expected;fixes.push({code:'declared_marks_reconciled',path:'target'});}
  if(a.generationMeta?.schoolAssessment&&sum!==a.generationMeta.schoolAssessment.marks)issue('assessment_rule_marks_mismatch','target',true);
  if(sum!==expected||a.target!==expected)issue('marks_total_mismatch','target',true);
  // The teacher's selected mix is binding for worksheets and for every live
  // school assessment compiled from it; disabled families must stay empty.
  const exactMix=context.exactQuestionMix===true||exactWorksheet;
  if(!context.structured||exactMix)for(const row of context.config.rows){
   const group=a.questions.filter(q=>q.type===row.type);
   if(group.length!==(row.enabled?row.count:0)||group.some(q=>q.marks!==row.marks))issue('requested_question_mix_mismatch','questions',true);
  }
  if(a.scope.subjectId==='subject-practical-training'&&a.generationMeta?.schoolAssessment?.documentType==='monthly_exam'){
   if(a.questions.length!==4||a.questions.some(q=>q.type!=='problem'||q.questionType!=='practical_scenario'||q.marks!==10||!q.problemStatement?.trim()||!q.sourceExercise||!q.practicalReference?.code?.trim()||!q.rubric?.trim()))issue('practical_assessment_structure','questions',true);
  }
  if(!a.questions.length)issue('empty_assessment','questions',true);
  const requestedTypes=context.config.rows.filter(row=>row.enabled).length;
  if(new Set(a.questions.map(q=>q.questionType??q.type)).size===1&&a.questions.length>4&&requestedTypes>1)issue('limited_question_diversity','questions');
 }else{
  if(a.questions.length||a.sections.length!==sectionTypes.length)issue('lesson_plan_structure','sections',true);
  if(a.sections.every(s=>s.type)&&canonical(a.sections.map(s=>s.type).sort())!==canonical([...sectionTypes].sort()))issue('lesson_plan_roles','sections',true);
  if(a.sections.reduce((n,s)=>n+(s.minutes??0),0)!==context.config.duration)issue('lesson_plan_duration','duration',true);
 }
 a.sections.forEach((s,i)=>{const path=`sections.${i}`;s.title=tidy(s.title,path+'.title');checkText(s.title,path+'.title');s.text=tidy(s.text,path+'.text');if(a.type==='lesson_plan'||s.text.trim())checkText(s.text,path+'.text');
  if(seenIds.has(s.id))issue('duplicate_section_identity',path,true);seenIds.add(s.id);
  if(a.type==='lesson_plan'||s.text.trim())evidence(s,path,false);
  if(s.type&&timedSections.includes(s.type)&&!positive(s.minutes??0))issue('invalid_section_duration',path,true,true);
  if(s.questionIds?.some(id=>!a.questions.some(q=>q.id===id)))issue('unknown_section_question',path,true);
 });
 if(a.difficulty!==context.config.difficulty)issue('requested_difficulty_mismatch','difficulty',true);
 if(!['سهل','متوازن','متقدم'].includes(a.difficulty))issue('unknown_difficulty','difficulty',true);
 const grade=Number(a.scope.gradeId.replace(/\D/g,''));
 if(grade>0&&grade<=4&&a.questions.some(q=>q.prompt.split(/\s+/u).length>35))issue('grade_readability_review','questions');
 // Difficulty labels are not proof of cognitive appropriateness.
 if(!context.upstreamAssessmentValidated)issue('grade_difficulty_requires_review','difficulty');
 if(context.preferences&&context.preferenceScope){
  const effective=applyTeacherPreferences(context.config,context.preferences,context.preferenceScope,context.explicitFields);
  if(canonical(effective)!==canonical(context.config))issue('learned_preferences_not_applied','creationConfig');
 }
 const warnings=a.generationMeta?.assessmentEngine?.warnings??[];
 warnings.forEach((_,i)=>issue('assessment_validator_warning',`generationMeta.assessmentEngine.warnings.${i}`));
 if(a.printSettings?.fontSize&&(a.printSettings.fontSize<10||a.printSettings.fontSize>22))issue('print_font_risk','printSettings.fontSize');
 if(a.printSettings?.pageBreaks?.some(id=>!a.questions.some(q=>q.id===id)&&!a.sections.some(s=>s.id===id)))issue('unknown_print_break','printSettings.pageBreaks');
 if(!mock&&!packMap.size)issue('unsupported_claims_require_source_review','generationMeta');
 const remaining=[...new Map(issues.map(i=>[i.code+':'+i.path,i])).values()];
 const blocked=remaining.some(i=>i.severity==='BLOCK');
 const actionable=remaining.filter(i=>i.level==='warning');
 const report:QualityReport={version:'2',calibration:{version:semanticCalibrationVersion,empiricallyValidated:false},informationalFindings:remaining.filter(i=>i.level==='info'),
  status:blocked?'BLOCKED':actionable.length?'WARNING':'PASS',score:Math.max(0,100-remaining.reduce((sum,i)=>sum+(i.level==='blocking'?20:i.level==='warning'?3:0),0)),
  checksRun:[...checks],issuesFound:remaining,autoFixes:fixes,remainingWarnings:remaining.filter(i=>i.level==='warning'),repairs:[],contentFingerprint:qualityFingerprint(a),humanReviewRequired:true,
  ...(fixes.length?{originalContent:{title:input.title,instructions:input.instructions,questions:structuredClone(input.questions),sections:structuredClone(input.sections)}}:{})};
 a.generationMeta={...a.generationMeta!,quality:report,artifactState:'DRAFT',reviewStatus:'HUMAN_REVIEW_REQUIRED'};
 return{artifact:a,report};
}
export class GenerationQualityError extends GenerationError{
 readonly quality:QualityReport;
 constructor(report:QualityReport){super('invalid_assessment_quality');this.quality=report;}
}
/** Targeted transaction: each target once, no full-document regeneration, then ALL checks rerun. */
export async function runGenerationQuality(input:Artifact,context:QualityContext,regenerate?:PartialRegenerator){
 let result=evaluateGenerationQuality(input,context);const initial=result.report;const repairs:QualityReport['repairs']=[];
 const targets=new Map<string,RepairTarget>();
 for(const issue of initial.issuesFound.filter(i=>i.severity==='BLOCK'&&i.repairable)){
  const match=/^(questions|sections)\.(\d+)/u.exec(issue.path);if(!match)continue;
  const kind=match[1]==='questions'?'question':'section',node=kind==='question'?input.questions[+match[2]]:input.sections[+match[2]];
  const key=kind+':'+node.id;if(!targets.has(key))targets.set(key,{kind,id:node.id,issues:[]});targets.get(key)!.issues.push(issue);
 }
 const repairableOnly=initial.issuesFound.filter(i=>i.severity==='BLOCK').every(i=>i.repairable&&/^(questions|sections)\.\d+/u.test(i.path));
 if(regenerate&&targets.size>0&&targets.size<=3&&repairableOnly){
  const candidate=structuredClone(result.artifact);
  for(const target of targets.values()){
   const prior=target.kind==='question'?candidate.questions.find(q=>q.id===target.id)!:candidate.sections.find(s=>s.id===target.id)!;
   const replacement=await regenerate(structuredClone(target),structuredClone(candidate));
   if(replacement.id!==target.id||('marks' in prior&&(!('marks' in replacement)||prior.marks!==replacement.marks||prior.type!==replacement.type||(prior as Question).sourceLessonId!==(replacement as Question).sourceLessonId||(prior as Question).questionType!==(replacement as Question).questionType||(prior as Question).activitySectionId!==(replacement as Question).activitySectionId))||
    (target.kind==='section'&&('marks' in replacement||(prior as Section).minutes!==(replacement as Section).minutes||prior.type!==replacement.type)))throw new GenerationQualityError(initial);
   if(target.kind==='question')candidate.questions=candidate.questions.map(q=>q.id===target.id?replacement as Question:q);
   else candidate.sections=candidate.sections.map(s=>s.id===target.id?replacement as Section:s);
   repairs.push({kind:target.kind,id:target.id});
  }
  result=evaluateGenerationQuality(candidate,context);
  result.report.issuesFound=[...initial.issuesFound,...result.report.issuesFound];
  result.report.autoFixes=[...initial.autoFixes,...result.report.autoFixes];result.report.repairs=repairs;
  result.report.originalContent={title:input.title,instructions:input.instructions,questions:structuredClone(input.questions),sections:structuredClone(input.sections)};
  result.artifact.generationMeta!.quality=result.report;
 }
  if(result.report.status==='BLOCKED')throw new GenerationQualityError(result.report);
  return result.artifact;
}
