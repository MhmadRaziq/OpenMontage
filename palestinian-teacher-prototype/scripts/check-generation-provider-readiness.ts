import { loadEnv } from "vite";
import { generationProviderReadiness, serverEnvPrefixes } from "../server/curriculum/provider-readiness.ts";

const env = loadEnv("development", process.cwd(), serverEnvPrefixes);
const readiness = generationProviderReadiness(env);
process.stdout.write(JSON.stringify(readiness, null, 2) + "\n");
if (readiness.status !== "PASS") process.exitCode = 1;
