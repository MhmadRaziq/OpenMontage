import {defineConfig} from '@playwright/test';
export default defineConfig({
  testDir:'./tests/e2e',
  testMatch:'fresh-account-fidelity.spec.ts',
  timeout:180000,
  workers:1,
  retries:0,
  reporter:'list',
  outputDir:'test-results/fresh-fidelity',
  use:{
    baseURL:'http://127.0.0.1:5271',
    browserName:'chromium',
    viewport:{width:893,height:648},
    deviceScaleFactor:2,
    locale:'ar-PS',
    timezoneId:'Asia/Hebron',
    colorScheme:'light',
    storageState:{cookies:[],origins:[]},
  },
  projects:[{name:'musaned-893',use:{viewport:{width:893,height:648},deviceScaleFactor:2}}],
  webServer:{
    command:'node --experimental-strip-types tests/fixtures/grade11-journey-server.ts',
    url:'http://127.0.0.1:5271',
    reuseExistingServer:false,
    gracefulShutdown:{signal:'SIGTERM',timeout:5000},
  },
});
