import {defineConfig} from '@playwright/test';
import base from './playwright.grade11-journey.config';
export default defineConfig({...base,testMatch:'practical-assessment-options.spec.ts',projects:base.projects!.filter(p=>['desktop','mobile'].includes(p.name!)).flatMap(p=>[p,{...p,name:p.name+'-dark'}]),outputDir:'test-results/exam-tool'});
