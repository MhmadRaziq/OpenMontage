import {practicalTrainingSubjectId} from '../data/school-subjects.ts';
import {isPracticalAssessmentType,practicalAssessmentTypes} from '../lib/generation-contract.ts';
import type {Config} from '../types.ts';
export const schoolAssessmentTypes=['daily_exam','monthly_exam','daily_exam_2','final_exam','midterm_exam'] as const;
export type SchoolAssessmentType=typeof schoolAssessmentTypes[number];
export type AssessmentScope={path:'academic'|'vocational';industrial?:boolean;vocationalSubject?:boolean;gradeId?:string;subjectId?:string;specializationId?:string;branchId?:string};
export type SchoolAssessmentRule={id:string;path?:AssessmentScope['path'];gradeId?:string;subjectId?:string;specializationId?:string;branchId?:string;type:SchoolAssessmentType;marks:number;industrial?:boolean;vocationalSubject?:boolean;maximumMultiplier?:number;durationMinutes?:number};
export const schoolAssessmentDefaults:SchoolAssessmentRule[]=[
  {id:'daily-v1',type:'daily_exam',marks:10},{id:'monthly-v1',type:'monthly_exam',marks:20},
  {id:'daily-2-v1',type:'daily_exam_2',marks:10},{id:'final-v1',type:'final_exam',marks:40},
  {id:'midterm-v1',type:'midterm_exam',marks:20},
  ...practicalAssessmentTypes.map((type,index)=>({id:'grade11-practical-'+type+'-v2',path:'vocational' as const,gradeId:'grade-11',subjectId:practicalTrainingSubjectId,type,marks:[20,40,20,80][index],maximumMultiplier:2,durationMinutes:[45,60,45,120][index]})),
];
export const schoolAssessmentLabels:Record<SchoolAssessmentType,string>={daily_exam:'يومي 1',monthly_exam:'شهري',daily_exam_2:'يومي 2',final_exam:'نهائي',midterm_exam:'نصفي'};
export function isSchoolAssessment(value:unknown):value is SchoolAssessmentType{return schoolAssessmentTypes.some(t=>t===value);}
export function resolveSchoolAssessment(type:SchoolAssessmentType,scope:AssessmentScope,rules:readonly SchoolAssessmentRule[]=schoolAssessmentDefaults){
  if(scope.subjectId===practicalTrainingSubjectId&&(scope.path!=='vocational'||scope.gradeId!=='grade-11'||!isPracticalAssessmentType(type)))return;
  const matches=rules.filter(r=>r.type===type&&(['path','gradeId','subjectId','specializationId','branchId','industrial','vocationalSubject'] as const).every(k=>r[k]===undefined||r[k]===scope[k]));
  const specificity=(r:SchoolAssessmentRule)=>Object.entries({path:1,industrial:2,vocationalSubject:2,gradeId:8,branchId:16,subjectId:32,specializationId:32}).reduce((n,[key,weight])=>n+(r[key as keyof SchoolAssessmentRule]===undefined?0:weight),0);
  const rule=matches.sort((a,b)=>specificity(b)-specificity(a))[0];if(!rule)return;
  return {...rule,label:schoolAssessmentLabels[type],scope};
}
export function assessmentScope(input:{gradeId?:string;subjectId?:string;specializationId?:string;branchId?:string;branchLabel?:string;branchKey?:string}):AssessmentScope{
  const branch=(input.branchKey??'')+' '+(input.branchLabel??'');
  const vocational=/industrial|vocational|agricultural|hospitality|home.econom|صناع|مهن|زراع|فندق|اقتصاد منزلي/iu.test(branch);
  return {path:vocational?'vocational':'academic',industrial:/industrial|صناع/iu.test(branch),vocationalSubject:!!input.specializationId&&/specialization|تخصص/iu.test(input.subjectId??''),gradeId:input.gradeId,subjectId:input.subjectId,specializationId:input.specializationId,branchId:input.branchId};
}
export function schoolAssessmentConfig(type:SchoolAssessmentType,scope:AssessmentScope,base:Config):Config{
  const policy=resolveSchoolAssessment(type,scope);if(!policy)throw Error('assessment_not_available');
  if(scope.subjectId===practicalTrainingSubjectId&&isPracticalAssessmentType(type)){
    const taskCount=({daily_exam:2,monthly_exam:4,daily_exam_2:2,final_exam:5} as const)[type];
    const taskMarks=policy.marks/taskCount;
    return {...base,target:policy.marks,duration:policy.durationMinutes??base.duration,
      rows:base.rows.map(r=>({...r,enabled:r.type==='problem',count:r.type==='problem'?taskCount:1,marks:r.type==='problem'?taskMarks:1}))};
  }
  const rows=type==='monthly_exam'?base.rows.map(r=>({...r,enabled:true,count:r.type==='mcq'||r.type==='true_false'?5:2,marks:r.type==='short'?2:r.type==='problem'?3:1})):
    base.rows.map(r=>({...r,enabled:r.type!=='problem',count:r.type==='mcq'?(type==='final_exam'?10:4):r.type==='true_false'?(type==='final_exam'?10:2):(type==='final_exam'?10:2),marks:r.type==='short'?2:1}));
  const factor=policy.maximumMultiplier??1;
  return {...base,target:policy.marks,duration:policy.durationMinutes??base.duration,rows:rows.map(r=>({...r,marks:r.marks*factor}))};
}

export type SchoolAssessmentMetadata=NonNullable<ReturnType<typeof resolveSchoolAssessment>>&{documentType:SchoolAssessmentType};

export function subjectAssessmentScheme(scope:AssessmentScope){
  const assessments=schoolAssessmentTypes.filter(type=>type!=='midterm_exam').flatMap(type=>{const policy=resolveSchoolAssessment(type,scope);return policy?[policy]:[];});
  const generatedMarks=assessments.reduce((n,a)=>n+a.marks,0);
  const grade11Industrial=scope.gradeId==='grade-11'&&scope.path==='vocational'&&['subject-specialization-mobile-applications',practicalTrainingSubjectId].includes(scope.subjectId??'');
  const qualitativeMarks=grade11Industrial&&assessments.length===4? (scope.subjectId===practicalTrainingSubjectId?40:20):0;
  const nonGeneratedComponents=qualitativeMarks?[{id:'qualitative',label:'تقويم نوعي',marks:qualitativeMarks,generatable:false as const}]:[];
  return {subjectId:scope.subjectId,assessments,nonGeneratedComponents,generatedMarks,totalMarks:generatedMarks+qualitativeMarks};
}
