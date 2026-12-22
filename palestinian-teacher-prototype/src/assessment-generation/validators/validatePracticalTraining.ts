import {extractExerciseItems,type ExerciseItem} from '../compiler/compileAssessmentPrompt.ts';
import type {AssessmentBlueprint} from '../../assessment-style/index.ts';
import type {GroundingSet} from '../evidence-refs.ts';
import type {GeneratedAssessmentResponse,GeneratedQuestion,QualityFinding} from './qualityTypes.ts';
import {finding} from './normalize.ts';

const practicalSubjects=new Set(['practical_training','subject-practical-training']);
const forbiddenPrompt=/(?:^|[؟.!\n]\s*)(?:اذكر|عرّف|عرف|ما المقصود|اختر|ضع دائرة|صح أم خطأ|صح أو خطأ|عدد\s+|عدّد)/u;
const codeAction=/(?:اكتب|أكمل|اكمل|عدّل|عدل|غيّر|غير|صحّح|صحح|أصلح|اصلح|اختبر|نفّذ|نفذ|طوّر|طور|أنشئ|انشئ|استكمل|debug|complete|write|modify|implement|test|fix)/iu;
const executableContext=/(?:kotlin|intellij|كوتلن|كوتلين|برنامج|برمج|كود|class|fun\s+main|مدخل|إدخال|ادخال|يطبع|اطبع|المخرجات|output|شرط|حلقة|مصفوف|دالة|كائن|صنف)/iu;
const placeholderCode=/(?:\b(?:TODO|FIXME|YOUR_CODE|INSERT_CODE|IMPLEMENT_ME)\b|اكتب_الحل_هنا|ضع_الحل_هنا|\.\.\.)/iu;
const inputTask=/(?:يقرأ|اقرأ|ادخل|أدخل|مدخلات|input|read)/iu;
const outputTask=/(?:يطبع|اطبع|يعرض|المخرجات|output|print)/iu;
const stopWords=new Set(['kotlin','intellij','program','write','complete','modify','test','debug','implement','البرنامج','اكتب','برنامج','كوتلن','المطلوب','ثم','على','من','في','الى','إلى','أن','ان','بحيث','ليتم','ليطبع','يطبع','المخرجات','المدخلات','إدخال','ادخال']);
const normalize=(value:string)=>value.normalize('NFKC').replace(/[\u064B-\u065F\u0670\u0640]/gu,'').replace(/[أإآ]/gu,'ا').replace(/ة/gu,'ه').replace(/[^\p{L}\p{N}]+/gu,' ').trim().toLowerCase();
function tokenSet(value:string){return new Set(normalize(value).split(/\s+/u).filter(t=>t.length>1&&!stopWords.has(t)));}
function similarity(a:string,b:string){const x=tokenSet(a),y=tokenSet(b);if(!x.size||!y.size)return 0;let common=0;for(const t of x)if(y.has(t))common++;return common/(x.size+y.size-common);}
function allQuestions(response:GeneratedAssessmentResponse){return [...response.sections.flatMap(s=>s.questions??[]),...(response.questions??[])];}
function allExercises(set?:GroundingSet):ExerciseItem[]{if(!set)return[];const packs=Array.isArray(set)?set:[set];return packs.flatMap(p=>extractExerciseItems(p as never));}
function taskText(q:GeneratedQuestion){return [q.problemStatement,q.prompt].filter(Boolean).join(' ');}

/** Hard subject contract: this applies only to Practical Training, across every school assessment type. */
export function validatePracticalTraining(options:{response:GeneratedAssessmentResponse;blueprint:AssessmentBlueprint;groundingPack?:GroundingSet}):QualityFinding[]{
 const {response,blueprint,groundingPack}=options;
 if(!practicalSubjects.has(blueprint.subjectProfile))return[];
 const questions=allQuestions(response),exercises=allExercises(groundingPack),findings:QualityFinding[]=[];
 if(!questions.length)findings.push(finding('FAIL','subjectFit','practical_requires_executable_task','يلزم أن يتضمن التقييم مهام برمجة قابلة للتنفيذ والاختبار.','sections'));
 const used=new Map<string,string>();
 for(const [index,q] of questions.entries()){
  const path=response.sections.flatMap((s,si)=>(s.questions??[]).map((entry,qi)=>({entry,path:`sections[${si}].questions[${qi}]`}))).find(x=>x.entry===q)?.path??`questions[${index}]`;
  const text=taskText(q);
  const theory=forbiddenPrompt.test(text)||['mcq','true_false','definition','fill_blank','matching','recall'].includes((q.questionType??q.kind??'').toLowerCase());
  if(theory)findings.push(finding('FAIL','subjectFit','practical_disallows_theory_only','لا يسمح بأسئلة نظرية أو استدعاء معلومات في تقييم التدريب العملي؛ يجب أن يكتب الطالب الشفرة أو يكملها أو يعدلها أو يختبرها.',path));
  if(!codeAction.test(text)||!executableContext.test(text)||q.questionType!=='practical_scenario'||q.parts?.length||q.items?.length)
   findings.push(finding('FAIL','subjectFit','practical_requires_executable_task','يجب أن تطلب المهمة إجراءً برمجياً واضحاً باستخدام Kotlin، مع سلوك أو مدخلات ومخرجات قابلة للاختبار.',path));
  const rubricMarks=Array.isArray(q.rubric)?q.rubric.reduce((sum,point)=>sum+(typeof point==='object'&&point?point.marks:0),0):0;
  const expectedMarks=blueprint.sections[index]?.marks;
  if(!Number.isFinite(q.marks)||q.marks<1||q.marks!==expectedMarks||rubricMarks!==q.marks)
   findings.push(finding('FAIL','markingQuality','practical_marks_not_reconciled','يجب أن تطابق علامة المهمة قسمها، وأن توزع نقاط سلم التصحيح مجموع العلامات مع إتاحة الائتمان الجزئي.',`${path}.marks`));
  const ref=q.practicalReference;
  if(!ref||ref.language!=='kotlin'||typeof ref.code!=='string'||ref.code.trim().length<20||placeholderCode.test(ref.code)||!/(?:\bfun\b|\bval\b|\bvar\b|\bclass\b|\bif\b|\bfor\b|\bwhile\b|println\s*\(|readLine\s*\()/u.test(ref.code)||!Array.isArray(ref.testCases)||ref.testCases.length<2||ref.testCases.some(sample=>typeof sample?.input!=='string'||typeof sample?.expectedOutput!=='string'||!sample.expectedOutput.trim()))
   findings.push(finding('FAIL','subjectFit','practical_reference_solution_incomplete','يلزم حل نموذجي مقترح مكتوب بلغة Kotlin، غير فارغ، خالٍ من العناصر النائبة، ويتضمن سلوكاً أو مخرجات متوقعة.',`${path}.practicalReference`));
  else {
   const code=ref.code;
   if((inputTask.test(text)&&!/(?:readLine\s*\(|Scanner\s*\(|next(?:Int|Line|Double|Float|Boolean)\s*\()/u.test(code))||
      (outputTask.test(text)&&!/(?:print(?:ln)?\s*\()/u.test(code))||
      (/\b(?:if|شرط)\b/iu.test(text)&&!/(?:\bif\s*\()/u.test(code))||
      (/(?:حلقة|يكرر|كرّر|كرر|تكرار|loop)/iu.test(text)&&!/(?:\b(?:for|while|do)\s*\(|\brepeat\s*\()/u.test(code))||
      (/(?:مصفوف|array)/iu.test(text)&&!/(?:\barrayOf\s*\(|\bArray\s*<|\bmutableListOf\s*\()/u.test(code))||
      (/(?:class|صنف|فئة)/iu.test(text)&&!/(?:\bclass\s+[A-Za-z_])/u.test(code))||
      (/(?:دالة|function)/iu.test(text)&&!/(?:\bfun\s+[A-Za-z_])/u.test(code))||
      (/(?:المتوسط|معدل|average)/iu.test(text)&&!/(?:\/|\baverage\b|\bavg\b)/iu.test(code))||
      (/(?:حاصل ضرب|اضرب|الضرب|multiply)/iu.test(text)&&!/(?:\*|\btimes\b)/iu.test(code))||
      (/(?:^|[^\p{L}])(?:المجموع|مجموع(?:ها|هما|هم|نا)?|اجمع|الجمع|sum)(?:$|[^\p{L}])/iu.test(text)&&!/(?:\bsum\s*\(|\+=|\+\s*\w|\w\s*\+)/iu.test(code))||
      (/(?:العدد الأكبر|العدد الاكبر|الأكبر|الاكبر|أعلى علامة|اعلى علامة|maximum|max)/iu.test(text)&&!/(?:\bmax(?:OrNull)?\s*\(|\bmax\b|>)/iu.test(code)))
    findings.push(finding('FAIL','subjectFit','practical_task_solution_mismatch','الحل النموذجي المقترح لا يتضمن مدخلات أو مخرجات أو تراكيب برمجية يتطلبها نص المهمة.',`${path}.practicalReference.code`));
  }
  if(ref&&typeof ref.code==='string'&&normalize(text).replace(/\s+/gu,'').includes(normalize(ref.code).replace(/\s+/gu,'')))
   findings.push(finding('FAIL','subjectFit','practical_solution_leaked','ظهر الحل البرمجي المرجعي كاملاً داخل نص السؤال؛ أبقِ الشفرة في مفتاح إجابة المعلم فقط.',path));
  const refs=new Set(q.evidenceRefs??[]),exercise=exercises.find(item=>refs.has(item.conceptRef));
  if(!exercise||!exercise.sourcePages.length||!refs.has(exercise.conceptRef))
   findings.push(finding('FAIL','grounding','practical_requires_source_exercise','يجب ربط كل مهمة بتمرين فعلي من الدرس المحدد مع مرجع دليل وصفحة مصدر.',path));
  const signature=normalize(text).replace(/\b\d+\b/gu,' ').replace(/\s+/gu,' ').trim();const duplicate=used.get(signature);
  if(duplicate)findings.push(finding('WARNING','diversity','practical_duplicate_task','تكررت مهمة برمجية؛ راجع هذا السؤال لتحسين التنوع.',path));
  else used.set(signature,path);
  for(const [otherSignature,otherPath] of used){if(otherPath!==path&&similarity(signature,otherSignature)>=0.78){findings.push(finding('WARNING','diversity','practical_near_duplicate_task','المهمة شديدة التشابه مع مهمة أخرى؛ راجع هذا السؤال لتحسين التنوع.',path));break;}}
 }
 return findings;
}
