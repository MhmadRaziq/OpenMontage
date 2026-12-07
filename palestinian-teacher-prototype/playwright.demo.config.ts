import { defineConfig } from '@playwright/test';
export default defineConfig({testDir:'./tests/demo',testIgnore:['**/development-generation.spec.ts','**/recent-responsive.spec.ts'],workers:1,timeout:60000,
 use:{baseURL:'http://127.0.0.1:5261',browserName:'chromium',locale:'ar-PS',timezoneId:'Asia/Hebron'},
 projects:[{name:'desktop',use:{viewport:{width:1440,height:900}}},{name:'mobile',use:{viewport:{width:390,height:844}}}],
 webServer:{command:'node --experimental-strip-types tests/fixtures/smartphone-demo-server.ts',url:'http://127.0.0.1:5261',reuseExistingServer:false,gracefulShutdown:{signal:'SIGTERM',timeout:5000}}
});
