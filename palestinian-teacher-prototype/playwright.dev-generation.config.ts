import { defineConfig } from '@playwright/test';
import demo from './playwright.demo.config.ts';
// A separate temporary server/DB keeps generated test documents out of fidelity fixtures.
export default defineConfig({...demo,testIgnore:[],testMatch:'**/development-generation.spec.ts'});
