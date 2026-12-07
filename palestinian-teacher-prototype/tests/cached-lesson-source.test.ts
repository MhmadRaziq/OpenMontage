import assert from "node:assert/strict";
import test from "node:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { cachedLessonPackKeys } from "../server/curriculum/cached-lesson-source.ts";
import { openAIPilotStore } from "../server/local/openai-ledger.ts";
import { packIdentity } from "../server/curriculum/grounding-pack.ts";
import { syntheticGrounding, syntheticPack } from "./fixtures/synthetic-success.ts";
for (const scenario of ["valid", "missing", "unreviewed", "wrong-edition"] as const) test(`teacher cached-only source: ${scenario}`, t => {
  const dir=mkdtempSync(join(tmpdir(),"teacher-cache-")); t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const path=join(dir,"store.sqlite3");const store=openAIPilotStore(path);t.after(()=>store.close());
  const scope=syntheticGrounding();
  const identity=packIdentity(scope,scope.lessons[0]!,scope.pages,"gpt-6.1-terra");
  const p={...identity,...syntheticPack(),generatedAt:new Date().toISOString()};
  if(scenario!=="missing") {store.claim(p.key,"lease");store.store(p.key,"lease",JSON.stringify({...p,...(scenario==="wrong-edition"?{bookEditionId:"foreign"}:{})}));}
  const repo={getLessonReviewReadiness:()=>({lessonGroundingReady:scenario!=="unreviewed"})} as Parameters<typeof cachedLessonPackKeys>[2];
  if(scenario==="valid") assert.deepEqual(cachedLessonPackKeys(scope,path,repo),{[scope.lessons[0]!.id]:p.key});
  else assert.throws(()=>cachedLessonPackKeys(scope,path,repo),scenario==="unreviewed"?/source_unreviewed/:/cached_grounding_pack_missing/);
});

test('cached generation stays available after disposable Nuqta inputs are removed, while unreviewed lessons stay blocked', async () => {
  const { cachedLessonReady } = await import('../server/curriculum/cached-lesson-source.ts');
  const { textbookRepository } = await import('../server/curriculum/textbook.ts');
  const { visualDbPath } = await import('../server/local/visual-artifacts.ts');
  const repo = textbookRepository();
  assert.equal(repo.getLessonReviewReadiness('lesson-01-01').lessonGroundingReady, true);
  assert.equal(cachedLessonReady('lesson-01-01', visualDbPath(), repo), true);
  assert.equal(cachedLessonReady('lesson-01-02', visualDbPath(), repo), false);
  assert.equal(cachedLessonReady('lesson-01-01', '/nonexistent/cached-pack.sqlite3', repo), false);
  assert.equal(repo.activationReady(), false);
  assert.equal(repo.activeSources().length, 0);
});
