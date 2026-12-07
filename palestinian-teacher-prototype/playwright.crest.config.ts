import base from './playwright.demo.config';
import {defineConfig} from '@playwright/test';
export default defineConfig({...base,testMatch:'exam-crest.spec.ts',testIgnore:[],reporter:[['list']]});
