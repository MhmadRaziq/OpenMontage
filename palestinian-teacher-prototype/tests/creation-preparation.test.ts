import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';import {join} from 'node:path';
import {prepareDevelopmentLessonPacks} from '../server/local/prepare-development-packs.ts';
import {grade11CatalogFixture} from './fixtures/grade11-catalog.ts';
import {developmentGrounding} from '../server/local/development-generation.ts';
import {defaultConfig} from '../src/lib/generation.ts';
import {defaultOpenAIModels} from '../server/openai-responses.ts';
import {visualDbPath} from '../server/local/visual-artifacts.ts';
import {openAIPilotStore} from '../server/local/openai-ledger.ts';
import {inspectGenerationReadiness} from '../server/curriculum/generation-readiness.ts';
import {packIdentity} from '../server/curriculum/grounding-pack.ts';
const catalog=grade11CatalogFixture(),fixture=JSON.parse(readFileSync('tests/fixtures/practical-four-scenarios.json','utf8'));
const lesson=fixture.packs[0],unit=catalog.outline.find(u=>u.lessons.some(l=>l.id===lesson.lessonId))!;
const principal={id:'local-teacher-1',local:true as const,teachingPairs:[catalog.pair,catalog.practical.pair],catalog:catalog.tree};
const request={task:'worksheet' as const,selection:{...catalog.coordinates,unitId:unit.id,lessonId:lesson.lessonId},config:defaultConfig('worksheet',lesson.lessonId)};
const scope=developmentGrounding(request,principal,true);
function setup(t:any){const dir=mkdtempSync(join(tmpdir(),'creation-preparation-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));const db=join(dir,'profile.sqlite3'),image=join(dir,'isolated.webp');writeFileSync(image,'FAKE_IMAGE_TEST_ONLY');let calls=0;
 const settings={authorizedExternalUse:true,allowUnreviewed:true,limits:{pages:36,images:36,chars:24000},cachedOpenAI:{models:defaultOpenAIModels,adapter:async()=>{calls++;return fixture.packs[0];}}};
 const sourceIO={prepare:async()=>({scope,path:join(dir,'source.json'),fingerprint:'test-source',source:{version:'grade11-image-source-v1',assignmentId:scope.provenance.assignmentId,bookEditionId:scope.provenance.bookEditionId,pdfSha256:scope.provenance.pdfSha256,lessonId:lesson.lessonId,authority:'rendered_pdf_page',profile:'balanced-1536',extractedTextIncluded:false,ocrIncluded:false,rightsStatus:scope.provenance.rightsStatus,currentApplicability:'CURRENT_UNCONFIRMED',humanApproved:false,pages:scope.pages.map(p=>({physicalPage:p.physicalPage,printedPage:p.printedPage,path:image,sha256:'test',width:1536,height:1536}))}}),verify:async()=>{}};
 return {db,settings,sourceIO,calls:()=>calls};
}
test('creation prepares a missing lesson once, validates it, and reuses the cached subject-owned pack',async t=>{
 const s=setup(t);await prepareDevelopmentLessonPacks(scope,principal,s.settings,s.db,s.sourceIO);
 assert.equal(s.calls(),1);const ready=inspectGenerationReadiness(scope,visualDbPath(s.db),{developmentOverride:true});assert.equal(ready.ready,true);
 await prepareDevelopmentLessonPacks(scope,principal,s.settings,s.db,s.sourceIO);assert.equal(s.calls(),1);
 const other=developmentGrounding({...request,selection:{...request.selection,...catalog.practical.coordinates}},principal,true);
 assert.equal(inspectGenerationReadiness(other,visualDbPath(s.db),{developmentOverride:true}).ready,false);
});
test('creation cannot prepare without external-use authorization; no provider or cache created',async t=>{
 const s=setup(t);await assert.rejects(prepareDevelopmentLessonPacks(scope,principal,{...s.settings,authorizedExternalUse:false},s.db,s.sourceIO),/external_use_not_authorized/);assert.equal(s.calls(),0);
});
test('invalid existing pack blocks preparation and remains unchanged',async t=>{
 const s=setup(t),id=packIdentity(scope,scope.lessons[0],scope.pages,defaultOpenAIModels.grounding),store=openAIPilotStore(visualDbPath(s.db));
 const invalid=JSON.stringify({...id,concepts:[],generatedAt:new Date().toISOString()});assert.ok(store.claim(id.key,'test'));store.store(id.key,'test',invalid);store.close();
 await assert.rejects(prepareDevelopmentLessonPacks(scope,principal,s.settings,s.db,s.sourceIO),/invalid_grounding_pack/);assert.equal(s.calls(),0);
 const check=openAIPilotStore(visualDbPath(s.db));assert.equal(check.read(id.key)?.payload,invalid);check.close();
});
test('mismatched lesson pages fail before the provider',async t=>{
 const s=setup(t),sourceIO={...s.sourceIO,prepare:async()=>{const prepared=await s.sourceIO.prepare();return {...prepared,source:{...prepared.source,pages:prepared.source.pages.slice(1)}};}};
 await assert.rejects(prepareDevelopmentLessonPacks(scope,principal,s.settings,s.db,sourceIO),/source_missing/);assert.equal(s.calls(),0);
});
