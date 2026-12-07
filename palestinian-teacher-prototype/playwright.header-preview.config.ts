import base from './playwright.demo.config';import {defineConfig} from '@playwright/test';
export default defineConfig({...base,testMatch:'header-preview.spec.ts',testIgnore:[],reporter:[['list']]});
