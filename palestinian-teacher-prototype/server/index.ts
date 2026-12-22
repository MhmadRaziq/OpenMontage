import { openAI } from "./openai.ts";
import { createGenerationServer } from "./http.ts";
import { loadServerConfig, logAssessmentCanaryStartup } from "./curriculum/server-config.ts";
import { visualPilotSettings } from "./curriculum/visual-pilot.ts";
const port = Number(process.env.GENERATION_PORT || 8787);
const serverConfig = loadServerConfig(process.env);
logAssessmentCanaryStartup(serverConfig, process.env.NODE_ENV !== "production");
const provider = openAI(
  process.env.OPENAI_API_KEY,
  process.env.OPENAI_MODEL || "gpt-4.1-mini",
);
const visual = visualPilotSettings(process.env, process.env.NODE_ENV !== "production", false);
createGenerationServer(provider, serverConfig, visual).listen(port, "127.0.0.1", () =>
  console.log(`Generation API listening on 127.0.0.1:${port}`),
);
