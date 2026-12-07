import base from './playwright.history.config';
import {defineConfig} from '@playwright/test';
export default defineConfig({...base,testMatch:['quick-edit.spec.ts','smart-history.spec.ts','generation-quality.spec.ts']});
