import base from './playwright.history.config';
import {defineConfig} from '@playwright/test';
export default defineConfig({...base,testMatch:['preference-memory.spec.ts','smart-history.spec.ts']});
