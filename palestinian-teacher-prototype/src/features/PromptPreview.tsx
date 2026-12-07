import { useState } from "react";
import { lesson01BlueprintFixtures } from "../assessment-style/index.ts";
import {
  grade8ScienceCompiledPrompts,
  grade8ScienceMonthlyExamDryRun,
  grade8SciencePromptInputs,
  grade8ScienceTokenEfficiencyReport,
  grade8WorksheetLiveRouteDryRun,
  promptCompilerVersion,
  qualityValidatorVersion,
  type StylePromptFixtureKey,
} from "../assessment-generation/index.ts";
import "../assessment-generation/prompt-preview.css";

const fixtureLabels: Record<StylePromptFixtureKey, string> = {
  worksheet: "ورقة عمل",
  monthly_exam: "اختبار شهري",
  formal_exam: "امتحان رسمي",
};
const fixtureOrder: StylePromptFixtureKey[] = ["worksheet", "monthly_exam", "formal_exam"];

function json(value: unknown): string {
  return JSON.stringify(value, null, 2);
}

function Detail({ title, value, open = false }: { title: string; value: unknown; open?: boolean }) {
  return (
    <details className="prompt-preview-details" open={open}>
      <summary>{title}</summary>
      <pre>{json(value)}</pre>
    </details>
  );
}

/** Dev-only inspection route. It reads offline fixtures only and never touches live generation. */
export function PromptPreview() {
  const [fixtureKey, setFixtureKey] = useState<StylePromptFixtureKey>("worksheet");
  const compiled = grade8ScienceCompiledPrompts[fixtureKey];
  const input = grade8SciencePromptInputs[fixtureKey];
  const blueprint = lesson01BlueprintFixtures[fixtureKey];
  const size = compiled.estimatedPromptSize;
  const live = grade8WorksheetLiveRouteDryRun;
  const liveSize = live.estimatedPromptSize;
  const monthly = grade8ScienceMonthlyExamDryRun;

  return (
    <main className="prompt-preview-screen" dir="rtl" lang="ar">
      <header className="prompt-preview-header">
        <div>
          <h1>معاينة محرّر طلب التقييم</h1>
          <p>
            فحص محلي بدون توليد: الطلب الحقيقي لمسار ورقة عمل الصف الثامن، المخطط المحلول،
            الطلب المجمّع، مخطط الاستجابة، الإصدارات، وحجم الطلب المقدَّر. لا توجد هنا مفاتيح أو بيانات اعتماد لمزوّد.
          </p>
        </div>
        <div className="prompt-preview-badges">
          <span className="prompt-preview-badge">LIVE-ROUTE DRY RUN</span>
          <span className="prompt-preview-badge">PROVIDER NOT CALLED</span>
          <span className="prompt-preview-badge">بدون مكالمات مزوّد</span>
        </div>
      </header>

      <section className="prompt-preview-grid" aria-label="فحص الاختبار الشهري بدون إنشاء">
        <div className="prompt-preview-card"><span>نوع الاختبار</span><strong>{monthly.monthlyIdentityAr}</strong></div>
        <div className="prompt-preview-card"><span>الحالة</span><strong dir="ltr">{monthly.status}</strong></div>
        <div className="prompt-preview-card"><span>إصدار المخطط</span><strong dir="ltr">{monthly.blueprintVersion}</strong></div>
        <div className="prompt-preview-card"><span>إصدار المحرّر</span><strong dir="ltr">{monthly.compilerVersion}</strong></div>
        <div className="prompt-preview-card"><span>إصدار المدقق</span><strong dir="ltr">{monthly.qualityValidatorVersion}</strong></div>
        <div className="prompt-preview-card"><span>حالة المخطط الصارم</span><strong dir="ltr">{monthly.strictSchemaStatus}</strong></div>
        <div className="prompt-preview-card"><span>حالة المطابقة</span><strong dir="ltr">{monthly.responseSchemaStatus}</strong></div>
        <div className="prompt-preview-card"><span>حالة المادة المصورة</span><strong dir="ltr">{monthly.visualStatus}</strong></div>
        <div className="prompt-preview-card"><span>الرموز المقدَّرة للطلب</span><strong>{monthly.compiledPrompt.estimatedTokens.toLocaleString("en-US")}</strong></div>
        <div className="prompt-preview-card"><span>أحرف الطلب</span><strong>{monthly.compiledPrompt.characters.toLocaleString("en-US")}</strong></div>
        <div className="prompt-preview-card"><span>حد الإخراج المحسوب</span><strong>{monthly.outputBudget.outputLimit.toLocaleString("en-US")}</strong></div>
        <div className="prompt-preview-card"><span>العلامات</span><strong>{monthly.reconciliation.totalMarks}</strong></div>
        <div className="prompt-preview-card"><span>الطلبات الخارجية</span><strong>{monthly.providerCalls + monthly.lunaCalls + monthly.terraCalls}</strong></div>
        <div className="prompt-preview-card"><span>الحجوزات</span><strong>{monthly.budgetReservations}</strong></div>
        <div className="prompt-preview-card"><span>الحفظ</span><strong>{monthly.persistence}</strong></div>
      </section>

      <Detail title="طلب المعلم — اختبار شهري" value={monthly.teacherRequest} open />
      <Detail title="حقول نموذج المعلم" value={monthly.teacherForm} />
      <Detail title="مخطط الاختبار الشهري المحلول" value={monthly.blueprint} />
      <Detail title="توفيق العلامات" value={monthly.reconciliation} />
      <Detail title="فحوص العرض" value={monthly.renderChecks} />
      <Detail title="نقاط التوقف قبل الإنشاء" value={{ stoppedBefore: monthly.stoppedBefore, blockers: monthly.blockers, diagnosticWarnings: monthly.diagnosticWarnings }} />

      <section className="prompt-preview-grid" aria-label="تشخيص المسار الحقيقي">
        <div className="prompt-preview-card"><span>الحالة</span><strong dir="ltr">{live.status}</strong></div>
        <div className="prompt-preview-card"><span>نوع المستند</span><strong dir="ltr">{live.documentType}</strong></div>
        <div className="prompt-preview-card"><span>الدرس</span><strong dir="ltr">{live.lessonId ?? "—"}</strong></div>
        <div className="prompt-preview-card"><span>حالة GroundingPack</span><strong dir="ltr">{live.groundingPackStatus}</strong></div>
        <div className="prompt-preview-card"><span>إصدار المحرّر</span><strong dir="ltr">{live.promptCompilerVersion ?? promptCompilerVersion}</strong></div>
        <div className="prompt-preview-card"><span>إصدار المدقق</span><strong dir="ltr">{live.qualityValidatorVersion ?? qualityValidatorVersion}</strong></div>
        <div className="prompt-preview-card"><span>إصدار استجابة Luna</span><strong dir="ltr">{live.responseSchemaVersion}</strong></div>
        <div className="prompt-preview-card"><span>مكالمات المزوّد</span><strong>{live.modelCalls}</strong></div>
        {liveSize && <>
          <div className="prompt-preview-card"><span>الرموز المقدَّرة</span><strong>{liveSize.estimatedTokens.toLocaleString("en-US")}</strong></div>
          <div className="prompt-preview-card"><span>الأحرف</span><strong>{liveSize.characters.toLocaleString("en-US")}</strong></div>
          <div className="prompt-preview-card"><span>مساهمة الأساس المعرفي</span><strong>{liveSize.groundingCharacters.toLocaleString("en-US")}</strong></div>
          <div className="prompt-preview-card"><span>مساهمة التعليمات</span><strong>{liveSize.instructionCharacters.toLocaleString("en-US")}</strong></div>
        </>}
      </section>

      <Detail title="طلب المعلم الفعلي (LIVE-ROUTE DRY RUN)" value={live.teacherRequest} open />
      <Detail title="اختيارات المعلم وتضارب عناصر التحكم القديمة" value={live.teacherSelection} />
      <Detail title="طلب التوليد المضبوط الذي سيُرسل لاحقاً" value={live.request} open />
      <Detail title="مخطط ورقة العمل المحلول (AssessmentBlueprint)" value={live.blueprint} />
      <Detail title="الإصدارات المرجعية" value={live.styleVersions} />
      <Detail title="معاينة الطلب المجمّع (بدون بيانات اعتماد)" value={live.compiledPromptPreview} />
      <Detail title="نقاط التوقف قبل الحجز والتوليد والحفظ" value={{ stoppedBefore: live.stoppedBefore, blockers: live.blockers, modelCalls: live.modelCalls }} />
      <Detail title="تفصيل الحجم والتكرار للمسار الحقيقي" value={liveSize} />
      <Detail title="مساهمة الطبقة المعرفية (GroundingPack)" value={live.groundingPack} />

      <div className="prompt-preview-toolbar" role="group" aria-label="نوع الوثيقة">
        {fixtureOrder.map((key) => (
          <button key={key} type="button" aria-pressed={fixtureKey === key} onClick={() => setFixtureKey(key)}>
            {fixtureLabels[key]}
          </button>
        ))}
        <a href="/dev/assessment-preview">معاينة المستندات</a>
      </div>

      <section className="prompt-preview-grid" aria-label="ملخص الطلب">
        <div className="prompt-preview-card"><span>إصدار المحرّر</span><strong dir="ltr">{promptCompilerVersion}</strong></div>
        <div className="prompt-preview-card"><span>إصدار المدقق</span><strong dir="ltr">{qualityValidatorVersion}</strong></div>
        <div className="prompt-preview-card"><span>الحجم المقدَّر</span><strong>{size.estimatedTokens} رمزاً</strong></div>
        <div className="prompt-preview-card"><span>عدد الأحرف</span><strong>{size.characters.toLocaleString("en-US")}</strong></div>
      </section>

      <Detail title="مدخل محرّر القالب (بدون بيانات اعتماد)" value={input} />
      <Detail title="مخطط القالب المحلول (AssessmentBlueprint)" value={blueprint} />
      <Detail title="تعليمات نظام القالب" value={compiled.systemInstructions} />
      <Detail title="تعليمات التوليد المنظّمة للقالب" value={compiled.generationInstructions} />
      <Detail title="سياق الأساس المعرفي للقالب (GroundingPack)" value={compiled.groundingContext} />
      <Detail title="مخطط استجابة القالب الصارم (responseSchema)" value={compiled.responseSchema} />
      <Detail title="تفصيل حجم القالب والتكرار" value={size} />
      <Detail title="تقرير كفاءة الرموز المحلي للقوالب الثلاثة" value={grade8ScienceTokenEfficiencyReport} />

      <p className="prompt-preview-note">
        التقدير المحلي يقسّم عدد الأحرف على أربعة؛ لا يوجد طلب إلى خدمة عدّ رموز أو أي مزوّد.
        مراجع الأدلة داخلية للتحقق فقط، ولا تظهر في نسخة الطالب أو المعلم القابلة للطباعة.
      </p>
    </main>
  );
}
