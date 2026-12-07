import base from './playwright.history.config';
import {defineConfig} from '@playwright/test';
export default defineConfig({...base,testMatch:'generation-quality.spec.ts'});
