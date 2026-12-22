import assert from 'node:assert/strict';
import test from 'node:test';
import { grade8WorksheetTeacherRequest, lesson01GroundingPack, planTeacherWorksheetGeneration } from '../src/assessment-generation/index.ts';
import { validateResponseSchema } from '../src/assessment-generation/response-gates.ts';
import { validateQuestionQuality } from '../src/assessment-generation/validators/validateQuestionQuality.ts';
import { validateMarkDistribution } from '../src/assessment-generation/validators/validateMarkDistribution.ts';
import { adaptGeneratedAssessmentToArtifact } from '../src/document-engine/structured-adapter.ts';
import { reviewedWorksheetArtifact } from '../src/document-engine/fixtures.ts';
import { evaluateGenerationQuality } from '../src/lib/generation-quality.ts';
import { initialState } from '../src/lib/storage.ts';
import type { GeneratedAssessmentResponse } from '../src/assessment-generation/validators/qualityTypes.ts';

const request = structuredClone(grade8WorksheetTeacherRequest);
const rows = request.config.rows.filter(row => row.enabled);
const plan = planTeacherWorksheetGeneration({
  request, exactQuestionMix: true, lookup: () => ({ status: 'HIT', pack: lesson01GroundingPack }),
});
const ref = 'lesson-01-01:concept:compound';

function response(): GeneratedAssessmentResponse {
  return {
    metadata: { title: 'ورقة عمل المجاهر', documentType: 'worksheet', durationMinutes: request.config.duration,
      totalMarks: 13, sourceLessonIds: ['lesson-01-01'] },
    sections: plan.blueprint!.sections.map((section, index) => {
      const row = rows[index];
      const type = row.type === 'short' ? 'short_answer' : row.type;
      return {
        id: section.id, title: section.titleAr, purpose: section.purposeAr, marks: section.marks, evidenceRefs: [ref],
        questions: Array.from({ length: row.count }, (_, item) => ({
          id: `q-${index}-${item}`, kind: type, questionType: type,
          prompt: 'اذكر وظيفة العدسة في المجهر المركب.', marks: row.marks,
          options: type === 'mcq' ? ['تكبير الصورة', 'تصغير الصورة', 'نقل الصورة', 'إخفاء الصورة'] : null,
          expectedAnswer: type === 'true_false' ? 'صحيح' : 'تكبير الصورة',
          rubric: [{ point: 'الإجابة الصحيحة', marks: row.marks }], evidenceRefs: [ref],
          cognitiveLevel: 'understanding', difficulty: 'balanced', problemStatement: null, visualRef: null, parts: [], items: [],
        })),
      };
    }),
  };
}

test('teacher 4 MCQ, 3 true/false and 3 short-answer carry exact types, counts and marks through schema and adapter', () => {
  assert.equal(plan.status, 'READY');
  assert.deepEqual(rows.map(({ type, count, marks }) => ({ type, count, marks })), [
    { type: 'mcq', count: 4, marks: 1 }, { type: 'true_false', count: 3, marks: 1 }, { type: 'short', count: 3, marks: 2 },
  ]);
  assert.match(plan.compiledPromptPreview!.generationInstructions, /"requiredQuestionMix"/u);
  const schema = plan.compiledPromptPreview!.responseSchema;
  const good = response();
  assert.equal(validateResponseSchema(good, schema).ok, true);
  const artifact = adaptGeneratedAssessmentToArtifact(good, lesson01GroundingPack, {
    title: 'ورقة عمل المجاهر', instructions: 'أجب عن الأسئلة.', lessonId: 'lesson-01-01',
  });
  assert.deepEqual(artifact.questions.map(q => q.type), rows.flatMap(row => Array(row.count).fill(row.type)));
  assert.equal(artifact.questions.reduce((sum, q) => sum + q.marks, 0), 13);
  assert.ok(artifact.questions.every(q => q.sourceEvidence?.includes(ref)));
  const liveMismatch = structuredClone(good);
  for (const question of liveMismatch.sections.flatMap(section => section.questions ?? [])) {
    Object.assign(question, { kind: 'short_answer', questionType: 'short_answer', options: null, expectedAnswer: 'تكبير الصورة' });
  }
  Object.assign(liveMismatch.sections[2].questions![0], { kind: 'calculation', questionType: 'calculation' });
  assert.equal(validateResponseSchema(liveMismatch, schema).ok, false);
  const shortCount = response();
  shortCount.sections[2].questions!.pop();
  assert.equal(validateResponseSchema(shortCount, schema).ok, false);

  const diagram = response();
  const visual = diagram.sections[2].questions![0];
  const visualRef = 'lesson-01-01:figure:1';
  visual.items = [{ ...visual, id: 'diagram-child', kind: 'diagram', questionType: 'diagram', visualRef }];
  delete (visual.items[0] as Record<string, unknown>).parts;
  delete (visual.items[0] as Record<string, unknown>).items;
  delete (visual.items[0] as Record<string, unknown>).problemStatement;
  Object.assign(visual, { kind: 'diagram', questionType: 'diagram', visualRef });
  assert.equal(validateResponseSchema(diagram, schema).ok, true);
  const adaptedDiagram = adaptGeneratedAssessmentToArtifact(diagram, lesson01GroundingPack, {
    title: 'ورقة عمل المجاهر', instructions: 'أجب عن الأسئلة.', lessonId: 'lesson-01-01',
  });
  const parent = adaptedDiagram.questions.find(question => question.visualRef)!;
  assert.equal(parent.marks, 2);
  assert.equal(parent.items?.length, 1);
  assert.equal(parent.items![0].marks, parent.marks);
  assert.equal(adaptedDiagram.questions.reduce((total, question) => total + question.marks, 0), 13);
  visual.items[0].marks = 1;
  assert.equal(validateResponseSchema(diagram, schema).ok, false);
  assert.ok(validateMarkDistribution(diagram, plan.blueprint!).some(finding =>
    finding.severity === 'FAIL' && finding.code === 'question_mark_mismatch' && finding.path === 'sections[2].questions[0]'));
});

test('final Worksheet quality blocks wrong adapted type counts and the incomplete cactus/cork answer', () => {
  const raw = response();
  const question = raw.sections[2].questions![0];
  Object.assign(question, {
    kind: 'comparison', questionType: 'comparison',
    prompt: 'قارن بين خلايا بشرة الصبّار وخلايا الفلين من حيث الحياة ووجود الأنوية.',
    expectedAnswer: 'خلايا بشرة الصبّار حية وتحتوي على أنوية، أما خلايا الفلين فأُخذت من نبات ميت.',
    evidenceRefs: ['lesson-01-01:concept:plant_cells'],
  });
  const document = adaptGeneratedAssessmentToArtifact(raw, lesson01GroundingPack, {
    title: 'ورقة عمل المجاهر', instructions: 'أجب عن الأسئلة.', lessonId: 'lesson-01-01',
  });
  const artifact = { ...initialState().artifacts[0], ...reviewedWorksheetArtifact, ...document,
    target: 13, duration: request.config.duration,
    generationMeta: { ...initialState().artifacts[0].generationMeta!, mode: 'real' as const },
  };
  const context = { config: request.config, lessonIds: ['lesson-01-01'], packs: [lesson01GroundingPack],
    structured: true, exactWorksheetSelection: true };
  const compare = artifact.questions.find(q => q.questionType === 'comparison')!;
  const issue = (code: string) => evaluateGenerationQuality(artifact, context).report.issuesFound.some(
    finding => finding.code === code && finding.severity === 'BLOCK',
  );
  assert.ok(issue('incomplete_comparison_answer'));
  compare.answer = 'الحياة: خلايا بشرة الصبار حية؛ خلايا الفلين ميتة.\nوجود الأنوية: خلايا بشرة الصبار تحتوي على أنوية؛ خلايا الفلين تفتقر إلى الأنوية.';
  assert.ok(!issue('incomplete_comparison_answer'));
  assert.ok(!issue('requested_question_mix_mismatch'));
  artifact.questions[0].type = 'short';
  assert.ok(issue('requested_question_mix_mismatch'));
});

test('Worksheet accepts the cited pond-organism list and still blocks unrelated options', () => {
  const pack = structuredClone(lesson01GroundingPack);
  const concept = pack.concepts.find(entry => entry.id === 'pond_organisms')!;
  concept.explanation = 'تضم المياه الراكدة كائنات دقيقة، منها البراميسيوم واليوغلينا والكلاميدوموناس والسبيروجيرا، كما تضم مفصليات مثل الدافنيا.';
  const raw = response();
  const q = raw.sections[0].questions![0];
  Object.assign(q, {
    prompt: 'أي كائن من كائنات الماء الراكد تميّزه الأهداب وسيلةً للحركة؟',
    options: ['البراميسيوم', 'اليوغلينا', 'الكلاميدوموناس', 'السبيروجيرا'],
    expectedAnswer: 'البراميسيوم',
    evidenceRefs: ['lesson-01-01:concept:pond_organisms', 'lesson-01-01:fact:paramecium_cilia'],
  });
  raw.sections = [{ ...raw.sections[0], questions: [q] }];
  const distractors = (blueprint = plan.blueprint!) => validateQuestionQuality({
    response: raw, blueprint, groundingPack: pack, subject: 'science', strictRubric: true,
  }).filter(finding => finding.code === 'absurd_distractor' && finding.severity === 'FAIL');
  assert.deepEqual(distractors(), []);
  assert.equal(distractors({ ...plan.blueprint!, documentType: 'monthly_exam' }).length, 3);
  q.options![3] = 'حزمة إلكترونات';
  assert.ok(distractors().some(finding => finding.message.includes('distractor 4')));
  q.options![3] = 'السبيروجيرا';
  q.evidenceRefs = ['lesson-01-01:fact:paramecium_cilia'];
  assert.equal(distractors().length, 3);
  q.evidenceRefs.unshift('lesson-01-01:concept:pond_organisms');
  q.prompt = 'ما نوع العدسة الشيئية التي تُستخدم في بداية فحص العينة؟';
  assert.equal(distractors().length, 3);
});
