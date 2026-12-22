import {ContentPicker} from './ContentPicker';
import {selectedContent} from '../lib/content-selection';
import { developmentSourceBadge, developmentSelectionAllowed } from '../data/development-generation';
import { useId, useState } from "react";
import { Icon, type IconName } from "../icons";
import { cleanArabic, curriculumEmpty, encodeTeachingPath, unavailableBook,
  type CurriculumCoordinates, type Label } from "../data/teacher-curriculum";
import { useTeacherCurriculum, useTeachingChoices } from "../data/use-teacher-curriculum";

type Props = { compact?:boolean; showBookContext?:boolean; multiple?:boolean; selection: CurriculumCoordinates; change: (scope: CurriculumCoordinates) => void; onContinue?: (scope: CurriculumCoordinates) => void };

export function TeacherCurriculum({ selection, change, onContinue, multiple=true, compact=false, showBookContext=false }: Props) {
  const { repository, error, pilotBookId, paths, developmentGeneration } = useTeacherCurriculum();
  if (error) return <p className="notice" role="alert">تعذر تحميل المنهاج. أعد تحميل الصفحة للمحاولة مرة أخرى.</p>;
  if (!repository) return <p role="status">جار تحميل المنهاج...</p>;
  const defaultPath=paths?.find(p=>p.coordinates.subjectId===repository.localDemo?.defaultSubjectId)??(paths?.length===1?paths[0]:undefined);
  const scope = !selection.gradeId && defaultPath ? { ...defaultPath.coordinates,
    semester: repository.resolve(defaultPath.coordinates).terms.length === 1 ? repository.resolve(defaultPath.coordinates).terms[0].number : undefined } : selection;
  const state = repository.resolve(scope);
  const contextKey=(c:CurriculumCoordinates)=>[c.gradeId,c.branchId,c.specializationId].join('/');
  const contexts=[...new Map((paths??[]).map(p=>[contextKey(p.coordinates),p])).values()];
  const { grade, branch, specialization, semester, subject, selected, unit, lesson } = state;
  const developmentAllowed = developmentSelectionAllowed(developmentGeneration,{...scope,assignmentId:selected?.id,lessonId:lesson?.id},repository.localDemo?.ownerId);
  const chosen=selection.lessonIds??(lesson?[lesson.id]:[]);
  const canContinue = Boolean(onContinue&&chosen.length&&(developmentAllowed||pilotBookId&&selected?.book.id===pilotBookId&&chosen.every(id=>selected.book.units.some(u=>u.lessons.some(l=>l.id===id&&l.hasSource)))));
  const units = repository.getUnits(scope);

  const branchChoices = grade?.branches ?? [];
  const gradePath = { gradeId: grade?.id };
  const branchPath = { ...gradePath, branchId: branch?.id };
  const specializationPath = { ...branchPath, specializationId: specialization?.id };
  const termPath = { ...specializationPath, semester: semester?.number };
  const subjectPath = { ...termPath, subjectId: subject?.id };
  const bookPath = { ...subjectPath, assignmentId: selected?.id };
  const unitPath = { ...bookPath, unitId: unit?.id };
  const showBranch = branchChoices.length > 1 || (branchChoices.length === 1 && branchChoices[0].key !== "general");
  const arabicLabels = (rows: { id: string; labelAr: string }[]) => rows.map((row) => ({ id: row.id, label: cleanArabic(row.labelAr) }));


  return <section className="panel teacher-curriculum" aria-label="فهرس المنهاج الفلسطيني">
    {!compact && state.path.length > 0 && <p className="muted curriculum-path" aria-label="مسار المنهاج">{state.path.join(" › ")}</p>}
    {developmentAllowed && <p className="notice" role="status" data-testid="development-source-badge">{developmentSourceBadge}</p>}
    {compact&&contexts.length>1&&<details className="creation-context-switch"><summary>تغيير السياق الدراسي</summary>
      <Field wizard name="السياق الدراسي" hint="اختر السياق" value={contextKey(scope)} items={contexts.map(p=>({id:contextKey(p.coordinates),label:repository.resolve(p.coordinates).path.join(' · ')}))} choose={id=>{
        const next=contexts.find(p=>contextKey(p.coordinates)===id)?.coordinates;
        if(next)change({...next,semester:repository.resolve(next).terms[0]?.number});
      }}/></details>}
    <div className="curriculum-fields">
      <section className="tp-wizard-group">{!compact&&<h2><span>1</span> ماذا تدرس؟</h2>}<div className="portal-filters">
      {(!compact && repository.getGrades().length > 1) || !grade ? <Field wizard name="الصف" hint="اختر الصف" items={repository.getGrades()} value={grade?.id}
        choose={(gradeId) => change({ gradeId })} /> : null}
      {(!compact || !branch) && showBranch && <Field wizard name="الفرع" hint="اختر الفرع" items={arabicLabels(branchChoices)} value={branch?.id}
        choose={(branchId) => change({ ...gradePath, branchId })} />}
      {(!compact || !specialization) && state.specializations.length > 0 && <Field wizard name="التخصص" hint="اختر التخصص" items={arabicLabels(state.specializations)}
        value={specialization?.id} choose={(specializationId) => change({ ...branchPath, specializationId })} />}
      {(!compact || state.terms.length>1 || !semester) && <Field wizard disabled={!state.terms.length} name="الفصل الدراسي" hint="اختر الفصل" items={state.terms.map((term) =>
        ({ id: String(term.number), label: term.label }))} value={semester && String(semester.number)}
        choose={(term) => change({ ...specializationPath, semester: term === "" ? undefined : Number(term), subjectId: selection.subjectId })} />}
      {(!compact || state.subjects.length > 1 || contexts.length > 1) && <Field wizard disabled={!semester || !state.subjects.length} name="المادة" hint="اختر المادة" items={state.subjects} value={subject?.id}
        choose={(subjectId) => change({ ...termPath, subjectId })} />}
      </div></section>
      <section className="tp-wizard-group">{!compact&&<h2><span>2</span> ماذا سنتعلم؟</h2>}<div className="portal-filters">
      {!compact && state.bookChoices.length <= 1 && <div className="tp-wizard-book"><span className="tp-field-label"><Icon name="book" /> الكتاب</span><p>{selected ? cleanArabic(selected.book.title) : "اختر المادة لعرض الكتاب"}</p></div>}
      {state.bookChoices.length > 1 && <Field wizard name="الكتاب" hint="اختر الكتاب" value={selected?.id}
        items={state.bookChoices.map(({ id, book }) => ({ id, label: cleanArabic(book.title) + (book.editionLabel ? " · " + cleanArabic(book.editionLabel) : "") }))}
        choose={(assignmentId) => change({ ...subjectPath, assignmentId })} />}
      {compact&&showBookContext&&selected&&<div className="exam-source-book">
        <span className="exam-source-book-icon" aria-hidden="true"><Icon name="book" /></span>
        <div>
          <small>الكتاب المحدد</small>
          <strong>{cleanArabic(selected.book.title)}</strong>
          <small>{[subject?.label,selected.book.editionLabel].flatMap(label=>label?[cleanArabic(label)]:[]).join(' · ')}</small>
        </div>
      </div>}
      {!!units.length&&<ContentPicker compact={compact} units={units} selected={chosen} multiple={multiple}
        rememberKey={`creation-open-unit:${selection.gradeId}:${selection.subjectId}`}
        initialUnitId={selection.unitId}
        change={ids=>{
        const content=selectedContent(units,ids),first=units.flatMap(u=>u.lessons.map(l=>({...l,unitId:u.id}))).find(l=>l.id===content.lessonIds[0]);
        change({...bookPath,unitId:first?.unitId,lessonId:first?.id,lessonIds:content.lessonIds,unitIds:content.unitIds});
      }}/>}
      </div></section>
    </div>
    {state.invalidSpecialization && <p className="notice" role="status">{curriculumEmpty} <button type="button"
      onClick={() => change(branchPath)}>عرض مسار الفرع</button></p>}
    {state.isUnavailable && <p className="notice" role="status">{unavailableBook}</p>}
    {((grade && !branchChoices.length) || (semester && !state.subjects.length) ||
      (branch && (!state.specializations.length || specialization) && !state.terms.length) ||
      (subject && !state.isUnavailable && !state.bookChoices.length)) &&
      <p role="status">{curriculumEmpty}</p>}
    {!compact && state.snapshot && selected && <div className="source-note curriculum-book">
      <div>
        <h2>{cleanArabic(selected.book.title)}</h2>
        <p>مصدر رسمي{selected.book.editionLabel ? " · " + cleanArabic(selected.book.editionLabel) : ""}</p>
        <a href={"/app/books/" + selected.id}>فتح الكتاب</a>
        {!selected.book.units.some((entry) => entry.lessons.some((item) => item.review === "HUMAN_REVIEWED" && item.hasSource)) &&
          <p role="status">تفاصيل الدروس قيد المراجعة</p>}
        {unit?.review === "AUTO_EXTRACTED" && <p className="muted">فهرس الوحدة مستخرج آليا</p>}
        {lesson && <p>{lesson.review === "HUMAN_REVIEWED" ? "حدود الدرس مراجعة" :
          lesson.review === "AUTO_EXTRACTED" ? "فهرس مستخرج آليا · قيد المراجعة" : "حدود الدرس قيد المراجعة"}
          {lesson.pageStart && <> · الصفحة <bdi dir="ltr">{lesson.pageStart}{lesson.pageEnd && lesson.pageEnd !== lesson.pageStart ? "–" + lesson.pageEnd : ""}</bdi></>}
        </p>}
        {!canContinue && <p className="muted">إنشاء الموارد من الكتاب غير متاح حاليا.</p>}
      </div>
    </div>}
    {!compact&&<div className="wizard-actions"><button className="primary" disabled={!canContinue} onClick={() => onContinue?.({ ...unitPath, lessonId: lesson?.id,lessonIds:chosen,unitIds:selectedContent(units,chosen).unitIds })}>التالي</button></div>}
  </section>;
}

function Field({ name, hint, items, value, choose, wizard = false, disabled = false }: {
  name: string; hint: string; items: Label[]; value?: string; choose: (value: string) => void; wizard?: boolean; disabled?: boolean;
}) {
  const descriptionId = useId();
  const selectedLabel = items.find((item) => item.id === value)?.label;
  const showFullValue = wizard && Boolean(value) && (selectedLabel?.length ?? 0) > 40;
  const glyph: IconName = name === "الصف" ? "account" : name === "المادة" ? "science" : name === "الفصل الدراسي" ? "calendar" : "book";
  return <label data-field={wizard ? name : undefined}>{wizard ? <span className="tp-field-label"><Icon name={glyph} />{name}</span> : name}
    <select aria-label={wizard ? name : undefined} aria-describedby={showFullValue ? descriptionId : undefined} disabled={disabled} value={value ?? ""} onChange={(event) => choose(event.target.value)}>
      <option value="">{hint}</option>
      {items.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
    </select>
    {showFullValue && <small id={descriptionId} className="tp-field-value">{selectedLabel}</small>}
  </label>;
}

export function TeachingAssignments({ pairs, change }: { pairs: string[]; change: (pairs: string[]) => void }) {
  const { choices, error } = useTeachingChoices();
  const [scope, select] = useState<CurriculumCoordinates>();
  if (error) return <p role="alert">تعذر تحميل خيارات التدريس.</p>;
  if (!choices) return <p role="status">جار تحميل المنهاج...</p>;
  const remembered = pairs.flatMap((original) => {
    const normalized = original.replace(/^g(\d+)\//, (_, grade: string) => "grade-" + grade.padStart(2, "0") + "/").replace(/\/math(?=\/|$)/, "/mathematics");
    const path = choices.find(({ key }) => key === normalized);
    return path ? [{ original, ...path }] : [];
  });
  const current = scope ?? remembered[0]?.coordinates ?? {};
  const unique = (labels: (Label | undefined)[]) => [...new Map(labels.flatMap((label) => label ? [[label.id, label] as const] : [])).values()];
  const gradeChoices = unique(choices.map((row) => row.grade));
  const grade = gradeChoices.find((row) => row.id === current.gradeId);
  const inGrade = choices.filter((row) => row.grade.id === grade?.id);
  const branches = unique(inGrade.map((row) => row.branch));
  const branch = branches.find((row) => row.id === current.branchId);
  const inBranch = inGrade.filter((row) => row.branch?.id === branch?.id);
  const specializations = unique(inBranch.map((row) => row.specialization));
  const specialization = specializations.find((row) => row.id === current.specializationId);
  const subjects = unique(inBranch.filter((row) => row.specialization?.id === specialization?.id).map((row) => row.subject));

  function toggle(value: string) {
    const existing = remembered.filter((pair) => pair.key === value);
    change(existing.length ? pairs.filter((pair) => !existing.some((row) => row.original === pair)) : [...pairs, value]);
  }

  return <div className="teaching-assignment-selector">
    <div className="onboard-label">ما الصفوف التي تدرسها؟</div>
    <div className="onboard-chips" role="group" aria-label="الصف">
      {gradeChoices.map((item) => <button type="button" key={item.id} aria-pressed={grade?.id === item.id}
        onClick={() => select({ gradeId: item.id })}>{item.label}</button>)}
    </div>
    {branches.length > 0 &&
      <Field name="الفرع" hint="ما الفرع؟" items={branches}
        value={branch?.id} choose={(branchId) => select({ gradeId: grade?.id, branchId })} />}
    {specializations.length > 0 && <Field name="التخصص" hint="ما التخصص؟"
      items={specializations}
      value={specialization?.id} choose={(specializationId) => select({ gradeId: grade?.id, branchId: branch?.id, specializationId })} />}
    {subjects.length > 0 && <>
      <div className="onboard-label">ما المواد التي تدرسها؟</div>
      <div className="onboard-chips" role="group" aria-label="المادة">
        {subjects.map((subject) => {
          const pair = encodeTeachingPath({ gradeId: grade?.id, subjectId: subject.id,
            branchId: branch?.id, specializationId: specialization?.id });
          return <button type="button" key={subject.id} aria-pressed={remembered.some((entry) => entry.key === pair)}
            onClick={() => toggle(pair)}>{subject.label}</button>;
        })}
      </div>
    </>}
    {remembered.length > 0 && <div className="onboard-selected" aria-label="الصفوف والمواد المختارة">
      {[...new Map(remembered.map((entry) => [entry.key, entry])).values()].map((entry) =>
        <button type="button" key={entry.key} aria-label={"إزالة " + entry.label} onClick={() => toggle(entry.key)}>
          {entry.label} <span aria-hidden="true">×</span>
        </button>)}
    </div>}
  </div>;
}
