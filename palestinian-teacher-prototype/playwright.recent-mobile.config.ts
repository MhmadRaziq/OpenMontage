import { defineConfig } from '@playwright/test';
import demo from './playwright.demo.config.ts';
export default defineConfig({...demo,testIgnore:[],testMatch:'**/recent-responsive.spec.ts',
 projects:[
  {name:'390',use:{viewport:{width:390,height:844}}},
  {name:'412',use:{viewport:{width:412,height:915}}},
  {name:'768',use:{viewport:{width:768,height:1024}}},
  {name:'1440',use:{viewport:{width:1440,height:1000}}},
 ]});
