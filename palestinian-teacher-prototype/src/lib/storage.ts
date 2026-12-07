import { createHistory } from "./document-history.ts";
import type { Artifact, State } from "../types.ts";
import {
  initialSelection,
  resolve,
  scopeSnapshot,
} from "../data/curriculum.ts";
import { defaultConfig, generateArtifact } from "./generation.ts";
export const STORAGE_KEY = "teacher-prototype-v2";
export function initialState(): State {
  const scope = scopeSnapshot(initialSelection, [initialSelection.lessonId]);
  const artifacts = (["worksheet", "exam", "lesson_plan"] as const).map(
    (type, i) => ({
      ...generateArtifact(
        type,
        scope,
        defaultConfig(type, initialSelection.lessonId),
        "",
      ),
      createdAt: new Date(Date.now() - i * 86400000).toISOString(),
      saved: i === 0,
    }),
  );
  return {
    version: 2,
    profile: {
      name: "أحمد",
      school: "",
      teachingPairs: ["g7/math", "g8/science"],
    },
    remaining: 8,
    lastLesson: initialSelection,
    artifacts,
    documentHistories: Object.fromEntries(artifacts.map(a=>[a.id,createHistory(a)])),
  };
}
function storageKey(userId?: string) {
  return userId ? `${STORAGE_KEY}:${userId}` : STORAGE_KEY;
}
const emptyLesson = { gradeId: "", subjectId: "", semesterId: "", unitId: "", lessonId: "" };

export function readState(userId?: string, fixture = !userId): State {
  const fallback = (): State => fixture ? initialState() : {
    version: 2, lastLesson: emptyLesson, artifacts: [], remaining: 10, hasPickedLesson: false,
    ...(userId==='local-teacher-1'&&!fixture?{manualWorkspaceVersion:1}:{}),
    profile: { name: "", school: "", teachingPairs: [] },
  };
  try {
    const data = JSON.parse(localStorage.getItem(storageKey(userId)) || "null");
    if (
      data?.version !== 2 ||
      !Number.isInteger(data.remaining) ||
      data.remaining < 0 ||
      data.remaining > 10 ||
      typeof data.profile?.school !== "string" ||
      typeof data.profile.name !== "string" ||
      !Array.isArray(data.profile.teachingPairs) ||
      !Array.isArray(data.artifacts)
    )
      return fallback();
    if (
      data.artifacts.some(
        (a: Artifact) =>
          !a ||
          !a.id ||
          !["worksheet", "exam", "lesson_plan"].includes(a.type) ||
          typeof a.title !== "string" ||
          !Array.isArray(a.scope?.lessonLabels) ||
          !Array.isArray(a.questions) ||
          !Array.isArray(a.sections) ||
          a.questions.some(
            (q) =>
              !q ||
              !q.id ||
              typeof q.prompt !== "string" ||
              !Array.isArray(q.options) ||
              !Number.isFinite(q.marks) ||
              q.marks < 1,
          ),
      )
    )
      return fallback();
    if(!data.documentHistories || typeof data.documentHistories!=='object' || Array.isArray(data.documentHistories)) data.documentHistories={};
    // One-time owner-scoped transition from demo workspace to fresh manual testing.
    // Persist the marker with state so subsequent manual saves survive reloads.
    if(userId==='local-teacher-1' && !fixture && data.manualWorkspaceVersion!==1) {
      data.artifacts=[];data.documentHistories={};data.teacherPreferences=[];
      data.manualWorkspaceVersion=1;data.remaining=10;
      localStorage.setItem(storageKey(userId),JSON.stringify(data));
    }
    for (const artifact of data.artifacts as Artifact[]) {
      // Existing browser documents may already be edited; label their baseline honestly.
      data.documentHistories[artifact.id] ??= createHistory(artifact,'LEGACY');
    }
    // An unavailable last selection does not invalidate saved artifacts and their snapshots.
    if (!data.lastLesson || !Object.keys(emptyLesson).every((key) => typeof data.lastLesson[key] === "string") ||
        (fixture && !resolve(data.lastLesson).lesson)) {
      return { ...data, lastLesson: fixture ? initialSelection : emptyLesson, hasPickedLesson: false };
    }
    return data;
  } catch {
    return fallback();
  }
}
export function saveState(state: State, userId?: string) {
  localStorage.setItem(storageKey(userId), JSON.stringify(state));
}
export function commitGeneration(state: State, artifact: Artifact): State {
  if (state.artifacts.some((a) => a.id === artifact.id) || state.remaining <= 0)
    return state;
  return {
    ...state,
    remaining: state.remaining - 1,
    artifacts: [artifact, ...state.artifacts],
    documentHistories: {...state.documentHistories,[artifact.id]:createHistory(artifact)},
  };
}
