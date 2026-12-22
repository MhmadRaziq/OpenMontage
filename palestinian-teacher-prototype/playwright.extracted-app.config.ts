import {defineConfig} from "@playwright/test";
export default defineConfig({
 testDir:"./tests/e2e",testMatch:["extracted-app.spec.ts"],grepInvert:/billing benefits use full row width/,workers:1,timeout:60000,
 outputDir:"test-results/extracted-app",use:{baseURL:"http://127.0.0.1:5210",viewport:{width:1440,height:1000},browserName:"chromium",launchOptions:{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE||undefined}},
 webServer:{command:"npm run dev -- --port 5210 --strictPort",url:"http://127.0.0.1:5210",reuseExistingServer:!process.env.CI,env:{VITE_AUTH_TEST_MODE:"1",VITE_CURRICULUM_FIXTURE_MODE:"1",VITE_GENERATION_MODE:"mock",LOCAL_TEACHER_DB:"/tmp/musanid-extracted-app.sqlite3"}},
});
