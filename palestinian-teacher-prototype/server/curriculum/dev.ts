import { getBookForAssignment } from "./books.ts";
import { textbookRepository } from "./textbook.ts";
import { readFileSync } from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import { resolve, scopeSnapshot } from "../../src/data/curriculum.ts";
import { defaultConfig, generateArtifact } from "../../src/lib/generation.ts";
import type { GenerationInput } from "../../src/lib/generation-contract.ts";
import { validateRequest } from "../service.ts";
import { buildGenerationContext, estimateContext } from "./context.ts";
import { getLessonSources } from "./retrieval.ts";

export function curriculumDev(req: IncomingMessage, res: ServerResponse, next: () => void, allowRecovered = false) {
  const url = new URL(req.url ?? "/", "http://localhost");
  if (!["/__dev/curriculum", "/__dev/generation-preview", "/__dev/master-curriculum", "/__dev/curriculum-map", "/__dev/curriculum-status", "/__dev/curriculum-storage"].includes(url.pathname)) return next();
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  const send = (status: number, value: unknown) => {
    res.statusCode = status;
    res.end(JSON.stringify(value));
  };
  const host = req.headers.host ?? "";
  const localHost = /^(?:localhost|127\.0\.0\.1|\[::1\])(?::[0-9]+)?$/.test(host);
  const sameOrigin = !req.headers.origin || req.headers.origin === `http://${host}`;
  if (req.method !== "GET" || !localHost || !sameOrigin ||
      !["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(req.socket.remoteAddress ?? ""))
    return send(404, { error: "not_found" });
  if (url.pathname === "/__dev/curriculum-storage") {
    try {
      type StoredAssignment = {
        assignmentId: string | null; evidenceScopeId: string | null; grade: number;
        branch: string; title: string; semesterScope: string; workingCopyStatus: string;
        officialSourceVerified: boolean; currentApplicability: string; teacherSelectable: boolean;
        temporaryWorkingCopy: boolean; replacementNeeded: boolean; pageCount: number | null;
        actualPageCount: number | null; expectedPageCount: number | null; sourceUrl: string | null;
        officialUrl: string | null; sha256: string | null; availabilityStatus: string; bookEditionId?: string; physicalFile?: string; extractionStatus?: string;
      };
      const read = (file: string) =>
        JSON.parse(readFileSync(`curriculum-data/catalog/${file}.json`, "utf8")) as StoredAssignment[];
      let groundingEdition: string | undefined;
      let progress: { ready: number; total: number } | undefined;
      try {
        const repo = textbookRepository();
        const ready = repo.activeSources().length;
        if (ready) groundingEdition = repo.source.bookEditionId;
        progress = { ready, total: repo.lessons.length };
      } catch { /* The storage inspector also runs without a local pilot. */ }
      const rows = [...read("assignments"), ...read("recovery-scopes")].map((row) => ({
        id: row.assignmentId ?? row.evidenceScopeId,
        grade: row.grade, branch: row.branch, title: row.title, semesterScope: row.semesterScope,
        workingCopyStatus: row.workingCopyStatus, officialSourceVerified: row.officialSourceVerified,
        currentApplicability: row.currentApplicability, teacherSelectable: row.teacherSelectable,
        temporaryWorkingCopy: row.temporaryWorkingCopy, replacementNeeded: row.replacementNeeded,
        pageCount: row.pageCount, actualPageCount: row.actualPageCount, expectedPageCount: row.expectedPageCount,
        sourceUrl: row.sourceUrl, officialUrl: row.officialUrl, availabilityStatus: row.availabilityStatus,
        sha256: row.sha256, bookEditionId: row.bookEditionId, physicalFile: row.physicalFile,
        extractionStatus: row.extractionStatus,
        teacherBookVisible: !!row.assignmentId && !!getBookForAssignment(row.assignmentId),
        groundingReady: !!groundingEdition && groundingEdition === row.bookEditionId,
        reviewProgress: row.bookEditionId === "ps-edition-af90ad4f440bab1d9789" ? progress : undefined,
      }));
      const number = url.searchParams.get("page");
      if (number === null) return send(200, { rows, allowRecovered });
      if (!allowRecovered) return send(403, { error: "recovered_curriculum_disabled" });
      const row = rows.find((entry) => entry.id === url.searchParams.get("id"));
      const page = Number(number);
      if (!row?.temporaryWorkingCopy || !row.sha256?.match(/^[a-f0-9]{64}$/) ||
          !Number.isInteger(page) || page < 1 || page > (row.pageCount ?? 0))
        return send(404, { error: "recovered_page_unavailable" });
      const pages = readFileSync(`curriculum-data/catalog/recovered-editions/${row.sha256}/extracted/pages.jsonl`, "utf8");
      return send(200, JSON.parse(pages.split("\n")[page - 1]));
    } catch {
      return send(503, { error: "curriculum_storage_unavailable" });
    }
  }
  if (url.pathname === "/__dev/curriculum-status") {
    try {
      const data = JSON.parse(readFileSync("curriculum-final/TEACHER-LIBRARY-TREE.json", "utf8"));
      const seed = JSON.parse(readFileSync("curriculum-final/DATABASE-SEED.json", "utf8"));
      const books = Object.values(data.books) as { units: { lessons: { review?: string }[] }[] }[];
      const lessons = books.flatMap((book) => book.units.flatMap((unit) => unit.lessons));
      type Audit = { current_applicability: string; is_teacher_selectable: boolean; access_status: string };
      const counts: Record<string, number> = {};
      for (const row of seed.assignments as Audit[]) {
        const key = row.access_status === "BROKEN_OFFICIAL_NO_REPLACEMENT" ? "BROKEN" : row.current_applicability;
        counts[key] = (counts[key] ?? 0) + 1;
      }
      return send(200, { visible: Object.keys(data.assignments).length, books: books.length,
        grades: data.grades.length, paths: data.grades.reduce((total: number, grade: { branches: unknown[] }) => total + grade.branches.length, 0),
        specializations: seed.scopes.length, parsed: lessons.length, reviewed: lessons.filter((lesson) => lesson.review === "HUMAN_REVIEWED").length,
        broken: counts.BROKEN ?? 0, hidden: seed.assignments.filter((row: Audit) => !row.is_teacher_selectable).length, statuses: counts });
    } catch {
      return send(503, { error: "curriculum_status_unavailable" });
    }
  }
  if (["/__dev/master-curriculum", "/__dev/curriculum-map"].includes(url.pathname)) {
    try {
      const path = url.pathname === "/__dev/curriculum-map"
        ? "curriculum-map/DEV-MAP.json" : "curriculum-ingestion/curriculum-master.json";
      return send(200, JSON.parse(readFileSync(path, "utf8")));
    } catch {
      return send(503, { error: "master_catalog_unavailable" });
    }
  }
  try {
    const id = (key: string) => url.searchParams.get(key) ?? "";
    const selection = { gradeId: id("gradeId"), subjectId: id("subjectId"), semesterId: id("semesterId"), unitId: id("unitId"), lessonId: id("lessonId") };
    const resolved = resolve(selection);
    if (!resolved.lesson) return send(400, { error: "invalid_selection" });
    if (url.pathname === "/__dev/curriculum") {
      const [lesson] = getLessonSources(selection, [selection.lessonId], { allowDraft: true });
      return send(200, { ...lesson, book: resolved.semester?.books.find((book) => book.id === lesson.bookEditionId) });
    }
    const task = id("task") as GenerationInput["task"];
    if (!["worksheet", "exam", "lesson_plan"].includes(task)) return send(400, { error: "invalid_task" });
    const input = validateRequest({
      task, selection,
      config: {
        ...defaultConfig(task, selection.lessonId),
        lessonIds: url.searchParams.getAll("lesson"),
        instructions: id("instructions"),
      },
    });
    const context = buildGenerationContext(input);
    const artifact = generateArtifact(task, scopeSnapshot(selection, input.config.lessonIds), input.config, "");
    return send(200, { context, estimate: estimateContext(context), mockResult: { id: artifact.id, title: artifact.title, questionCount: artifact.questions.length, sectionCount: artifact.sections.length } });
  } catch (error) {
    return send(422, { error: error instanceof Error ? error.message : "invalid_request" });
  }
}
