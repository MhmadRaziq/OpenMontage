import { defineConfig } from '@playwright/test';
const sizes = [[390,844],[412,915],[768,1024],[1024,768],[1280,800],[1440,1000],[1536,864],[1920,1080]];
export default defineConfig({testDir:'./tests/fidelity',testIgnore:['books.spec.ts','creation-wizard.spec.ts','shell-rail.spec.ts'],workers:1,timeout:45000,outputDir:'test-results/fidelity',
  reporter:[['list'],['json',{outputFile:'test-results/fidelity/results.json'}]],
  use:{baseURL:'http://127.0.0.1:5257',deviceScaleFactor:1,colorScheme:'light',locale:'ar-PS',timezoneId:'Asia/Hebron'},
  projects:['chromium','webkit'].flatMap(browserName=>sizes.map(([width,height])=>({name:`${browserName}-${width}x${height}`,use:{browserName:browserName as 'chromium'|'webkit',viewport:{width,height}}}))),
  webServer:{command:'npm run dev -- --port 5257 --strictPort',url:'http://127.0.0.1:5257',reuseExistingServer:false,
    env:{AI_PROVIDER:'mock',E2E_MOCK_ONLY:'1',ALLOW_EXTERNAL_TEXTBOOK_AI:'false',VITE_AUTH_TEST_MODE:'1',VITE_CURRICULUM_FIXTURE_MODE:'1',VITE_GENERATION_MODE:'mock',VITE_CAPTURED_SETUP:'1'}}
});
