import { useMemo, useState } from "react";
import "../document-engine/assessment.css";
import { AssessmentBlueprintPreview } from "./AssessmentBlueprintPreview.tsx";
import { assessmentFixtures, demoAssessmentProfile } from "../document-engine/fixtures.ts";
import { persistedV21WorksheetDocument } from "../document-engine/persisted-v21-preview.ts";
import { renderAssessmentDocument } from "../document-engine/renderer.ts";
import type { AssessmentTemplate, RenderMode } from "../document-engine/types.ts";

const templateLabels: Record<AssessmentTemplate, string> = {
  worksheet: "ورقة عمل",
  monthly_exam: "امتحان شهري",
  formal_exam: "امتحان رسمي",
};
const modeLabels: Record<RenderMode, string> = {
  STUDENT: "نسخة الطالب",
  TEACHER: "نسخة المعلم",
};
type PreviewSource = "current" | "improved";
const sourceLabels: Record<PreviewSource, string> = {
  current: "الإخراج الحالي",
  improved: "الأرشيف المحفوظ v2.1",
};

export function AssessmentPreview() {
  const [template, setTemplate] = useState<AssessmentTemplate>("worksheet");
  const [mode, setMode] = useState<RenderMode>("STUDENT");
  const [source, setSource] = useState<PreviewSource>("improved");
  const html = useMemo(() => source === "improved"
    ? renderAssessmentDocument(persistedV21WorksheetDocument, mode, demoAssessmentProfile)
    : renderAssessmentDocument(assessmentFixtures[template], mode, demoAssessmentProfile), [source, template, mode]);
  return (
    <div className="assessment-preview-screen">
      <AssessmentBlueprintPreview />
      <div className="assessment-preview-toolbar screen-only">
        <h1>معاينة مستندات التقييم</h1>
        <div className="assessment-preview-controls" role="group" aria-label="مصدر المستند">
          {(Object.keys(sourceLabels) as PreviewSource[]).map((key) => (
            <button key={key} type="button" aria-pressed={source === key} onClick={() => setSource(key)}>
              {sourceLabels[key]}
            </button>
          ))}
        </div>
        <div className="assessment-preview-controls" role="group" aria-label="نوع المستند">
          {(Object.keys(templateLabels) as AssessmentTemplate[]).map((key) => (
            <button
              key={key}
              type="button"
              aria-pressed={source === "current" && template === key}
              disabled={source === "improved"}
              onClick={() => setTemplate(key)}
            >
              {templateLabels[key]}
            </button>
          ))}
        </div>
        <div className="assessment-preview-controls" role="group" aria-label="نسخة المستند">
          {(Object.keys(modeLabels) as RenderMode[]).map((key) => (
            <button key={key} type="button" aria-pressed={mode === key} onClick={() => setMode(key)}>
              {modeLabels[key]}
            </button>
          ))}
        </div>
        <button className="assessment-print" type="button" onClick={() => window.print()}>طباعة</button>
        <p className="assessment-print-note">
          ترويسة المتصفح وتذييله خارج صفحة الويب ولا يمكن إزالتهما بـ CSS؛ للحصول على نسخة نظيفة، ألغِ خيار «الترويسة والتذييل» في نافذة الطباعة أو احفظ PDF من هناك.
        </p>
      </div>
      <div dangerouslySetInnerHTML={{ __html: html }} />
    </div>
  );
}
