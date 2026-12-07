import { useMemo, useState } from "react";
import { createAssessmentBlueprint, lesson01AssessmentMetadata, palestinianSchoolV1 } from "../assessment-style/index.ts";
import { arabicDigits, marksPhrase } from "../document-engine/marks.ts";
import type { BlueprintInput, Difficulty, DocumentTypeId, SubjectId } from "../assessment-style/index.ts";

const gradeOptions = Array.from({ length: 12 }, (_, index) => index + 1);
const markOptions = [5, 10, 13, 20, 30, 40, 50, 100];
const subjectOptions = Object.values(palestinianSchoolV1.subjects).map((subject) => ({ id: subject.id, labelAr: subject.labelAr }));
const documentOptions = Object.values(palestinianSchoolV1.documentTypes).map((documentType) => ({ id: documentType.id, labelAr: documentType.labelAr }));
const difficultyOptions: { id: Difficulty; labelAr: string }[] = [
  { id: "easy", labelAr: "سهل" },
  { id: "balanced", labelAr: "متوازن" },
  { id: "challenging", labelAr: "تحدٍّ" },
];

const cognitiveLabelAr: Record<string, string> = {
  knowledge: "المعرفة والتذكّر",
  understanding: "الفهم",
  application: "التطبيق",
  analysis: "التحليل والتفكير",
};

export function AssessmentBlueprintPreview() {
  const [grade, setGrade] = useState<number>(lesson01AssessmentMetadata.grade);
  const [subject, setSubject] = useState<SubjectId>(lesson01AssessmentMetadata.subject);
  const [documentType, setDocumentType] = useState<DocumentTypeId>("monthly_exam");
  const [totalMarks, setTotalMarks] = useState(20);
  const [difficulty, setDifficulty] = useState<Difficulty>("balanced");

  const blueprint = useMemo(() => {
    const input: BlueprintInput = {
      grade,
      subject,
      documentType,
      totalMarks,
      difficulty,
      groundingSignals: lesson01AssessmentMetadata.groundingSignals,
      sourceLessonIds: [lesson01AssessmentMetadata.sourceLessonId],
    };
    return createAssessmentBlueprint(input);
  }, [grade, subject, documentType, totalMarks, difficulty]);

  const sectionMarkTotal = blueprint.sections.reduce((sum, section) => sum + section.marks, 0);
  const cognitiveMarkTotal = blueprint.cognitiveTargets.reduce((sum, target) => sum + target.marks, 0);

  return (
    <section className="assessment-style-panel screen-only" aria-labelledby="assessment-blueprint-title">
      <div className="assessment-style-header">
        <div>
          <h2 id="assessment-blueprint-title">مخطط التقييم قبل التوليد</h2>
          <p>الصف: {arabicDigits(grade)} · المبحث: {subject} · نوع الوثيقة: {documentType} · العلامة: {arabicDigits(totalMarks)}</p>
        </div>
        <span className="assessment-style-offline">بدون توليد — بدون مكالمات مزوّد</span>
      </div>

      <div className="assessment-style-controls">
        <label>
          الصف
          <select value={grade} onChange={(event) => setGrade(Number(event.target.value))}>
            {gradeOptions.map((value) => <option key={value} value={value}>{arabicDigits(value)}</option>)}
          </select>
        </label>
        <label>
          المبحث
          <select value={subject} onChange={(event) => setSubject(event.target.value as SubjectId)}>
            {subjectOptions.map((option) => <option key={option.id} value={option.id}>{option.labelAr}</option>)}
          </select>
        </label>
        <label>
          نوع الوثيقة
          <select value={documentType} onChange={(event) => setDocumentType(event.target.value as DocumentTypeId)}>
            {documentOptions.map((option) => <option key={option.id} value={option.id}>{option.labelAr}</option>)}
          </select>
        </label>
        <label>
          العلامة
          <select value={totalMarks} onChange={(event) => setTotalMarks(Number(event.target.value))}>
            {markOptions.map((value) => <option key={value} value={value}>{arabicDigits(value)}</option>)}
          </select>
        </label>
        <label>
          المستوى
          <select value={difficulty} onChange={(event) => setDifficulty(event.target.value as Difficulty)}>
            {difficultyOptions.map((option) => <option key={option.id} value={option.id}>{option.labelAr}</option>)}
          </select>
        </label>
      </div>

      <div className="assessment-style-summary">
        <div><strong>المدة المقترحة:</strong> {arabicDigits(blueprint.suggestedDuration)} دقيقة</div>
        <div><strong>المجموع:</strong> {arabicDigits(sectionMarkTotal)} / {arabicDigits(blueprint.totalMarks)}</div>
        <div><strong>المستويات:</strong> {arabicDigits(cognitiveMarkTotal)} / {arabicDigits(blueprint.totalMarks)}</div>
        <div><strong>المصدر:</strong> {blueprint.sourceLessonIds.join("، ") || "—"}</div>
      </div>

      <div className="assessment-style-columns">
        <div>
          <h3>التوزيع المعرفي المقترح</h3>
          <ul className="assessment-style-list">
            {blueprint.cognitiveTargets.map((target) => (
              <li key={target.level}>
                <span>{cognitiveLabelAr[target.level] ?? target.level}</span>
                <strong>{arabicDigits(target.marks)} ({arabicDigits(Math.round(target.share * 100))}٪)</strong>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <h3>الأقسام والتوزيع</h3>
          <ol className="assessment-style-list">
            {blueprint.sections.map((section) => (
              <li key={section.id}>
                <span>{section.titleAr}</span>
                <strong>{marksPhrase(section.marks)}</strong>
                <small>{section.cognitiveTargets.filter((target) => target.marks > 0).map((target) => cognitiveLabelAr[target.level]).join(" · ")}</small>
              </li>
            ))}
          </ol>
        </div>
      </div>

      <div className="assessment-style-columns">
        <div>
          <h3>أنواع الأسئلة المستهدفة</h3>
          <div className="assessment-style-chips">
            {blueprint.questionTypeTargets.map((target) => (
              <span key={target.type}>{target.labelAr} · {arabicDigits(Math.round(target.weight * 100))}٪</span>
            ))}
          </div>
        </div>
        <div>
          <h3>فرص بصرية أو عملية من المصدر</h3>
          <div className="assessment-style-chips">
            {blueprint.visualOpportunityTargets.map((target) => (
              <span key={target.opportunity} className={target.emphasis === "primary" ? "is-primary" : undefined}>
                {target.labelAr} · {target.emphasis === "primary" ? "أساسية" : "اختيارية"}
              </span>
            ))}
          </div>
        </div>
      </div>

      <div className="assessment-style-columns">
        <div>
          <h3>أهداف التغطية</h3>
          <ul className="assessment-style-list assessment-style-list--compact">
            {blueprint.coverageTargets.map((target) => (
              <li key={target.kind}>
                <span>{target.labelAr}</span>
                <strong>{arabicDigits(target.minimumDistinct)}+</strong>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <h3>الهوية والإصدارات</h3>
          <ul className="assessment-style-list assessment-style-list--compact">
            <li><span>نمط التقييم</span><strong>{blueprint.assessmentStyleVersion}</strong></li>
            <li><span>ملف المبحث</span><strong>{blueprint.subjectProfileVersion}</strong></li>
            <li><span>ملف الوثيقة</span><strong>{blueprint.documentProfileVersion}</strong></li>
            <li><span>الشريحة الصفية</span><strong>{blueprint.gradeBandVersion}</strong></li>
          </ul>
        </div>
      </div>

      <p className="assessment-style-note">{blueprint.pageCoveragePolicy.noteAr}</p>
    </section>
  );
}
