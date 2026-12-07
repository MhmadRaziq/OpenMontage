import type { IncomingMessage } from "node:http";
import { isLocal, localIdentity } from "../local/session.ts";
import { cleanArabic, encodeTeachingPath, makeCurriculumRepository,
  type CurriculumCoordinates, type TeacherTree } from "../../src/data/teacher-curriculum.ts";

export type Principal = { id: string; local?: true; school?: string; teachingPairs: string[]; activeScope?: string | null; catalog?: TeacherTree };
export function teacherPrincipal({ fixture = false, local = localIdentity() } = {}) {
  return async (req: Pick<IncomingMessage, "headers"> & { socket: { remoteAddress?: string } }): Promise<Principal | null> => {
    // Legacy browser fixtures remain opt-in and never participate in local SQLite sessions.
    const value = fixture && isLocal(req) && req.headers["x-local-teacher-fixture"];
    if (typeof value === "string" && value.length < 8000) {
      try {
        const row = JSON.parse(decodeURIComponent(value)) as Principal;
        if (typeof row.id === "string" && row.id && Array.isArray(row.teachingPairs) &&
            row.teachingPairs.length <= 100 && row.teachingPairs.every((pair) => typeof pair === "string" && pair.length < 300))
          return { id: row.id, teachingPairs: row.teachingPairs };
      } catch { return null; }
    }
    return local.authenticate(req);
  };
}
export type Authenticate = ReturnType<typeof teacherPrincipal>;
type Scope = TeacherTree["grades"][number]["branches"][number];
type Term = Scope["semesters"][number];

export function getBooksForTeacher(tree: TeacherTree, teachingPairs: readonly string[]) {
  const repository = makeCurriculumRepository(tree);
  const paths = [...new Map(teachingPairs.flatMap((pair) => {
    const path = repository.teachingPath(pair);
    return path ? [[path.key, path] as const] : [];
  })).values()];
  const scopes = paths.map(({ coordinates }) => coordinates);
  const grades: TeacherTree["grades"] = [];
  const assignments: TeacherTree["assignments"] = {};
  const books: TeacherTree["books"] = {};
  const subjectIds = new Set<string>();
  for (const grade of tree.grades) {
    const branches = grade.branches.flatMap((branch) => {
      const matching = scopes.filter((scope) => scope.gradeId === grade.id &&
        (scope.branchId === branch.id || (!scope.branchId && branch.key === "general")));
      if (!matching.length) return [];
      function termsFor(options: readonly CurriculumCoordinates[]): Term[] {
        const terms = new Map<number, Term>();
        for (const { subjectId, ...scope } of options) {
          if (!subjectId) continue;
          for (const term of repository.resolve(scope).terms) {
            const subject = repository.resolve({ ...scope, semester: term.number, subjectId });
            if (!subject.subject) continue;
            subjectIds.add(subjectId);
            const entry = terms.get(term.number) ?? { number: term.number, label: term.label, subjects: [] };
            const ids = subject.bookChoices.map(({ id, book }) => {
              assignments[id] = { ...tree.assignments[id], provenance: [] };
              books[book.id] = book;
              return id;
            });
            entry.subjects.push({ id: subjectId, assignmentIds: ids, bookIds: [...new Set(ids.map((id) => assignments[id].bookEditionId))] });
            terms.set(term.number, entry);
          }
        }
        return [...terms.values()];
      }
      const specializations = branch.specializations.flatMap((specialization) => {
        const selected = matching.filter((scope) => scope.specializationId === specialization.id);
        return selected.length ? [{ ...specialization, semesters: termsFor(selected) }] : [];
      });
      return [{ ...branch, specializations, semesters: termsFor(matching.filter((scope) => !scope.specializationId)) }];
    });
    if (branches.length) grades.push({ ...grade, branches });
  }
  const unavailable = tree.unavailable.filter((row) => scopes.some((scope) =>
    repository.resolve(scope).grade?.grade === row.grade && repository.resolve(scope).branch?.id === row.branchId &&
    scope.subjectId === row.subjectId));
  return { tree: { ...(tree.localDemo ? { localDemo: tree.localDemo } : {}), academicYear: tree.academicYear, grades, books, assignments, unavailable,
    subjects: tree.subjects.filter((subject) => subjectIds.has(subject.id)) }, paths };
}

export function canTeacherAccessAssignment(tree: TeacherTree, assignmentId: string, selection?: CurriculumCoordinates) {
  if (!Object.hasOwn(tree.assignments, assignmentId)) return false;
  if (!selection) return true;
  return makeCurriculumRepository(tree).resolve({ ...selection, assignmentId }).selected?.id === assignmentId;
}

export function setupChoices(tree: TeacherTree) {
  const repository = makeCurriculumRepository(tree);
  return tree.grades.flatMap((grade) => grade.branches.flatMap((branch) => {
    const specializations = branch.specializations.length ? branch.specializations : [undefined];
    return specializations.flatMap((specialization) => {
      const scope = { gradeId: grade.id, branchId: branch.key === "general" ? undefined : branch.id,
        specializationId: specialization?.id };
      return repository.getTeachingSubjects(scope.gradeId, scope.branchId, scope.specializationId).flatMap((subject) => {
        const path = repository.teachingPath(encodeTeachingPath({ ...scope, subjectId: subject.id }));
        return path ? [{ ...path, grade: { id: grade.id, label: cleanArabic(grade.labelAr) },
          branch: scope.branchId && { id: branch.id, label: cleanArabic(branch.labelAr) },
          specialization: specialization && { id: specialization.id, label: cleanArabic(specialization.labelAr) }, subject }] : [];
      });
    });
  }));
}
