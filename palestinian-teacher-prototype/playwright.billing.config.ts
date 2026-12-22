import {defineConfig} from "@playwright/test";
export default defineConfig({
 testDir:"./tests/e2e",testMatch:["extracted-app.spec.ts"],grep:/billing benefits use full row width/,workers:1,timeout:60000,
 outputDir:"test-results/billing",
 use:{baseURL:"http://127.0.0.1:5243",viewport:{width:1440,height:1000},browserName:"chromium",launchOptions:{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE||undefined}},
 webServer:{command:"node --experimental-strip-types tests/fixtures/local-profile-server.ts",url:"http://127.0.0.1:5243",reuseExistingServer:false,gracefulShutdown:{signal:"SIGTERM",timeout:5000}},
});
