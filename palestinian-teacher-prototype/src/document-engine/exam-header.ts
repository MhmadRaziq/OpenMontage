import { arabicDigits } from "./marks.ts";
import type {
  AssessmentHeader,
  AssessmentTeacherProfile,
  AssessmentTemplate,
} from "./types.ts";

/** Local, transparent emblem sourced from official Palestinian material. */
export const PALESTINIAN_EMBLEM_SRC = "/assets/exam/palestinian-emblem.png";
const EMBLEM_ALT = "الشعار الفلسطيني";
const STATE_LINE = "دولـــــــــة فلســــــــــــطين";
const MINISTRY_LINE = "وزارة التربية و التعليم العالي";

export type HeaderAuthorityMode = "school" | "authorized_official";

function escapeHtml(value: string | number | undefined | null): string {
  return String(value ?? "").replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;",
  })[character]!);
}

function field(label: string, value: string | undefined, fallback = "______________"): string {
  return `<div class="assessment-field"><strong>${escapeHtml(label)}:</strong> ${escapeHtml(value || fallback)}</div>`;
}

function gradeInParentheses(value: string | undefined): string {
  const grade = value?.replace(/^الصف\s+/u, "").trim();
  return grade || "__________";
}

/**
 * Canonical FormalExamHeader renderer for the final exam document and the
 * builder preview. Worksheet headers intentionally use a separate, lighter
 * renderer and never receive this emblem.
 *
 * The table mirrors the official 2026 school exam letterhead supplied by the
 * teacher: state/ministry/directorate/school on one side, the Palestinian
 * emblem in the centre, and subject/grade/date/duration on the other side.
 */
export function renderFormalExamHeaderHtml({
  header,
  profile,
  total,
  template = "monthly_exam",
  headerAuthorityMode = "school",
}: {
  header: AssessmentHeader;
  profile: AssessmentTeacherProfile;
  total: number;
  template?: AssessmentTemplate;
  headerAuthorityMode?: HeaderAuthorityMode;
}): string {
  if (headerAuthorityMode !== "school") {
    throw new Error("Only school-generated exam headers are currently supported.");
  }
  const isMonthly = template === "monthly_exam";
  const emblem = header.showEmblem === false
    ? ""
    : `<img class="assessment-exam-crest" src="${PALESTINIAN_EMBLEM_SRC}" alt="${EMBLEM_ALT}" width="56" height="76" data-emblem="palestinian-state">`;
  const directorate = profile.directorateName
    ?.replace(/^مديرية التربية والتعليم\s*(?:\/|:)?\s*/u, "")
    .trim();
  const title = header.title ?? header.examTypeLabel ?? (isMonthly ? "اختبار شهري" : "امتحان رسمي");
  const subtitle = header.title && header.examTypeLabel && header.title !== header.examTypeLabel
    ? `<p class="assessment-system-exam-type">${escapeHtml(header.examTypeLabel)}</p>`
    : "";
  const day = header.day ? field("اليوم", header.day) : "";
  const semester = header.semester ? field("الفصل الدراسي", header.semester) : "";
  const academicYear = header.academicYear || profile.academicYear;
  const academic = academicYear ? field("العام الدراسي", academicYear) : "";
  const meta = day || semester || academic
    ? `<div class="assessment-exam-meta">${day}${semester}${academic}</div>`
    : "";
  return `<header class="assessment-header assessment-header--exam" dir="rtl" lang="ar" data-exam-origin="school-generated" data-exam-letterhead="2026">
    <table class="assessment-exam-grid" role="presentation" aria-label="ترويسة الاختبار">
      <colgroup><col class="assessment-exam-col assessment-exam-col--identity"><col class="assessment-exam-col assessment-exam-col--crest"><col class="assessment-exam-col assessment-exam-col--details"></colgroup>
      <tbody>
        <tr>
          <td class="assessment-exam-cell assessment-exam-cell--right assessment-exam-state">${STATE_LINE}</td>
          <td rowspan="4" class="assessment-exam-cell assessment-exam-cell--center assessment-exam-cell--crest">${emblem}</td>
          <td class="assessment-exam-cell assessment-exam-cell--left">${field("المبحث", header.subject)}</td>
        </tr>
        <tr>
          <td class="assessment-exam-cell assessment-exam-cell--right">${MINISTRY_LINE}</td>
          <td class="assessment-exam-cell assessment-exam-cell--left">${field("الصف", gradeInParentheses(header.grade), "__________")}</td>
        </tr>
        <tr>
          <td class="assessment-exam-cell assessment-exam-cell--right">${field("مديرية التربية والتعليم", directorate, "____________")}</td>
          <td class="assessment-exam-cell assessment-exam-cell--left">${field("التاريخ", header.date, "____ / ____ / ٢٠٢٦")}</td>
        </tr>
        <tr>
          <td class="assessment-exam-cell assessment-exam-cell--right">${field("مدرسة", profile.schoolName, "____________________")}</td>
          <td class="assessment-exam-cell assessment-exam-cell--left">${field("المدة الزمنية", header.duration, "__________")}</td>
        </tr>
      </tbody>
    </table>
    <div class="assessment-exam-title-row">
      <h1>${escapeHtml(title)}</h1>
      <span class="assessment-exam-total"><strong>العلامة الكلية:</strong> ${arabicDigits(total)}</span>
      ${subtitle}
    </div>
    ${meta}
    <div class="assessment-student-row">
      <span>اسم الطالب: ______________________</span>
      <span><strong>الشعبة:</strong> ${escapeHtml(header.section || "________")}</span>
    </div>
  </header>`;
}
