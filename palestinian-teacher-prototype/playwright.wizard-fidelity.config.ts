import base from './playwright.books-fidelity.config';
import { defineConfig } from '@playwright/test';
export default defineConfig({...base,testMatch:'creation-wizard.spec.ts',testIgnore:[],timeout:60000,reporter:[['list'],['json',{outputFile:'test-results/wizard-fidelity-results.json'}]]});
