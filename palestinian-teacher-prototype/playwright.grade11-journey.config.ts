import {defineConfig} from '@playwright/test';
export default defineConfig({testDir:'tests/e2e',testMatch:'new-teacher-journey.spec.ts',timeout:120000,workers:1,retries:0,reporter:[['list']],use:{actionTimeout:10000,baseURL:'http://127.0.0.1:5271',browserName:'chromium',locale:'ar-PS',storageState:{cookies:[],origins:[]}},projects:[
 {name:'primary-893',use:{viewport:{width:893,height:648},deviceScaleFactor:2}},
 {name:'desktop',use:{viewport:{width:1440,height:1100}}},
 {name:'mobile',use:{viewport:{width:390,height:844}}},
 {name:'mobile-412',use:{viewport:{width:412,height:915}}},
 {name:'tablet-768',use:{viewport:{width:768,height:1024}}},
 {name:'tablet-1024',use:{viewport:{width:1024,height:900}}},
],webServer:{command:'node --experimental-strip-types tests/fixtures/grade11-journey-server.ts',url:'http://127.0.0.1:5271',gracefulShutdown:{signal:'SIGTERM',timeout:5000}}});
