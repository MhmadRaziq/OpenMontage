import base from './playwright.demo.config';import {defineConfig} from '@playwright/test';
export default defineConfig({...base,testMatch:'document-workspace.spec.ts',testIgnore:[],reporter:[['list']]});
