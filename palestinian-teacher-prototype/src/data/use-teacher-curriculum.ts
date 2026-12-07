import type { DevelopmentGeneration } from './development-generation.ts';
import { withPilotIndex, type PilotIndex } from "./textbook-pilot.ts";
import { useEffect, useState } from "react";
import { useCurriculumSession, type CurriculumSession } from "../features/auth/CurriculumSession";
import { makeCurriculumRepository, type CurriculumRepository, type TeacherTree } from "./teacher-curriculum";
import type { TeachingChoice } from "./teaching-context";

type Shelf = { developmentGeneration?: DevelopmentGeneration; repository: CurriculumRepository; pilotBookId?: string; visualPilot?: boolean;
  paths: NonNullable<ReturnType<CurriculumRepository["teachingPath"]>>[] };
const shelves = new WeakMap<CurriculumSession, Promise<Shelf>>();
const options = new WeakMap<CurriculumSession, Promise<TeachingChoice[]>>();

function loadShelf(session: CurriculumSession) {
  let pending = shelves.get(session);
  if (!pending) {
    pending = session.request("/api/curriculum/my-books").then(async (response) => {
      if (!response.ok) throw Error("Curriculum unavailable");
      const { tree, pilot, paths, developmentGeneration } = await response.json() as { tree: TeacherTree; developmentGeneration?: DevelopmentGeneration; pilot?: PilotIndex; paths: Shelf["paths"] };
      return { developmentGeneration, repository: makeCurriculumRepository(pilot?.lessons.length ? withPilotIndex(tree, pilot) : tree),
        pilotBookId: pilot?.lessons.length ? pilot.bookEditionId : undefined, visualPilot: pilot?.visualPilot, paths };
    }).catch((error) => {
      shelves.delete(session);
      throw error;
    });
    shelves.set(session, pending);
  }
  return pending;
}

export function useTeacherCurriculum(enabled = true) {
  const session = useCurriculumSession();
  const [state, setState] = useState<Partial<Shelf> & { error?: boolean; session?: CurriculumSession }>({});
  useEffect(() => {
    if (!enabled || !session) return;
    let mounted = true;
    void loadShelf(session).then((value) => { if (mounted) setState({ ...value, session }); },
      () => { if (mounted) setState({ error: true, session }); });
    return () => { mounted = false; };
  }, [enabled, session]);
  return session === state.session ? state : {};
}

export function useTeachingChoices() {
  const session = useCurriculumSession();
  const [state, setState] = useState<{ choices?: TeachingChoice[]; error?: boolean }>({});
  useEffect(() => {
    if (!session) return;
    let pending = options.get(session);
    if (!pending) {
      pending = session.request("/api/curriculum/teaching-options").then(async (response) => {
        if (!response.ok) throw Error("Scope options unavailable");
        return response.json() as Promise<TeachingChoice[]>;
      });
      options.set(session, pending);
    }
    let mounted = true;
    void pending.then((choices) => { if (mounted) setState({ choices }); },
      () => { options.delete(session); if (mounted) setState({ error: true }); });
    return () => { mounted = false; };
  }, [session]);
  return state;
}
