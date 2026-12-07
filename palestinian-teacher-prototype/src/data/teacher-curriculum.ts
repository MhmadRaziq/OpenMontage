export type CurriculumCoordinates = {
  lessonIds?: string[];
  unitIds?: string[];
  gradeId?: string;
  branchId?: string;
  specializationId?: string;
  semester?: number;
  subjectId?: string;
  assignmentId?: string;
  unitId?: string;
  lessonId?: string;
};
export type Label = { id: string; label: string };
type Review = "HUMAN_REVIEWED" | "AUTO_EXTRACTED" | "UNREVIEWED";
type Entry = { id: string; title: string; review: Review };
type Lesson = Entry & { aliasesAr?: string[]; pageStart?: number; pageEnd?: number; hasSource: boolean };
type Unit = Entry & { pageEnd?:number; lessons: Lesson[]; completeSourceCoverage?: boolean };
type Book = { id: string; title: string; editionLabel?: string; units: Unit[]; rights: string; aliasesAr?: string[];
  current_status: "CURRENT_CONFIRMED" | "CURRENT_UNCONFIRMED"; file_verified: true; current_applicability_verified: boolean };
type SubjectAssignments = { id: string; assignmentIds: string[]; bookIds: string[] };
type Semester = { number: number; label: string; subjects: SubjectAssignments[] };
type Scope = { id: string; labelAr: string; semesters: Semester[] };
type Branch = Scope & { key: string; status: "CURRENT_CONFIRMED"; specializations: Scope[] };
type Grade = { id: string; grade: number; labelAr: string; branches: Branch[] };
type Assignment = {
  sourceAssignmentId?:string;
  mappingOrigin?:"OPERATOR_SUBJECT_CLASSIFICATION";
  bookEditionId: string;
  currentApplicability: "CURRENT_CONFIRMED" | "CURRENT_UNCONFIRMED";
  officialPdfUrl: string;
  provenance: { source_url: string; source_title: string; source_date?: string; official_source: boolean; evidence_type: string; retrieved_at: string }[];
};
type Unavailable = { grade: number; branchId: string; semester: number; subjectId: string; label: string };

export type TeacherTree = {
  localDemo?: { ownerId: string; notice: string;defaultSubjectId?:string };
  academicYear: string;
  grades: Grade[];
  subjects: Label[];
  books: Record<string, Book>;
  assignments: Record<string, Assignment>;
  unavailable: Unavailable[];
};
export type CurriculumSnapshot = {
  sourceAssignmentId?:string;
  mappingOrigin?:"OPERATOR_SUBJECT_CLASSIFICATION";
  academicYear: string;
  grade: Label;
  branch?: Label;
  specialization?: Label;
  semester: { number: number; label: string };
  subject: Label;
  bookEditionId: string;
  assignmentId: string;
  officialPdfUrl: string;
  currentApplicability: Assignment["currentApplicability"];
  provenance: Assignment["provenance"];
  rights: string;
  unit?: Label;
  lesson?: Label;
};

export const cleanArabic = (value: string) => value.replace(/\u0651/g, "");
const label = (entry: { id: string; labelAr: string }): Label => ({ id: entry.id, label: cleanArabic(entry.labelAr) });
export const curriculumEmpty = "لا يوجد محتوى معتمد متاح لهذا المسار حاليا.";
export const unavailableBook = "الكتاب غير متاح حاليا من المصدر الرسمي";
const validUrl = (url: string) => {
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" && ["elearn.azureedge.net", "elearnps.blob.core.windows.net", "elearn.edu.ps", "moe.edu.ps", "www.moe.edu.ps"].includes(parsed.hostname);
  } catch {
    return false;
  }
};

export function readCurriculumQuery(params: URLSearchParams): CurriculumCoordinates {
  return { gradeId: params.get("grade") ?? undefined, branchId: params.get("branch") ?? undefined,
    specializationId: params.get("specialization") ?? undefined, semester: params.has("semester") ? Number(params.get("semester")) : undefined,
    subjectId: params.get("subject") ?? undefined, assignmentId: params.get("assignment") ?? undefined,
    unitId: params.get("unit") ?? undefined, lessonId: params.get("lesson") ?? undefined };
}

export function encodeTeachingPath(scope: CurriculumCoordinates) {
  return [scope.gradeId, scope.subjectId, scope.branchId, scope.specializationId].map((value) => value ?? "").join("/").replace(/\/+$/, "");
}

export function decodeTeachingPath(value: string): CurriculumCoordinates {
  const [grade, subject, branchId, specializationId] = value.split("/");
  return { gradeId: grade || undefined, subjectId: subject || undefined,
    branchId: branchId || undefined, specializationId: specializationId || undefined };
}

export function makeCurriculumRepository(tree: TeacherTree) {
  const { academicYear, grades, books, assignments, unavailable } = tree;
  const gradesById = new Map(grades.map((grade) => [grade.id, grade]));
  const subjects = new Map(tree.subjects.map((subject) => [subject.id, { ...subject, label: cleanArabic(subject.label) }]));
  if (!/^\d{4}\/\d{2}$/.test(academicYear) || Object.values(books).some((book) =>
    (!book.file_verified || (book.current_status !== "CURRENT_CONFIRMED" || !book.current_applicability_verified) && !(tree.localDemo?.ownerId === "local-teacher-1" && book.current_status === "CURRENT_UNCONFIRMED" && !book.current_applicability_verified))) ||
    Object.values(assignments).some((entry) => (entry.currentApplicability !== "CURRENT_CONFIRMED" && !(tree.localDemo?.ownerId === "local-teacher-1" && entry.currentApplicability === "CURRENT_UNCONFIRMED")) ||
      !books[entry.bookEditionId] || !validUrl(entry.officialPdfUrl))) throw Error("Unapproved curriculum publication");

  function getGrade(id?: string) {
    if (!id) return undefined;
    return gradesById.get(id) ?? grades.find((grade) => String(grade.grade) === id);
  }
  function getBranch(grade?: Grade, id?: string) {
    if (!grade) return;
    if (grade.branches.length === 1 && grade.branches[0].key === "general" && !id) return grade.branches[0];
    return grade.branches.find((branch) => branch.id === id || branch.key === id);
  }
  function resolve(coordinates: CurriculumCoordinates) {
    const grade = getGrade(coordinates.gradeId);
    const branch = getBranch(grade, coordinates.branchId);
    const specializations = branch?.specializations ?? [];
    const specialization = specializations.find((entry) => entry.id === coordinates.specializationId);
    const invalidSpecialization = coordinates.specializationId && !specialization;
    const scopes = branch && !invalidSpecialization && (!specializations.length || specialization) ?
      specialization ? [branch, specialization] : [branch] : [];
    const terms = new Map(scopes.flatMap((scope) => scope.semesters.map((term) => [term.number, term] as const)));
    const semester = coordinates.semester !== undefined ? terms.get(coordinates.semester) : undefined;
    const scopedSubjects = scopes.flatMap((scope) => scope.semesters.filter((term) => term.number === semester?.number).flatMap((term) => term.subjects));
    const notices = semester && branch ? unavailable.filter((row) =>
      row.grade === grade?.grade && row.branchId === branch.id && row.semester === semester.number) : [];
    const available = new Map(scopedSubjects.flatMap((subject) => {
      const display = subjects.get(subject.id);
      return display ? [[subject.id, display] as const] : [];
    }));
    for (const notice of notices) if (!available.has(notice.subjectId)) available.set(notice.subjectId, { id: notice.subjectId, label: cleanArabic(notice.label) });
    const subject = coordinates.subjectId ? available.get(coordinates.subjectId) : undefined;
    const isUnavailable = Boolean(subject && notices.some((notice) => notice.subjectId === subject.id));
    const bookChoices = [...new Set(scopedSubjects.filter((entry) => entry.id === subject?.id).flatMap((entry) => entry.assignmentIds))]
      .flatMap((id) => assignments[id] && !isUnavailable ? [{ id, book: books[assignments[id].bookEditionId] }] : []);
    const selected = coordinates.assignmentId ? bookChoices.find((entry) => entry.id === coordinates.assignmentId)
      : bookChoices.length === 1 ? bookChoices[0] : undefined;
    const unit = selected?.book.units.find((entry) => entry.id === coordinates.unitId);
    const lesson = unit?.lessons.find((entry) => entry.id === coordinates.lessonId);
    const path = [grade?.labelAr, branch?.key !== "general" ? branch?.labelAr : "", specialization?.labelAr, semester?.label, subject?.label]
      .filter(Boolean).map((entry) => cleanArabic(entry!));
    const snapshot: CurriculumSnapshot | undefined = grade && branch && semester && subject && selected ? {
      academicYear, grade: label(grade), branch: branch.key === "general" ? undefined : label(branch),
      specialization: specialization && label(specialization), semester: { number: semester.number, label: semester.label },
      subject, assignmentId: selected.id, ...assignments[selected.id],
      rights: selected.book.rights, unit: unit && { id: unit.id, label: cleanArabic(unit.title) },
      lesson: lesson && { id: lesson.id, label: cleanArabic(lesson.title) },
    } : undefined;
    return { grade, branch, specializations, specialization, invalidSpecialization: Boolean(invalidSpecialization), terms: [...terms.values()].sort((a, b) => a.number - b.number),
      semester, subjects: [...available.values()], subject, isUnavailable, bookChoices, selected, unit, lesson, path, snapshot };
  }

  function getTeachingSubjects(gradeId?: string, branchId?: string, specializationId?: string) {
    const scope = { gradeId, branchId, specializationId };
    const eligible = resolve(scope).terms.flatMap(({ number: semester }) => {
      const termScope = { ...scope, semester };
      return resolve(termScope).subjects.filter(({ id: subjectId }) => resolve({ ...termScope, subjectId }).bookChoices.length);
    });
    return [...new Map(eligible.map((subject) => [subject.id, subject])).values()];
  }

  function teachingPath(value: string) {
    const coordinates = decodeTeachingPath(value);
    const legacy = /^g(\d+)$/.exec(coordinates.gradeId ?? "");
    if (legacy) {
      coordinates.gradeId = legacy[1];
      if (coordinates.subjectId === "math") coordinates.subjectId = "mathematics";
    }
    const { grade, branch, specialization, invalidSpecialization } = resolve(coordinates);
    if (!grade || !branch || invalidSpecialization) return undefined;
    const subject = getTeachingSubjects(grade.id, branch.id, specialization?.id).find((entry) => entry.id === coordinates.subjectId);
    if (!subject) return undefined;
    const target = { gradeId: grade.id, branchId: branch.key === "general" ? undefined : branch.id,
      specializationId: specialization?.id, subjectId: subject.id };
    return { key: encodeTeachingPath(target), coordinates: target, label: [subject.label, grade.labelAr,
      branch.key === "general" ? undefined : branch.labelAr, specialization?.labelAr].filter(Boolean).map((value) => cleanArabic(value!)).join(" · ") };
  }

  const getGrades = () => grades.map(label);
  const normalize = (value: string) => cleanArabic(value).normalize("NFKD").replace(/\p{M}/gu, "").toLocaleLowerCase("ar").replace(/ـ/g, "");
  function buildSearchIndex() {
    return grades.flatMap((grade) => grade.branches.flatMap((branch) => {
      const scopeIds = branch.specializations.length ? branch.specializations.map((entry) => entry.id) : [undefined];
      return scopeIds.flatMap((specializationId) => {
        const scope = { gradeId: grade.id, branchId: branch.id, specializationId };
        return resolve(scope).terms.flatMap((term) => resolve({ ...scope, semester: term.number }).subjects.flatMap((subject) => {
          const coordinates = { ...scope, semester: term.number, subjectId: subject.id };
          const path = resolve(coordinates).path.join(" · ");
          return resolve(coordinates).bookChoices.flatMap(({ id, book }) => {
            const base = { ...coordinates, assignmentId: id };
            const key = id + "/" + term.number + "/" + (specializationId ?? "");
            return [{ id: key, title: cleanArabic(book.title), path, coordinates: base as CurriculumCoordinates, aliasesAr: [] as string[] },
              ...book.units.flatMap((unit) => unit.lessons.filter((lesson) => lesson.hasSource && lesson.aliasesAr?.length)
                .map((lesson) => ({ id: key + "/" + lesson.id, title: cleanArabic(lesson.title), path,
                  coordinates: { ...base, unitId: unit.id, lessonId: lesson.id }, aliasesAr: lesson.aliasesAr ?? [] })))];
          });
        }));
      });
    })).map((result) => ({ ...result, searchable: normalize([result.title, result.path, ...result.aliasesAr].join(" ")) }));
  }
  let searchIndex: ReturnType<typeof buildSearchIndex> | undefined;
  function search(query: string) {
    const tokens = normalize(query.trim()).split(/\s+/).filter(Boolean);
    if (!tokens.length) return [];
    searchIndex ??= buildSearchIndex();
    return searchIndex.filter((entry) => tokens.every((token) => entry.searchable.includes(token))).slice(0, 20);
  }
  function normalizeLibraryScope(input: CurriculumCoordinates): CurriculumCoordinates {
    const grade = getGrade(input.gradeId);
    const branch = getBranch(grade, input.branchId) ?? getBranch(grade);
    const specialization = branch?.specializations.find((entry) => entry.id === input.specializationId);
    const scope = { gradeId: grade?.id, branchId: branch?.key === "general" ? undefined : branch?.id,
      specializationId: specialization?.id, semester: input.semester, subjectId: input.subjectId };
    const canonical = resolve(scope);
    return { ...scope, semester: canonical.semester?.number, subjectId: canonical.subject?.id };
  }

  function listTeacherBooks(filters: CurriculumCoordinates) {
    const scope = normalizeLibraryScope(filters);
    const state = resolve(scope);
    if (!state.grade || !state.branch || (state.specializations.length && !state.specialization)) return [];
    const terms = state.semester ? [state.semester] : state.terms;
    const options = terms.flatMap(({ number: semester }) => {
      const termScope = { ...scope, semester };
      return resolve(termScope).subjects.filter((subject) => !scope.subjectId || subject.id === scope.subjectId)
        .flatMap((subject) => {
          const coordinates = { ...termScope, subjectId: subject.id };
          const choices = resolve(coordinates).bookChoices;
          return choices.map(({ id, book }) => {
            const applicable = state.terms.filter((term) => resolve({ ...coordinates, semester: term.number })
              .bookChoices.some((entry) => entry.id === id));
            return { id, book, coordinates: { ...coordinates, assignmentId: id },
              path: resolve(coordinates).path, subject, annual: semester === 0 || applicable.length > 1 };
          });
        });
    });
    const unique = new Map<string, (typeof options)[number]>();
    for (const item of options) if (!unique.has(item.id)) unique.set(item.id, item);
    return [...unique.values()];
  }

  function buildLibraryIndex() {
    return grades.flatMap((grade) => grade.branches.flatMap((branch) =>
      (branch.specializations.length ? branch.specializations.map((item) => item.id) : [undefined])
        .flatMap((specializationId) => listTeacherBooks({ gradeId: grade.id, branchId: branch.id, specializationId }))));
  }
  let libraryIndex: ReturnType<typeof buildLibraryIndex> | undefined;
  function getTeacherBook(id: string, context: CurriculumCoordinates = {}) {
    if (!Object.hasOwn(assignments, id)) return;
    return listTeacherBooks(context).find((item) => item.id === id) ??
      (libraryIndex ??= buildLibraryIndex()).find((item) => item.id === id);
  }
  function searchTeacherBooks(query: string) {
    const words = normalize(query.trim()).split(/\s+/).filter(Boolean);
    if (!words.length) return [];
    const matches = (libraryIndex ??= buildLibraryIndex()).filter((item) => {
      const text = normalize([item.book.title, ...item.path, ...(item.book.aliasesAr ?? [])].join(" "));
      return words.every((word) => text.includes(word));
    });
    return [...new Map(matches.map((item) => [item.id, item])).values()].slice(0, 20);
  }

  const getUnits = (selection: CurriculumCoordinates) => resolve(selection).selected?.book.units ?? [];
  return { academicYear, localDemo: tree.localDemo, getGrades, getTeachingSubjects, teachingPath, resolve, search, getUnits,
    normalizeLibraryScope, listTeacherBooks, getTeacherBook, searchTeacherBooks,
    getLessons: (selection: CurriculumCoordinates, unitId: string) => getUnits(selection).find((unit) => unit.id === unitId)?.lessons ?? [],
    lessonOptions: () => Object.values(books).flatMap((book) => book.units.flatMap((unit) => unit.lessons.map((lesson) =>
      ({ id: lesson.id, label: cleanArabic(lesson.title), context: cleanArabic(book.title) })))) };
}

export type CurriculumRepository = ReturnType<typeof makeCurriculumRepository>;
