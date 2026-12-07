import base from './playwright.fidelity.config';
import { defineConfig } from '@playwright/test';
export default defineConfig({...base,testMatch:'books.spec.ts',testIgnore:[],use:{...base.use,baseURL:'http://127.0.0.1:5258'},webServer:{command:'npm run dev -- --port 5258 --strictPort',url:'http://127.0.0.1:5258',reuseExistingServer:false,env:{AI_PROVIDER:'mock',E2E_MOCK_ONLY:'1',ALLOW_EXTERNAL_TEXTBOOK_AI:'false',VITE_AUTH_TEST_MODE:'1',VITE_CURRICULUM_FIXTURE_MODE:'0',VITE_GENERATION_MODE:'mock'}}});
