import { arabicDigits } from "./marks.ts";
import type {
  AssessmentHeader,
  AssessmentTeacherProfile,
  AssessmentTemplate,
} from "./types.ts";

/** Local, transparent emblem sourced from official Palestinian material. */
export const PALESTINIAN_EMBLEM_SRC = "/assets/exam/palestinian-emblem.png";
const EMBLEM_ALT = "الشعار الفلسطيني";

export type HeaderAuthorityMode = "school" | "authorized_official";

function escapeHtml(value: string | number | undefined | null): string {
  return String(value ?? "").replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;",
  })[character]!);
}

function field(label: string, value: string | undefined, fallback = "______________"): string {
  return `<div class="assessment-field"><strong>${escapeHtml(label)}:</strong> ${escapeHtml(value || fallback)}</div>`;
}

/**
 * Canonical FormalExamHeader renderer for the final exam document and the
 * builder preview. Worksheet headers intentionally use a separate, lighter
 * renderer and never receive this emblem.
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
  const emblem = header.showEmblem===false?"":`<img class="assessment-exam-crest" src="${PALESTINIAN_EMBLEM_SRC}" alt="${EMBLEM_ALT}" width="56" height="76" data-emblem="palestinian-state">`;
  const directorate = profile.directorateName?.replace(/^مديرية التربية والتعليم\s*(?:\/|:)?\s*/u, "");
  const rightCell = `<section class="assessment-exam-cell assessment-exam-cell--right">
        ${field("اسم المدرسة", profile.schoolName)}
        ${field("مديرية التربية والتعليم", directorate)}
        ${field("الصف", header.grade)}
      </section>`;
  const centerCell = `<section class="assessment-exam-cell assessment-exam-cell--center">
        ${emblem}
        <h1>${escapeHtml(header.title??header.examTypeLabel??"امتحان")}</h1>
        ${header.title?`<p class="assessment-system-exam-type">${escapeHtml(header.examTypeLabel)}</p>`:""}
        ${field("المبحث", header.subject)}
        ${field("الفصل الدراسي", header.semester)}
        ${field("العام الدراسي", header.academicYear || profile.academicYear)}
      </section>`;
  const leftCell = isMonthly
    ? `<section class="assessment-exam-cell assessment-exam-cell--left">
        ${field("اليوم", header.day, "__________")}
        ${field("التاريخ", header.date, "__________")}
        ${field("الزمن", header.duration)}
        ${field("العلامة", arabicDigits(total), "____")}
      </section>`
    : `<section class="assessment-exam-cell assessment-exam-cell--left">
        ${field("اليوم", header.day, "__________")}
        ${field("التاريخ", header.date, "__________")}
        ${field("مدة الامتحان", header.duration)}
        ${field("العلامة الكلية", arabicDigits(total), "____")}
      </section>`;
  const scopeRow = isMonthly && (header.unit || header.lesson)
    ? `<div class="assessment-exam-scope">${header.unit ? `<span>الوحدة: ${escapeHtml(header.unit)}</span>` : ""}${header.lesson ? `<span>الدرس: ${escapeHtml(header.lesson)}</span>` : ""}</div>`
    : "";
  const studentRow = isMonthly
    ? `<div class="assessment-student-row">
      <span>اسم الطالب: ______________________</span>
      <span><strong>الشعبة:</strong> ${escapeHtml(header.section || "________")}</span>
    </div>`
    : `<div class="assessment-student-row">
      <span>اسم الطالب: ______________________</span>
      <span>الرقم / الشعبة: ${escapeHtml(header.section || "___________________")}</span>
    </div>`;
  return `<header class="assessment-header assessment-header--exam" dir="rtl" lang="ar" data-exam-origin="school-generated">
    <div class="assessment-exam-grid">
      ${rightCell}
      ${centerCell}
      ${leftCell}
    </div>
    ${scopeRow}
    ${studentRow}
  </header>`;
}
