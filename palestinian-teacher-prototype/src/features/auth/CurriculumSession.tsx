import { createContext, useContext } from "react";

export type CurriculumSession = { teacherId: string; activeScope?: string | null; saveActiveScope?: (scope: string) => Promise<void>; request: typeof fetch };
export const CurriculumSessionContext = createContext<CurriculumSession | null>(null);

export function useCurriculumSession() {
  return useContext(CurriculumSessionContext);
}
