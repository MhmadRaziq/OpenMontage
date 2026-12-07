import base from './playwright.fidelity.config';
import {defineConfig} from '@playwright/test';
export default defineConfig({...base,testMatch:'smart-history.spec.ts',testIgnore:[],
 projects:base.projects!.filter(p=>['chromium-1440x1000','chromium-390x844'].includes(p.name)),
 reporter:[['list']],timeout:60000});
