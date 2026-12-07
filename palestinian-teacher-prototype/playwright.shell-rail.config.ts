import base from './playwright.books-fidelity.config';
import {defineConfig} from '@playwright/test';
export default defineConfig({...base,testMatch:'shell-rail.spec.ts',testIgnore:[],timeout:60000,projects:base.projects!.filter(p=>!p.name!.includes('1536')&&!p.name!.includes('1920')),reporter:[['list'],['json',{outputFile:'test-results/shell-rail-results.json'}]]});
