import { buildPromptEfficiencyReport, type PromptEfficiencyReport } from "../compiler/promptEfficiency.ts";
import { grade8ScienceCompiledPrompts } from "./compiled-prompts.ts";

export const grade8ScienceTokenEfficiencyReport: PromptEfficiencyReport = buildPromptEfficiencyReport(grade8ScienceCompiledPrompts);
