import {displayPrompt,practicalPartTitles} from './presentation.ts';
import { answerSpaceForQuestion } from "./answer-space.ts";
import { questionChoiceLabel, questionFormatOf, questionNeedsSingleOptionColumn, unifiedAnswerSpace, type UnifiedAnswerSpace } from "./question-formatting.ts";
import {
  arabicDigits,
  countDocumentAssessableItems,
  countDocumentMajorQuestions,
  countDocumentQuestions,
  itemMarks,
  partMarks,
  questionCountPhrase,
  questionMarks,
  safeMarks,
  sectionMarks,
  validateAssessmentDocument,
} from "./marks.ts";
import type {
  AssessmentComparison,
  AssessmentDocument,
  AssessmentItem,
  AssessmentPart,
  AssessmentQuestion,
  AssessmentSection,
  AssessmentTeacherProfile,
  QuestionKind,
  RenderMode,
  SourceReference,
} from "./types.ts";
import { renderFormalExamHeaderHtml } from "./exam-header.ts";
import { resolveAssessmentVisualResource } from "./visual-resource.ts";

import { escapeHtml, inlineText } from "./inline-text.ts";

type Lookups = { answers: Map<string, string>; rubrics: Map<string, string> };

function lookupsFor(document: AssessmentDocument): Lookups {
  return {
    answers: new Map((document.answerKey ?? []).map((entry) => [entry.questionId, entry.answer])),
    rubrics: new Map((document.rubric ?? []).map((entry) => [entry.questionId, entry.text])),
  };
}

function answerLines(count = 2, format: UnifiedAnswerSpace["format"] = "short_answer"): string {
  if (format === "algorithm") return `<div class="unified-answer-space unified-answer-space--algorithm" aria-hidden="true">${Array.from({length:count},(_,i)=>`<div class="unified-algorithm-line"><bdi>${arabicDigits(i+1)}.</bdi></div>`).join("")}</div>`;
  return `<div class="unified-answer-space unified-answer-space--${format}" aria-hidden="true">${"<span class=\"unified-answer-line\"></span>".repeat(count)}</div>`;
}

function renderAnswerSpace(plan: UnifiedAnswerSpace): string {
  if (plan.drawingArea) return `<div class="unified-answer-space unified-answer-space--${plan.format}" aria-hidden="true">${plan.labelAr?`<span class="unified-answer-label">${escapeHtml(plan.labelAr)}</span>`:""}</div>`;
  if (plan.format === "algorithm") return `<div class="unified-answer-space unified-answer-space--algorithm" aria-hidden="true">${plan.labelAr?`<span class="unified-answer-label">${escapeHtml(plan.labelAr)}</span>`:""}${Array.from({length:plan.lines},(_,i)=>`<div class="unified-algorithm-line"><bdi>${arabicDigits(i+1)}.</bdi></div>`).join("")}</div>`;
  return `<div class="unified-answer-space unified-answer-space--${plan.format}" aria-hidden="true">${plan.labelAr?`<span class="unified-answer-label">${escapeHtml(plan.labelAr)}</span>`:""}${"<span class=\"unified-answer-line\"></span>".repeat(plan.lines)}</div>`;
}

function normalizePrompt(value: string): string {
  return value.replace(/\u0640/gu, "").replace(/\s+/gu, " ").trim();
}

function field(label: string, value: string | undefined, fallback = "______________"): string {
  return `<div class="assessment-field"><strong>${escapeHtml(label)}:</strong> ${escapeHtml(value || fallback)}</div>`;
}

function renderLogo(profile: AssessmentTeacherProfile): string {
  if (profile.schoolLogo) {
    return `<img class="assessment-school-logo" src="${escapeHtml(profile.schoolLogo)}" alt="شعار المدرسة">`;
  }
  return `<div class="assessment-school-logo assessment-school-logo--empty" aria-hidden="true"></div>`;
}

function renderWorksheetHeader(document: AssessmentDocument, profile: AssessmentTeacherProfile): string {
  const { header } = document;
  const objectives = header.objectives?.length
    ? `<div class="assessment-objectives"><strong>أهداف ورقة العمل:</strong><ul>${header.objectives.map((objective) => `<li>${inlineText(objective)}</li>`).join("")}</ul></div>`
    : "";
  const title = document.metadata.title || "ورقة عمل";
  return `<header class="assessment-header assessment-header--worksheet">
    <div class="assessment-school-identity">
      ${renderLogo(profile)}
      <div>
        <strong>${escapeHtml(profile.schoolName || "اسم المدرسة: ____________________")}</strong>
        ${profile.directorateName ? `<span>${escapeHtml(profile.directorateName)}</span>` : ""}
      </div>
    </div>
    <div class="assessment-worksheet-title"><h1>${escapeHtml(title)}</h1>${header.examTypeLabel ? `<p>${escapeHtml(header.examTypeLabel)}</p>` : ""}</div>
    <div class="assessment-field-grid">
      ${field("المبحث", header.subject)}
      ${field("الصف", header.grade)}
      ${field("الفصل الدراسي", header.semester)}
    </div>
    <div class="assessment-field-grid assessment-field-grid--lesson">
      ${field("الوحدة", header.unit)}
      ${field("الدرس", header.lesson)}
    </div>
    <div class="assessment-student-row">
      <span>اسم الطالب: ______________________</span>
      <span>التاريخ: ______________</span>
    </div>
    ${objectives}
  </header>`;
}

function renderExamHeader(document: AssessmentDocument, profile: AssessmentTeacherProfile, total: number): string {
  return renderFormalExamHeaderHtml({
    header: document.header,
    profile,
    total,
    template: document.template,
  });
}

function monthlyExamInstructionLead(majorCount: number, itemCount: number): string {
  const majorPhrase = majorCount === 1
    ? "سؤالًا رئيسيًا يضم"
    : majorCount === 2
      ? "سؤالين رئيسيين يضمان"
      : "أسئلة رئيسية تضم";
  const itemPhrase = itemCount === 1
    ? "فقرة"
    : itemCount === 2
      ? "فقرتين"
      : itemCount <= 10
        ? "فقرات"
        : "فقرة";
  return `يتكون الاختبار من (${arabicDigits(majorCount)}) ${majorPhrase} (${arabicDigits(itemCount)}) ${itemPhrase}.`;
}

function renderInstructions(document: AssessmentDocument): string {
  const count = countDocumentQuestions(document);
  const lead = document.template === "worksheet"
    ? `تتكون ورقة العمل من (${questionCountPhrase(count)}).`
    : document.template === "monthly_exam"
      ? monthlyExamInstructionLead(countDocumentMajorQuestions(document), countDocumentAssessableItems(document))
      : `يتكون الامتحان من (${questionCountPhrase(count)}).`;
  return `<section class="assessment-instructions" aria-label="ملاحظات الامتحان">
    <strong>ملاحظة:</strong>
    <span>${escapeHtml(lead)}</span>
    <ul>${document.instructions.map((instruction) => `<li>${inlineText(instruction)}</li>`).join("")}</ul>
  </section>`;
}

function renderSources(question: AssessmentQuestion, document: AssessmentDocument, mode: RenderMode): string {
  if (mode !== "TEACHER" || !question.sourceReferenceIds?.length) return "";
  const refs = new Map((document.sourceReferences ?? []).map((ref) => [ref.id, ref]));
  const labels = question.sourceReferenceIds
    .map((id) => refs.get(id))
    .filter((ref): ref is SourceReference => Boolean(ref))
    .map((ref) => `${ref.label}${ref.pageLabel ? `، ${ref.pageLabel}` : ""}`);
  if (!labels.length) return "";
  return `<div class="assessment-sources">المصدر: ${escapeHtml(labels.join("؛ "))}</div>`;
}

function renderOptionList(question: AssessmentQuestion, mode: RenderMode): string {
  const options = question.options ?? [];
  if (!options.length) return "";
  const longOptions=questionNeedsSingleOptionColumn(options);
  return `<ol class="assessment-options unified-question-options${longOptions?" unified-question-options--single-column":""}">${options.map((option,optionIndex) => {
    const correct = mode === "TEACHER" && option === question.answer;
    return `<li class="assessment-option unified-question-option${correct ? " assessment-option--correct unified-question-option--correct" : ""}"><span class="unified-option-label">${questionChoiceLabel(optionIndex)}</span><span class="unified-option-marker" aria-hidden="true">${correct ? "✓" : "○"}</span><bdi class="unified-option-text" dir="auto" data-edit-field="option:${optionIndex}">${inlineText(option)}</bdi></li>`;
  }).join("")}</ol>`;
}

function renderChoicePair(question: AssessmentQuestion, mode: RenderMode): string {
  const trueSelected = mode === "TEACHER" && question.answer === "صحيح";
  const falseSelected = mode === "TEACHER" && question.answer === "خطأ";
  return `<div class="assessment-true-false unified-question-options unified-question-options--boolean">
    <span class="unified-question-option${trueSelected ? " assessment-choice--correct unified-question-option--correct" : ""}"><b class="unified-option-marker" aria-hidden="true">${trueSelected ? "☑" : "□"}</b> صحيح</span>
    <span class="unified-question-option${falseSelected ? " assessment-choice--correct unified-question-option--correct" : ""}"><b class="unified-option-marker" aria-hidden="true">${falseSelected ? "☑" : "□"}</b> خطأ</span>
  </div>`;
}

function renderPairTable(question: AssessmentQuestion, mode: RenderMode): string {
  const pairs = question.pairs ?? [];
  if (!pairs.length) return answerLines(3,"long_answer");
  return `<table class="assessment-table assessment-table--matching">
    <thead><tr><th>من العمود الأول</th><th>اختر من العمود الثاني</th></tr></thead>
    <tbody>${pairs.map((pair) => `<tr><td>${inlineText(pair.right)}</td><td>${mode === "TEACHER" ? inlineText(pair.left) : "........................"}</td></tr>`).join("")}</tbody>
  </table>`;
}

function renderDataTable(question: AssessmentQuestion, mode: RenderMode): string {
  const headers = question.table?.headers ?? [];
  const rows = question.table?.rows ?? [];
  if (!headers.length && !rows.length) return answerLines(3);
  return `<table class="assessment-table assessment-table--data">
    ${headers.length ? `<thead><tr>${headers.map((header) => `<th>${inlineText(header)}</th>`).join("")}</tr></thead>` : ""}
    <tbody>${rows.map((row) => `<tr>${row.map((cell, index) => `<td>${mode === "TEACHER" || index === 0 ? inlineText(cell) : "................"}</td>`).join("")}</tr>`).join("")}</tbody>
  </table>`;
}

function renderBlankComparisonTable(): string {
  return `<table class="assessment-table assessment-table--comparison">
    <thead><tr><th>وجه المقارنة</th><th>الوصف</th></tr></thead>
    <tbody><tr><td>....................</td><td>........................................</td></tr>
    <tr><td>....................</td><td>........................................</td></tr></tbody>
  </table>`;
}

function renderComparisonTable(
  source: { comparison?: AssessmentComparison },
  mode: RenderMode,
): string {
  const comparison = source.comparison;
  const subjects = comparison?.comparisonSubjects ?? [];
  const dimensions = comparison?.comparisonDimensions ?? [];
  if (subjects.length >= 2 && dimensions.length) {
    const sideLabels = ["الطرف الأول", "الطرف الثاني", "الطرف الثالث", "الطرف الرابع"];
    const headers = [
      comparison?.aspectLabel ?? "وجه المقارنة",
      ...subjects.map((_, index) => sideLabels[index] ?? `الطرف ${arabicDigits(index + 1)}`),
    ];
    const subjectCells = `<tr class="assessment-comparison-subjects"><th scope="row">الطرف</th>${subjects
      .map((subject) => `<td>${inlineText(subject)}</td>`)
      .join("")}</tr>`;
    const dimensionRows = dimensions
      .map((dimension) => `<tr>
        <th scope="row">${inlineText(dimension)}</th>
        ${subjects.map(() => "<td>....................</td>").join("")}
      </tr>`)
      .join("");
    return `<table class="assessment-table assessment-table--comparison assessment-table--two-sided">
      <thead><tr>${headers.map((header) => `<th>${inlineText(header)}</th>`).join("")}</tr></thead>
      <tbody>${subjectCells}${dimensionRows}</tbody>
    </table>`;
  }
  const sides = comparison?.sides ?? [];
  const rows = comparison?.rows ?? [];
  if (sides.length < 2 || !rows.length) return renderBlankComparisonTable();
  const headers = [comparison?.aspectLabel ?? "وجه المقارنة", ...sides];
  return `<table class="assessment-table assessment-table--comparison assessment-table--two-sided">
    <thead><tr>${headers.map((header) => `<th>${inlineText(header)}</th>`).join("")}</tr></thead>
    <tbody>${rows.map((row) => `<tr>
      <th scope="row">${inlineText(row.aspect)}</th>
      ${sides.map((_, index) => `<td>${mode === "TEACHER" ? inlineText(row.values?.[index] ?? "—") : "...................."}</td>`).join("")}
    </tr>`).join("")}</tbody>
  </table>`;
}

function renderAdaptiveAnswerSpace(question: AssessmentQuestion, mode: RenderMode): string {
  const plan = answerSpaceForQuestion(question);
  switch (plan.style) {
    case "short_line": case "two_lines": case "long_lines": case "algorithm": case "flowchart_area": return renderAnswerSpace(plan);
    case "working": return renderAnswerSpace(plan);
    case "comparison_table": return question.table?.headers?.length || question.table?.rows?.length
      ? renderDataTable(question, mode)
      : renderComparisonTable(question, mode);
    case "diagram_area": {
      const figure = question.visualRef
        ? ""
        : question.image
          ? `<figure class="assessment-figure">${question.image.src
            ? `<img src="${escapeHtml(question.image.src)}" alt="${escapeHtml(question.image.alt ?? "رسم توضيحي")}">`
            : `<div class="assessment-image-placeholder" aria-label="مساحة رسم من المصدر">مساحة رسم من المصدر</div>`}
            <figcaption>${inlineText(question.image.caption ?? "")}</figcaption></figure>`
          : "";
      return `${figure}${renderAnswerSpace({...plan,format:"flowchart",drawingArea:true})}`;
    }
    case "options": return "";
    default: return renderAnswerSpace(plan);
  }
}

function renderKindBody(question: AssessmentQuestion, mode: RenderMode): string {
  const kind: QuestionKind = question.kind;
  if (kind === "mcq") return renderOptionList(question, mode);
  if (kind === "true_false") return renderChoicePair(question, mode);
  if (kind === "matching") return renderPairTable(question, mode);
  return renderAdaptiveAnswerSpace(question, mode);
}

function renderItem(
  item: AssessmentItem,
  index: number,
  mode: RenderMode,
  options: { suppressPrompt?: boolean } = {},
): string {
  const marks = safeMarks(() => itemMarks(item));
  const body = item.options?.length
    ? `<span class="assessment-inline-options">${item.options.map((option) => inlineText(option)).join(" / ")}</span>`
    : item.kind === "comparison"
      ? renderComparisonTable(item, mode)
      : renderAdaptiveAnswerSpace({id:item.id,kind:item.kind??"short_answer",prompt:item.prompt,options:item.options},mode);
  const expected = mode === "TEACHER"
    ? `<span class="assessment-teacher-answer">الإجابة: <span data-edit-field="answer">${inlineText(item.answer)}</span></span>`
    : "";
  const prompt = options.suppressPrompt
    ? ""
    : `<span class="assessment-item-prompt" data-edit-field="prompt">${inlineText(item.prompt)}</span>`;
  return `<div class="assessment-item" data-item-id="${escapeHtml(item.id)}" data-kind="${escapeHtml(item.kind ?? "short_answer")}">
    <span class="assessment-item-label">${escapeHtml(item.label ?? `${arabicDigits(index + 1)})`)}</span>
    ${prompt}
    <span class="assessment-item-marks">${marks ? `(${escapeHtml(marks)})` : ""}</span>
    ${body}${expected}
  </div>`;
}

function renderPart(part: AssessmentPart, index: number, mode: RenderMode, practical=false): string {
  const marks = safeMarks(() => partMarks(part));
  const expected = mode === "TEACHER"
    ? `<div class="assessment-teacher-answer">الإجابة المتوقعة: <span data-edit-field="answer">${inlineText(part.answer)}</span></div>
       <div class="assessment-teacher-rubric">سلم التصحيح: <span data-edit-field="rubric">${inlineText(part.rubric)}</span></div>`
    : "";
  const practicalFormat=practical?(index===1?"algorithm":index===2?"flowchart":"short_answer"):undefined;
  const partSpace=mode==="STUDENT"&&!(part.items?.length)?renderAnswerSpace(unifiedAnswerSpace({questionType:practicalFormat??"short_answer",prompt:part.prompt??""})):"";
  return `<div class="assessment-part" data-part-id="${escapeHtml(part.id)}">
    <div class="assessment-part-header"><strong>${escapeHtml(part.label ?? `${arabicDigits(index + 1)}`)}${practical?` ${practicalPartTitles[index]??""}`:""}</strong>${marks ? `<span>(${escapeHtml(marks)})</span>` : ""}</div>
    <p class="assessment-part-prompt" data-edit-field="prompt">${inlineText(displayPrompt(part.prompt??"",part.label,part.marks))}</p>
    ${(part.items ?? []).map((item, itemIndex) => renderItem(item, itemIndex, mode)).join("")}
    ${partSpace}
    ${expected}
  </div>`;
}

function answerFor(question: AssessmentQuestion, lookups: Lookups): string | undefined {
  return lookups.answers.get(question.id) ?? question.answer;
}

function rubricFor(question: AssessmentQuestion, lookups: Lookups): string | undefined {
  return lookups.rubrics.get(question.id) ?? question.rubric;
}

function renderGroundedVisual(resource: NonNullable<AssessmentQuestion["visualResource"]>): string {
  if (resource.status === "asset" && resource.asset) {
    const caption = resource.asset.caption ?? resource.description ?? "";
    return `<figure class="assessment-figure assessment-figure--grounded assessment-figure--asset">
      <img class="assessment-grounded-image" src="${escapeHtml(resource.asset.src)}" alt="${escapeHtml(resource.asset.alt ?? "رسم توضيحي")}">
      ${caption ? `<figcaption>${inlineText(caption)}</figcaption>` : ""}
    </figure>`;
  }
  if (resource.status === "description_only") {
    const description = resource.description || "السؤال مرتبط بمادة مصدرية موصوفة نصيًا.";
    return `<div class="assessment-figure assessment-figure--grounded assessment-figure--source-text">
      <div class="assessment-visual-source-task">
        <span class="assessment-visual-source-label">مهمة من المادة المصدرية</span>
        <p>${inlineText(description)}</p>
      </div>
    </div>`;
  }
  return "";
}

function renderQuestion(
  question: AssessmentQuestion,
  index: number,
  document: AssessmentDocument,
  mode: RenderMode,
  lookups: Lookups,
  suppressHeader=false,
  practicalOrdinal?:number,
): string {
  const marks = safeMarks(() => questionMarks(question));
  const expected = mode === "TEACHER"
    ? `${answerFor(question, lookups) ? `<div class="assessment-teacher-answer">الإجابة المتوقعة: <span data-edit-field="answer">${inlineText(answerFor(question, lookups))}</span></div>` : ""}
       ${rubricFor(question, lookups) ? `<div class="assessment-teacher-rubric">سلم التصحيح: <span data-edit-field="rubric">${inlineText(rubricFor(question, lookups))}</span></div>` : ""}`
    : "";
  const visualResource = question.visualResource ?? resolveAssessmentVisualResource(question);
  const canRenderVisual = Boolean(visualResource && visualResource.status !== "unsupported");
  const onlyItem = question.items?.length === 1 ? question.items[0] : undefined;
  const duplicateVisualPrompt = Boolean(
    canRenderVisual && onlyItem && normalizePrompt(question.prompt) === normalizePrompt(onlyItem.prompt),
  );
  const visual = canRenderVisual && visualResource ? renderGroundedVisual(visualResource) : "";
  const practicalTask=()=>{
    const cleanedPrompt=question.prompt
      .replace(/^السؤال\s+(?:الأول|الثاني|الثالث|الرابع|الخامس|السادس|السابع|الثامن|التاسع|العاشر|[0-9٠-٩]+)\s*[:：-]\s*/u,"")
      .replace(/^بالاستناد إلى (?:تمرين|التمرين|درس|الدرس)[^،]*،\s*/u,"")
      .replace(/\s*\(?[0-9٠-٩]+\s*علامات?\)?\s*$/u,"").trim();
    const statement=question.problemStatement?.trim()??"";
    return cleanedPrompt.length>=statement.length?{text:cleanedPrompt,field:"prompt"}:{text:statement||cleanedPrompt,field:statement?"problemStatement":"prompt"};
  };
  const task=practicalTask();
  const visualItems = visual && question.items?.length
    ? `<div class="assessment-visual-items">${question.items.map((item, itemIndex) => renderItem(
      item,
      itemIndex,
      mode,
      { suppressPrompt: duplicateVisualPrompt },
    )).join("")}</div>`
    : "";
  const visualBlock = visual
    ? `${visual}
       <p class="assessment-visual-instruction">${inlineText(question.prompt)}</p>
       ${visualItems || renderAdaptiveAnswerSpace(question, mode)}`
    : "";
  const isPractical=practicalOrdinal!==undefined;
  const body = isPractical
    ? `<div class="practical-task-statement"><strong>المهمة البرمجية:</strong><p data-edit-field="${task.field}">${inlineText(task.text)}</p><strong>المطلوب:</strong><ol><li>أنشئ البرنامج في IntelliJ IDEA.</li><li>اختبره بمدخلات مناسبة.</li><li>تحقق من صحة الناتج.</li></ol></div>`
    : question.parts?.length
    ? `${document.template === "monthly_exam" ? visualBlock : ""}<div class="assessment-parts">${question.parts.map((part, partIndex) => renderPart(part, partIndex, mode,question.questionType==="practical_scenario")).join("")}</div>`
    : visualBlock || renderKindBody(question, mode);
  const problemStatement = !isPractical&&question.problemStatement
    ? `<p class="assessment-problem-statement"><span class="assessment-problem-label">المسألة:</span> <span data-edit-field="problemStatement">${inlineText(question.problemStatement)}</span></p>`
    : "";
  const prompt = visual||isPractical ? "" : `<p class="unified-question-prompt" data-edit-field="prompt">${inlineText(displayPrompt(question.prompt,question.label,question.marks))}</p>`;
  const format=questionFormatOf(question);
  return `<div class="assessment-question unified-question unified-question--${format} assessment-question--${escapeHtml(question.kind)}" data-question-format="${format}" data-kind="${escapeHtml(question.kind)}" data-question-id="${escapeHtml(question.id)}">
    ${suppressHeader?"":`<div class="assessment-question-header unified-question-heading${isPractical?" practical-question-heading":""}"><strong>${isPractical?`السؤال ${escapeHtml(["الأول","الثاني","الثالث","الرابع","الخامس","السادس","السابع","الثامن","التاسع","العاشر"][practicalOrdinal]??arabicDigits(practicalOrdinal+1))}`:escapeHtml(question.label ?? `${arabicDigits(index + 1)})`)}</strong>${marks ? `<span class="assessment-marks unified-question-marks">${isPractical?`— ${escapeHtml(marks)}`:`(${escapeHtml(marks)})`}</span>` : ""}</div>`}
    ${problemStatement}${prompt}${body}${expected}${renderSources(question, document, mode)}
  </div>`;
}

function renderSection(
  section: AssessmentSection,
  document: AssessmentDocument,
  mode: RenderMode,
  lookups: Lookups,
  practical=false,
  ordinalStart=0,
): string {
  const marks = safeMarks(() => sectionMarks(section));
  return `<section class="assessment-section">
    ${practical?"":`<h2 class="assessment-section-title"><span>${inlineText(displayPrompt(section.title,undefined,section.marks))}</span>${marks ? `<span class="assessment-marks">(${escapeHtml(marks)})</span>` : ""}</h2>`}
    ${section.instructions ? `<p class="assessment-section-instructions">${inlineText(section.instructions)}</p>` : ""}
    ${mode === "TEACHER" && section.teacherPurpose
      ? `<p class="assessment-teacher-purpose">الغرض التربوي: ${inlineText(section.teacherPurpose)}</p>`
      : ""}
    ${(section.sections ?? []).map((child,index) => renderSection(child, document, mode, lookups,practical,ordinalStart+(section.questions?.length??0)+index)).join("")}
    ${(section.questions ?? []).map((question, index) => renderQuestion(question, index, document, mode, lookups,false,practical?ordinalStart+index:undefined)).join("")}
  </section>`;
}

function renderFooter(profile: AssessmentTeacherProfile, mode: RenderMode): string {
  if (mode !== "TEACHER") return "";
  return `<footer class="assessment-footer">
    <span>اسم المعلم: ${escapeHtml(profile.teacherName || "______________")}</span>
  </footer>`;
}

export function renderAssessmentDocument(
  document: AssessmentDocument,
  mode: RenderMode,
  profile: AssessmentTeacherProfile = {},
  options: {draft?:boolean} = {},
): string {
  let total:number;
  try{total=validateAssessmentDocument(document);}catch(error){if(!options.draft)throw error;total=document.metadata.totalMarks??0;}
  const lookups = lookupsFor(document);
  const practical=document.metadata.subjectId==="subject-practical-training";
  let practicalOrdinal=0;
  const sections = document.sections.map((section, index) => {
    const body = renderSection(section, document, mode, lookups,practical,practicalOrdinal);
    practicalOrdinal+=section.questions?.length??0;
    const continued = document.template === "formal_exam" && index < document.sections.length - 1
      ? `<div class="assessment-continued">يتبع...</div>` : "";
    return body + continued;
  }).join("");
  const flatQuestions = (document.questions ?? []).length
    ? `<section class="assessment-section assessment-section--flat">${(document.questions ?? [])
      .map((question, index) => renderQuestion(question, index, document, mode, lookups,false,practical?practicalOrdinal+index:undefined)).join("")}</section>`
    : "";
  const header = document.header.kind === "worksheet"
    ? renderWorksheetHeader(document, profile)
    : renderExamHeader(document, profile, total);
  return `<div class="assessment-root" dir="rtl" lang="ar">
    <article class="assessment-document assessment-document--${escapeHtml(document.template)}">
      ${header}
      ${renderInstructions(document)}
      <div class="assessment-body">${sections}${flatQuestions}</div>
      ${renderFooter(profile, mode)}
    </article>
  </div>`;
}
