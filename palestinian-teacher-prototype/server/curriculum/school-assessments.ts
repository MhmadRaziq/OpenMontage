import {assessmentScope,isSchoolAssessment,resolveSchoolAssessment} from '../../src/assessment-style/school-assessments.ts';
import {GenerationError} from '../../src/lib/generation-contract.ts';
import type {Grounding} from './visual-pilot.ts';
import type {Artifact} from '../../src/types.ts';
export function schoolPolicyForScope(scope:Grounding){
 const type=scope.context.input.documentType;if(!isSchoolAssessment(type))return;
 const a=scope.context.anchor;
 const policy=resolveSchoolAssessment(type,assessmentScope({gradeId:a.grade.id,subjectId:a.subject.id,branchId:a.branch?.id,branchLabel:a.branch?.label,specializationId:a.specialization?.id}));
 if(!policy)throw new GenerationError('assessment_not_available');
 return {...policy,documentType:type,marks:scope.context.config.target};
}
export function withSchoolAssessment(artifact:Artifact,scope:Grounding):Artifact{
 const schoolAssessment=schoolPolicyForScope(scope);
 if(!schoolAssessment)return artifact;
 const title=artifact.title.replace(/^اختبار\s+شهري/u,`اختبار ${schoolAssessment.label}`);
 return {...artifact,title,generationMeta:{...artifact.generationMeta!,schoolAssessment}};
}

