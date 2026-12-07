import { defineConfig } from "@playwright/test";
const mockOnly = process.env.E2E_MOCK_ONLY === "1";
const fixtureAccount = JSON.stringify({
  id: "fixture-existing", email: "teacher@example.test", name: "أحمد", avatar: "", provider: "google",
  setup: { role: "school_teacher", school: "", step: 4, completed: true, resource: null, teachingPairs: ["g7/math", "g8/science"] },
});
export default defineConfig({
  testDir: "./tests/e2e",
  testIgnore: mockOnly ? "**/real-provider.spec.ts" : undefined,
  timeout: 60_000,
  workers: 1,
  use: {
    browserName: "chromium",
    baseURL: "http://127.0.0.1:5188",
    storageState: {
      cookies: [],
      origins: [5188, 5189, 5191].map((port) => ({
        origin: `http://127.0.0.1:${port}`,
        localStorage: [{ name: "teacher-auth-fixture", value: fixtureAccount }],
      })),
    },
    viewport: { width: 1440, height: 900 },
    launchOptions: {
      executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE || undefined,
    },
  },
  webServer: [
    {command:"node --experimental-strip-types tests/fixtures/grade11-journey-server.ts",url:"http://127.0.0.1:5271",gracefulShutdown:{signal:"SIGTERM",timeout:5000}},
    {
      command: "npm run dev -- --port 5188 --strictPort",
      url: "http://127.0.0.1:5188",
      env: { VITE_AUTH_TEST_MODE: "1", VITE_CURRICULUM_FIXTURE_MODE: "1", VITE_GENERATION_MODE: "mock" },
    },
    {
      command: "npm run dev -- --port 5191 --strictPort",
      url: "http://127.0.0.1:5191",
      env: { VITE_AUTH_TEST_MODE: "1", VITE_CURRICULUM_FIXTURE_MODE: "0", VITE_GENERATION_MODE: "mock" },
    },
    {
      command: "node --experimental-strip-types tests/fixtures/local-profile-server.ts",
      url: "http://127.0.0.1:5243",
      gracefulShutdown: { signal: "SIGTERM", timeout: 5000 },
    },
    ...(!mockOnly
      ? [
          {
            command: "node --experimental-strip-types tests/fixtures/http.ts",
            port: 8791,
          },
          {
            command: "npm run dev -- --port 5189 --strictPort",
            url: "http://127.0.0.1:5189",
            env: { VITE_AUTH_TEST_MODE: "1", VITE_CURRICULUM_FIXTURE_MODE: "1", VITE_GENERATION_MODE: "real", GENERATION_PORT: "8791" },
          },
        ]
      : []),
  ],
});
