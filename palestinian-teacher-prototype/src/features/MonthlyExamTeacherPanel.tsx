import { useMemo, useState } from "react";
import { grade8ScienceMonthlyExamDryRun, grade8ScienceMonthlyExamRequest, verifyMonthlyExamOffline } from "../assessment-generation/monthly-exam-dry-run.ts";
import { grade8ScienceMonthlyExamResponse, lesson01GroundingPack } from "../assessment-generation/index.ts";
import { buildMonthlyExamDocument } from "../document-engine/monthly-exam-document.ts";
import { demoAssessmentProfile } from "../document-engine/fixtures.ts";
import { renderAssessmentDocument } from "../document-engine/renderer.ts";
import { arabicDigits } from "../document-engine/marks.ts";
import "../document-engine/assessment.css";
import "./monthly-exam-panel.css";

function Field({ title, value }: { title: string; value: string | number }) {
  return <div className="monthly-field"><span>{title}</span><strong dir="ltr">{value}</strong></div>;
}

function Status({ ok, label }: { ok: boolean; label: string }) {
  return <span className={`monthly-status ${ok ? "monthly-status--ok" : "monthly-status--fail"}`}>{label}: {ok ? "مطابق" : "غير مطابق"}</span>;
}

export function MonthlyExamTeacherPanel({ lessonId, unitLabel, schoolName }: {
  lessonId: string;
  unitLabel?: string;
  schoolName?: string;
}) {
  const [marks, setMarks] = useState(20);
  const [duration, setDuration] = useState(35);
  const [difficulty, setDifficulty] = useState("متوازن");
  const [attempt, setAttempt] = useState(0);

  const request = useMemo(() => ({
    ...grade8ScienceMonthlyExamRequest,
    selection: {
      ...grade8ScienceMonthlyExamRequest.selection,
      lessonId,
      ...(unitLabel ? { unitId: unitLabel } : {}),
    },
    config: {
      ...grade8ScienceMonthlyExamRequest.config,
      target: marks,
      duration,
      difficulty,
      lessonIds: [lessonId],
    },
    ...(schoolName ? { schoolName } : {}),
  }), [lessonId, unitLabel, schoolName, marks, duration, difficulty]);

  const report = useMemo(() => attempt === 0 && marks === 20 && duration === 35 && difficulty === "متوازن"
    ? grade8ScienceMonthlyExamDryRun
    : verifyMonthlyExamOffline({ request }), [attempt, marks, duration, difficulty, request]);

  const profile = useMemo(() => ({
    ...demoAssessmentProfile,
    ...(schoolName ? { schoolName } : {}),
  }), [schoolName]);
  const document = useMemo(() => buildMonthlyExamDocument({
    response: grade8ScienceMonthlyExamResponse,
    groundingPack: lesson01GroundingPack,
    profile,
    unitLabel,
  }), [profile, unitLabel]);
  const studentHtml = useMemo(() => renderAssessmentDocument(document, "STUDENT", profile), [document, profile]);
  const teacherHtml = useMemo(() => renderAssessmentDocument(document, "TEACHER", profile), [document, profile]);
  const equation = report.reconciliation.sections.map((section) => arabicDigits(section.marks)).join(" + ");

  return (
    <main className="monthly-exam-screen" dir="rtl" lang="ar">
      <header className="monthly-exam-header screen-only">
        <div>
          <h1>اختبار شهري</h1>
          <p className="muted">فحص محلي للمستند قبل أي إنشاء. لا توجد عملية خارجية ولا حفظ.</p>
        </div>
        <span className="monthly-badge">فحص محلي — بدون إنشاء</span>
      </header>

      <section className="panel monthly-form screen-only">
        <h2>إعداد الاختبار</h2>
        <div className="monthly-form-grid">
          <label>
            نوع الاختبار
            <input value="شهري" readOnly aria-label="نوع الاختبار: شهري" />
          </label>
          <label>
            العلامة
            <input type="number" min="1" max="200" value={marks} aria-label="العلامة"
              onChange={(event) => setMarks(Math.max(1, Math.min(200, Number(event.target.value))))} />
          </label>
          <label>
            الزمن
            <input type="number" min="5" max="180" value={duration} aria-label="الزمن"
              onChange={(event) => setDuration(Math.max(5, Math.min(180, Number(event.target.value))))} />
          </label>
          <label>
            الصعوبة
            <select value={difficulty} aria-label="الصعوبة" onChange={(event) => setDifficulty(event.target.value)}>
              {["سهل", "متوازن", "متقدم"].map((value) => <option key={value}>{value}</option>)}
            </select>
          </label>
          <label>
            الوحدة / الدرس
            <input value={`${unitLabel ?? "الوحدة الأولى"} / ${lessonId}`} readOnly aria-label="الوحدة / الدرس" />
          </label>
        </div>
        <button className="primary" type="button" onClick={() => setAttempt((value) => value + 1)}>
          عرض الفحص المحلي
        </button>
      </section>

      <section className="monthly-report screen-only" aria-label="تقرير الفحص المحلي">
        <div className="monthly-report-grid">
          <Field title="الحالة" value={report.status} />
          <Field title="اختبار شهري" value={report.monthlyIdentityAr} />
          <Field title="المدة المحلولة" value={`${arabicDigits(report.blueprint.suggestedDuration)} دقيقة`} />
          <Field title="الرموز المقدَّرة للطلب" value={report.compiledPrompt.estimatedTokens} />
          <Field title="أحرف الطلب" value={report.compiledPrompt.characters} />
          <Field title="حد الإخراج المحسوب" value={report.outputBudget.outputLimit} />
          <Field title="الإخراج المقدَّر" value={report.outputBudget.computedTokens} />
          <Field title="المخطط الصارم" value={report.strictSchemaStatus} />
          <Field title="مطابقة الاستجابة" value={report.responseSchemaStatus} />
          <Field title="المادة المصورة" value={report.visualStatus} />
          <Field title="الطلبات الخارجية" value={report.providerCalls + report.lunaCalls + report.terraCalls} />
          <Field title="الحجوزات" value={report.budgetReservations} />
          <Field title="الحفظ" value={report.persistence} />
        </div>
        <p className="monthly-equation"><strong>توفيق العلامات:</strong> {equation} = {arabicDigits(report.reconciliation.totalMarks)}</p>
        <div className="monthly-status-row">
          {Object.entries(report.renderChecks).map(([key, ok]) => (
            <Status key={key} ok={ok} label={key} />
          ))}
        </div>
        {report.blockers.length > 0 && (
          <div className="warning" role="alert">
            {report.blockers.map((blocker) => <p key={blocker}>{blocker}</p>)}
          </div>
        )}
        <details className="panel">
          <summary>نقاط التوقف قبل الإنشاء</summary>
          <ul>{report.stoppedBefore.map((step) => <li key={step}>{step}</li>)}</ul>
        </details>
      </section>

      <section className="monthly-previews">
        <details className="panel" open>
          <summary className="screen-only">نسخة الطالب</summary>
          <div className="monthly-preview-sheet" dangerouslySetInnerHTML={{ __html: studentHtml }} />
        </details>
        <details className="panel">
          <summary className="screen-only">نسخة المعلم</summary>
          <div className="monthly-preview-sheet" dangerouslySetInnerHTML={{ __html: teacherHtml }} />
        </details>
      </section>
      <div className="monthly-print-actions screen-only">
        <button className="primary" type="button" onClick={() => window.print()}>طباعة المعاينة الحالية</button>
        <p className="print-guidance">
          للحصول على نسخة نظيفة، ألغِ خيار «Headers and footers» (الترويسة والتذييل) في نافذة الطباعة أو احفظ PDF من هناك.
        </p>
      </div>
    </main>
  );
}
