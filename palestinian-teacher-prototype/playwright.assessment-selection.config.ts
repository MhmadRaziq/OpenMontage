import base from './playwright.demo.config';
import {defineConfig} from '@playwright/test';
export default defineConfig({...base,testMatch:['assessment-selection.spec.ts','development-generation.spec.ts'],testIgnore:[],reporter:[['list']]});
