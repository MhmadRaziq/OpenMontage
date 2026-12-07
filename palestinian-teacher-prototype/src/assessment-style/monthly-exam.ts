import { createAssessmentBlueprint } from "./blueprint.ts";
import type {
  AssessmentBlueprint,
  BlueprintCognitiveTarget,
  BlueprintInput,
  BlueprintSection,
  CognitiveLevel,
} from "./types.ts";

export const monthlyExamBlueprintVersion = "monthly-exam-blueprint-v1" as const;

export type MonthlyExamBlueprintInput = Omit<BlueprintInput, "documentType"> & {
  documentType?: "monthly_exam";
};

const cognitiveLevels: CognitiveLevel[] = ["knowledge", "understanding", "application", "analysis"];

/**
 * Practical Training monthly exams are scenario-led. Each major question is a
 * complete practical task: analyse inputs/outputs/processing, write the
 * algorithm, then draw the flowchart. Section weights keep the 30/30/40
 * analysis/algorithm/flowchart split while the document still exposes three
 * numbered major questions.
 */
const practicalMonthlySections = [
  {
    id: "practical-sequential",
    titleAr: "السؤال الأول: مسألة متسلسلة — الحساب والتحليل والخوارزمية والمخطط",
    purposeAr: "تحليل مسألة عملية متسلسلة مع أرقام ملموسة، وتحديد مدخلاتها ومخرجاتها ومعالجتها، ثم كتابة الخوارزمية ورسم مخطط سير العمليات.",
    weight: 0.25,
    cognitive: { understanding: 0.3, application: 0.3, analysis: 0.4 },
    answerSpace: "جدول تحليل، ثم خطوات الخوارزمية، ثم مساحة رسم مخطط سير العمليات.",
  },
  {
    id: "practical-branching",
    titleAr: "السؤال الثاني: مسألة ذات تفرع — القرار والتحليل والخوارزمية والمخطط",
    purposeAr: "تحليل مسألة تتضمن شرطاً أو قراراً مع بيانات فعلية، ثم كتابة خوارزمية ذات تفرع ورسم مخطط سير العمليات.",
    weight: 0.25,
    cognitive: { understanding: 0.3, application: 0.3, analysis: 0.4 },
    answerSpace: "جدول تحليل، ثم خطوات الخوارزمية، ثم مساحة رسم مخطط سير العمليات.",
  },
  {
    id: "practical-iterative",
    titleAr: "السؤال الثالث: مسألة تكرارية — التكرار والتحليل والخوارزمية والمخطط",
    purposeAr: "تحليل مسألة تتطلب تكراراً مع قيم أولية وشروط خروج، ثم كتابة خوارزمية تكرارية ورسم مخطط سير العمليات.",
    weight: 0.25,
    cognitive: { understanding: 0.3, application: 0.3, analysis: 0.4 },
    answerSpace: "جدول تحليل، ثم خطوات الخوارزمية، ثم مساحة رسم مخطط سير العمليات.",
  },
  {
    id: "practical-applications",
    titleAr: "السؤال الرابع: مسألة تطبيقية — التطبيق المتكامل والتحليل والخوارزمية والمخطط",
    purposeAr: "تحليل مسألة تطبيقية من تطبيقات الوحدة (متوسط، مجموع، مضروب، مساحة، أجور) مع بيانات كاملة، ثم كتابة الخوارزمية ورسم مخطط سير العمليات.",
    weight: 0.25,
    cognitive: { understanding: 0.3, application: 0.3, analysis: 0.4 },
    answerSpace: "جدول تحليل، ثم خطوات الخوارزمية، ثم مساحة رسم مخطط سير العمليات.",
  },
] as const;

const practicalQuestionTypeTargets = [
  { type: "practical_scenario", labelAr: "مهمة عملية متكاملة", weight: 1 },
  { type: "procedure", labelAr: "كتابة خطوات الحل", weight: 0.9 },
  { type: "representation", labelAr: "تمثيل الحل بمخطط", weight: 0.9 },
  { type: "sequencing", labelAr: "ترتيب خطوات الخوارزمية", weight: 0.7 },
] as const;

function cognitiveTargetsForSection(
  marks: number,
  shares: Partial<Record<CognitiveLevel, number>>,
): BlueprintCognitiveTarget[] {
  const active = cognitiveLevels.filter((level) => (shares[level] ?? 0) > 0);
  const allocated = allocateByShares(marks, active.map((level) => shares[level] ?? 0));
  return cognitiveLevels.map((level) => {
    const index = active.indexOf(level);
    const levelMarks = index < 0 ? 0 : allocated[index]!;
    return {
      level,
      marks: levelMarks,
      share: marks > 0 ? Math.round((levelMarks / marks) * 1000) / 1000 : 0,
    };
  });
}

function rebalancePracticalMonthly(blueprint: AssessmentBlueprint): AssessmentBlueprint {
  const sectionMarks = allocateByShares(blueprint.totalMarks, practicalMonthlySections.map((section) => section.weight));
  const sections: BlueprintSection[] = practicalMonthlySections.map((spec, index) => {
    const marks = sectionMarks[index] ?? 0;
    return {
      id: spec.id,
      titleAr: spec.titleAr,
      purposeAr: spec.purposeAr,
      marks,
      cognitiveTargets: cognitiveTargetsForSection(marks, spec.cognitive),
      questionTypeTargets: practicalQuestionTypeTargets.map((target) => ({ ...target })),
      subpartsAllowed: true,
      answerSpace: spec.answerSpace,
    };
  });
  const cognitiveTargets: BlueprintCognitiveTarget[] = cognitiveLevels.map((level) => {
    const marks = sections.reduce((total, section) =>
      total + (section.cognitiveTargets.find((target) => target.level === level)?.marks ?? 0), 0);
    return {
      level,
      marks,
      share: blueprint.totalMarks > 0 ? Math.round((marks / blueprint.totalMarks) * 1000) / 1000 : 0,
    };
  });
  return {
    ...blueprint,
    sections,
    cognitiveTargets,
    notesAr: [
      ...blueprint.notesAr,
      "بُني اختبار التدريب العملي من سيناريوهات عملية متكاملة: تحليل المدخلات والمخرجات والمعالجة، ثم كتابة الخوارزمية، ثم رسم مخطط سير العمليات.",
      "وُزّعت علامات كل سيناريو على التحليل وكتابة الخوارزمية ورسم المخطط بنسبة تقارب ٣٠٪ و٣٠٪ و٤٠٪.",
    ],
  };
}

/**
 * Guidance for Grade 8–10 Science monthly exams. These are shares of the
 * teacher-selected mark total, never hard-coded marks or lesson content.
 */
const scienceMonthlyCognitiveGuidance = [
  { key: "knowledgeUnderstanding", levels: ["knowledge", "understanding"], share: 0.38 },
  { key: "application", levels: ["application"], share: 0.32 },
  { key: "analysis", levels: ["analysis"], share: 0.30 },
] as const;

type CognitiveAllocation = Record<CognitiveLevel, number>;

function allocateByShares(total: number, shares: number[]): number[] {
  if (total <= 0 || shares.length === 0) return shares.map(() => 0);
  const sum = shares.reduce((value, share) => value + share, 0);
  if (sum <= 0) return shares.map((_, index) => (index === 0 ? total : 0));
  const raw = shares.map((share) => (total * share) / sum);
  const allocated = raw.map((value) => Math.floor(value));
  let remaining = total - allocated.reduce((value, count) => value + count, 0);
  const order = raw
    .map((value, index) => ({ index, fraction: value - Math.floor(value) }))
    .sort((left, right) => right.fraction - left.fraction || left.index - right.index);
  for (let cursor = 0; remaining > 0; cursor += 1, remaining -= 1) {
    allocated[order[cursor % order.length]!.index]! += 1;
  }
  return allocated;
}

function emptyAllocation(): CognitiveAllocation {
  return { knowledge: 0, understanding: 0, application: 0, analysis: 0 };
}

function allocationTotal(allocation: CognitiveAllocation): number {
  return cognitiveLevels.reduce((total, level) => total + allocation[level], 0);
}

function splitKnowledgeUnderstanding(marks: number, section: BlueprintSection): [number, number] {
  const knowledge = section.cognitiveTargets.find((target) => target.level === "knowledge")?.marks ?? 0;
  const understanding = section.cognitiveTargets.find((target) => target.level === "understanding")?.marks ?? 0;
  const [knowledgeMarks, understandingMarks] = knowledge + understanding > 0
    ? allocateByShares(marks, [knowledge, understanding])
    : allocateByShares(marks, [1, 1]);
  return [knowledgeMarks ?? 0, understandingMarks ?? 0];
}

function sectionAllows(section: BlueprintSection, levels: readonly CognitiveLevel[]): boolean {
  return section.cognitiveTargets.some((target) => target.marks > 0 && levels.includes(target.level));
}

function rebalanceScienceMonthlyCognition(blueprint: AssessmentBlueprint): AssessmentBlueprint {
  const targets = allocateByShares(
    blueprint.totalMarks,
    scienceMonthlyCognitiveGuidance.map((group) => group.share),
  );
  const allocations = blueprint.sections.map(() => emptyAllocation());
  const capacities = blueprint.sections.map((section) => section.marks);

  scienceMonthlyCognitiveGuidance.forEach((group, groupIndex) => {
    let remaining = targets[groupIndex] ?? 0;
    const eligible = blueprint.sections
      .map((section, index) => ({
        index,
        capacity: capacities[index] ?? 0,
        fit: section.cognitiveTargets
          .filter((target) => target.marks > 0 && group.levels.includes(target.level as never))
          .reduce((total, target) => total + target.marks, 0),
      }))
      .filter(({ index }) => sectionAllows(blueprint.sections[index]!, group.levels as readonly CognitiveLevel[]))
      .sort((left, right) => right.fit - left.fit || right.capacity - left.capacity || left.index - right.index);

    const spend = (index: number, amount: number) => {
      if (group.key === "knowledgeUnderstanding") {
        const [knowledge, understanding] = splitKnowledgeUnderstanding(amount, blueprint.sections[index]!);
        allocations[index]!.knowledge += knowledge;
        allocations[index]!.understanding += understanding;
      } else {
        const level = group.levels[0] as CognitiveLevel;
        allocations[index]![level] += amount;
      }
      capacities[index] = (capacities[index] ?? 0) - amount;
      remaining -= amount;
    };

    for (const { index, capacity } of eligible) {
      if (remaining <= 0) break;
      spend(index, Math.min(remaining, capacity));
    }
    if (remaining > 0) {
      const fallback = capacities
        .map((capacity, index) => ({ index, capacity }))
        .sort((left, right) => right.capacity - left.capacity || left.index - right.index)[0];
      if (fallback && fallback.capacity > 0) spend(fallback.index, Math.min(remaining, fallback.capacity));
    }
  });

  const sections = blueprint.sections.map((section, index) => {
    const allocation = allocations[index] ?? emptyAllocation();
    const cognitiveTargets: BlueprintCognitiveTarget[] = cognitiveLevels.map((level) => ({
      level,
      marks: allocation[level],
      share: section.marks > 0 ? Math.round((allocation[level] / section.marks) * 1000) / 1000 : 0,
    }));
    return { ...section, cognitiveTargets };
  });
  const cognitiveTargets: BlueprintCognitiveTarget[] = cognitiveLevels.map((level) => {
    const marks = allocations.reduce((total, allocation) => total + allocation[level], 0);
    return {
      level,
      marks,
      share: blueprint.totalMarks > 0 ? Math.round((marks / blueprint.totalMarks) * 1000) / 1000 : 0,
    };
  });
  return {
    ...blueprint,
    sections,
    cognitiveTargets,
    notesAr: [
      ...blueprint.notesAr,
      "وُزّعت العلامات على المعرفة والفهم والتطبيق والتحليل وفق توجيه اختبار شهري متوازن للعلوم في الصفوف ٨–١٠.",
    ],
  };
}

/**
 * Resolves the formal monthly-exam blueprint from teacher options. Marks and
 * duration come from the request; they are never global constants here.
 */
export function resolveMonthlyExamBlueprint(input: MonthlyExamBlueprintInput): AssessmentBlueprint {
  const blueprint = createAssessmentBlueprint({ ...input, documentType: "monthly_exam" });
  if (input.subject === "practical_training") return rebalancePracticalMonthly(blueprint);
  const scienceGrades8To10 = input.subject === "science" && input.grade >= 8 && input.grade <= 10;
  return scienceGrades8To10 ? rebalanceScienceMonthlyCognition(blueprint) : blueprint;
}

export { allocationTotal };
