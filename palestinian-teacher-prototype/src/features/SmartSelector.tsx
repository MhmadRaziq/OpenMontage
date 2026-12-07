/**
 * Smart Selector - Compact, context-aware curriculum picker
 * 
 * Replaces 5-step wizard with:
 * - Single teaching pair → direct to lesson grid
 * - Multiple pairs → compact single-screen picker
 * - Remembers last selection per context
 */
import { useEffect, useMemo, useState } from "react";
import type { CurriculumCoordinates } from "../data/teacher-curriculum";
import { useTeacherCurriculum } from "../data/use-teacher-curriculum";
import type { Config } from "../types";

interface SmartSelectorProps {
  selection: CurriculumCoordinates;
  change: (scope: CurriculumCoordinates) => void;
  onLessonSelect: (lessonId: string, unitId: string) => void;
  teachingPairs: string[];
}

export function SmartSelector({ selection, change, onLessonSelect, teachingPairs }: SmartSelectorProps) {
  const { repository, error, session } = useTeacherCurriculum();
  const [activeTab, setActiveTab] = useState<"my" | "all">("my");

  // Parse teaching pairs into structured data
  const myPaths = useMemo(() => {
    if (!repository) return [];
    return teachingPairs.map(pair => {
      const coords = repository.teachingPath(pair);
      return coords ? { ...coords, key: pair } as { coordinates: CurriculumCoordinates; key: string; label?: string } : null;
    }).filter((x): x is { coordinates: CurriculumCoordinates; key: string; label?: string } => x !== null);
  }, [repository, teachingPairs]);

  // Determine if we can skip directly to lessons
  const singlePair = myPaths.length === 1;

  // Auto-resolve single pair
  useEffect(() => {
    if (singlePair && !selection.gradeId && !selection.subjectId && myPaths[0]) {
      const coords = myPaths[0].coordinates;
      change({
        gradeId: coords.gradeId,
        subjectId: coords.subjectId,
        branchId: coords.branchId,
        specializationId: coords.specializationId,
        semester: coords.semester,
      });
    }
  }, [singlePair, selection.gradeId, selection.subjectId, myPaths, change]);

  if (!session) return <div className="selector-loading" role="status">جارٍ تحميل المنهاج…</div>;
  if (error) return <p className="notice" role="alert">تعذر تحميل المنهاج.</p>;

  // Single pair → show lesson grid directly
  if (singlePair && myPaths[0]) {
    return <SinglePairLessonGrid path={myPaths[0]} onLessonSelect={onLessonSelect} selection={selection} change={change} />;
  }

  // Multiple pairs → compact picker
  return <MultiPairPicker paths={myPaths} selection={selection} change={change} activeTab={activeTab} setActiveTab={setActiveTab} />;
}

function SinglePairLessonGrid({ path, onLessonSelect, selection, change }: { 
  path: { coordinates: CurriculumCoordinates; key: string; label?: string }; 
  onLessonSelect: (lessonId: string, unitId: string) => void; 
  selection: CurriculumCoordinates;
  change: (scope: CurriculumCoordinates) => void;
}) {
  const { repository } = useTeacherCurriculum();
  const resolved = repository?.resolve(path.coordinates);
  const unit = resolved?.unit;
  const lessons = unit?.lessons || [];

  return (
    <div className="smart-selector single-pair">
      <div className="selector-header">
        <div className="context-badge">
          <span className="grade">{resolved?.grade?.labelAr}</span>
          <span className="subject">{resolved?.subject?.label}</span>
          <span className="semester">{resolved?.semester?.label}</span>
        </div>
        <div className="unit-selector">
          {resolved?.selected?.book.units.map((u) => (
            <button
              key={u.id}
              className={selection.unitId === u.id ? "selected" : ""}
              onClick={() => change({ ...selection, unitId: u.id, lessonId: "" })}
            >
              {u.title}
            </button>
          ))}
        </div>
      </div>
      <div className="lesson-grid">
        {lessons.map((lesson, i) => (
          <button
            key={lesson.id}
            className={selection.lessonId === lesson.id ? "selected" : ""}
            onClick={() => onLessonSelect(lesson.id, selection.unitId || "")}
            disabled={!lesson.hasSource}
          >
            <span className="lesson-number">{i + 1}</span>
            <span className="lesson-title">{lesson.title}</span>
            {!lesson.hasSource && <span className="no-source" title="محتوى الدرس قيد التجهيز">⏳</span>}
          </button>
        ))}
      </div>
    </div>
  );
}

function MultiPairPicker({ 
  paths, 
  selection, 
  change, 
  activeTab, 
  setActiveTab 
}: { 
  paths: Array<{ coordinates: CurriculumCoordinates; key: string; label?: string }>; 
  selection: CurriculumCoordinates; 
  change: (scope: CurriculumCoordinates) => void; 
  activeTab: "my" | "all"; 
  setActiveTab: (tab: "my" | "all") => void;
}) {
  const { repository } = useTeacherCurriculum();
  // Cast to access getGrade which is available at runtime but not in the type
  const repo = repository as any;

  // Build grade list from paths using getGrade for each gradeId
  const myGrades = useMemo(() => {
    if (!repo) return [];
    const grades = new Map<string, { id: string; label: string }>();
    paths.forEach(p => {
      const g = repo.getGrade(p.coordinates.gradeId);
      if (g) grades.set(g.id, { id: g.id, label: g.labelAr });
    });
    return Array.from(grades.values());
  }, [paths, repo]);

  const grade = repo ? repo.getGrade(selection.gradeId) : undefined;
  const allSubjects = grade?.subjects || [];
  const subjects = allSubjects.filter((s: any) => paths.some(p => p.coordinates.subjectId === s.id));
  // Preserve the existing predicate; this cleanup only removes never-updated state.
  const subject = subjects.find((s: any) => s.id === "" || selection.subjectId);

  return (
    <div className="smart-selector multi-pair">
      <div className="selector-tabs" role="tablist">
        <button role="tab" aria-selected={activeTab === "my"} onClick={() => setActiveTab("my")}>موادي</button>
        <button role="tab" aria-selected={activeTab === "all"} onClick={() => setActiveTab("all")}>كل المنهاج</button>
      </div>

      {activeTab === "my" ? (
        <div className="compact-picker">
          {/* Step 1: Grade */}
          <fieldset className="picker-step">
            <legend>الصف</legend>
            <div className="choices-grid">
              {myGrades.map(g => (
                <button
                  key={g.id}
                  className={selection.gradeId === g.id ? "selected" : ""}
                  onClick={() => change({ ...selection, gradeId: g.id, subjectId: "", branchId: "", specializationId: "", semester: undefined, unitId: "", lessonId: "" })}
                  aria-pressed={selection.gradeId === g.id}
                >
                  {g.label}
                </button>
              ))}
            </div>
          </fieldset>

          {grade && (
            <>
              {/* Step 2: Subject */}
              <fieldset className="picker-step">
                <legend>المادة</legend>
                <div className="choices-grid">
                  {subjects.map((s: any) => (
                    <button
                      key={s.id}
                      className={selection.subjectId === s.id ? "selected" : ""}
                      onClick={() => change({ ...selection, subjectId: s.id, branchId: "", specializationId: "", semester: s.semesters[0]?.number, unitId: "", lessonId: "" })}
                      aria-pressed={selection.subjectId === s.id}
                    >
                      {s.labelAr}
                    </button>
                  ))}
                </div>
              </fieldset>

              {/* Step 3: Semester (if multiple) */}
              {subject && subject.semesters.length > 1 && (
                <fieldset className="picker-step">
                  <legend>الفصل الدراسي</legend>
                  <div className="choices-row">
                    {subject.semesters.map((sem: any) => (
                      <button
                        key={sem.number}
                        className={String(selection.semester) === String(sem.number) ? "selected" : ""}
                        onClick={() => change({ ...selection, semester: sem.number, branchId: "", specializationId: "", unitId: "", lessonId: "" })}
                        aria-pressed={String(selection.semester) === String(sem.number)}
                      >
                        {sem.label}
                      </button>
                    ))}
                  </div>
                </fieldset>
              )}

              {/* Step 4: Unit + Lesson (combined) */}
              {subject && selection.semester && (
                <fieldset className="picker-step">
                  <legend>الوحدة والدرس</legend>
                  <UnitLessonGrid 
                    units={subject.semesters.find((s: any) => s.number === selection.semester)?.units || []}
                    selection={selection}
                    change={change}
                  />
                </fieldset>
              )}
            </>
          )}
        </div>
      ) : (
        <AllCurriculumPicker />
      )}
    </div>
  );
}

function UnitLessonGrid({ units, selection, change }: { 
  units: Array<{ id: string; title: string; lessons: Array<{ id: string; label: string; hasSource: boolean }> }>;
  selection: CurriculumCoordinates;
  change: (scope: CurriculumCoordinates) => void;
}) {
  return (
    <div className="unit-lesson-grid">
      {units.map(unit => (
        <div key={unit.id} className="unit-card">
          <button
            className={selection.unitId === unit.id ? "selected" : ""}
            onClick={() => change({ ...selection, unitId: unit.id, lessonId: "" })}
          >
            {unit.title}
          </button>
          <div className="lessons-mini-grid">
            {unit.lessons.map((lesson, i) => (
              <button
                key={lesson.id}
                className={selection.lessonId === lesson.id ? "selected" : ""}
                onClick={() => change({ ...selection, unitId: unit.id, lessonId: lesson.id })}
                disabled={!lesson.hasSource}
              >
                <span className="lesson-num">{i + 1}</span>
                <span className="lesson-title">{lesson.label}</span>
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

function AllCurriculumPicker() {
  // Full curriculum browser for "all" tab
  return (
    <div className="all-curriculum-picker">
      <p className="muted">قيد التطوير - استخدم تبويب "موادي" للاختيار السريع</p>
    </div>
  );
}

// Helper: determine smart defaults for config
export function getSmartDefaults(task: "worksheet" | "exam" | "lesson_plan", lessonType?: string): Partial<Config> {
  const defaults: Partial<Config> = {
    duration: task === "exam" ? 60 : task === "lesson_plan" ? 45 : 45,
    difficulty: "متوازن",
    approach: "تلقائي",
  };

  if (task === "exam") {
    defaults.target = 40; // monthly exam default
    // documentType is not in Config type, handled elsewhere
  }

  // Practical Training overrides
  if (lessonType === "practical_training") {
    defaults.duration = 60;
    defaults.target = 40;
    defaults.rows = [
      { type: "mcq", enabled: false, count: 0, marks: 0 },
      { type: "true_false", enabled: false, count: 0, marks: 0 },
      { type: "short", enabled: false, count: 0, marks: 0 },
      { type: "problem", enabled: true, count: 4, marks: 10 },
    ];
  }

  return defaults;
}