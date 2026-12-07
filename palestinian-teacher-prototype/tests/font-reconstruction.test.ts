import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { test } from "node:test";
import { readReconstruction, projectProposals, validateReconstruction, type Reconstruction } from "../server/curriculum/reconstruction-dev.ts";
import { effectivePageText, sourceHash, type AuditedPage } from "../server/curriculum/text-review.ts";
import { textbookRepository } from "../server/curriculum/textbook.ts";

test("a same-numbered glyph in another font is isolated and a conflicting occurrence excludes its full key", () => {
  const result = spawnSync("python3", ["-c", `
import runpy
import sys; sys.path.insert(0, 'scripts')
m=runpy.run_path('scripts/reconstruct-pilot-fonts.py')
G=m['Glyph']
base=G(1,8,0,6481,913,913,2,10,10,0,0,'623')
target=G(2,8,3,6481,257,257,2,10,10,0,0,'627')
assert m['candidates']([base,target],{3:'FEFFFFFD'})[1]
foreign=G(2,8,3,6875,257,257,2,10,10,0,0,'627')
assert not m['candidates']([base,foreign],{3:'FEFFFFFD'})[1]
contradiction=G(3,8,4,6481,257,257,2,10,30,0,0,'627')
assert not m['candidates']([base,target,contradiction],{3:'FEFFFFFD',4:'FEFFFFFD'})[1]
assert m['page_reconstruction']('أ\\ufffc و\\ufffd', {
 'pdfPage':8, 'printedPage':None, 'rawText':'أ\\ufffd و\\ufffd', 'normalizedText':'أ\\ufffd و\\ufffd'
}) == ('أ و\\ufffd',[1])
assert m['page_reconstruction']('1\\ufffc2', {
 'pdfPage':8, 'printedPage':None, 'rawText':'1\\ufffd2', 'normalizedText':'1\\ufffd2'
}) == ('1\\ufffd2',[])
`], { encoding: "utf8", env: { ...process.env, PYTHONDONTWRITEBYTECODE: "1" } });
  assert.equal(result.status, 0, result.stderr);
});

const edition = "ps-edition-af90ad4f440bab1d9789";
const dir = `curriculum-data/catalog/lesson-spans/${edition}`;
const reviewSnapshot = () => ["reviewed/pages.jsonl", "review.json"].map(file => readFileSync(`${dir}/${file}`, "utf8"));
test("page 8 quotation reorders owned clusters while preserving the introduction and external blocks", () => {
  const repo = textbookRepository();
  const before = JSON.parse(readFileSync(`${dir}/reconstructed/page8-intro-layout.json`, "utf8"));
  const after = JSON.parse(readFileSync(`${dir}/reconstructed/page8-quotation-layout.json`, "utf8"));
  const candidate = readReconstruction(edition,repo.audited[7])!;
  const [start,end] = after.scope;
  const suffix = before.text.slice(end);
  // Freeze the previously verified introduction-bearing parent candidate.
  assert.equal(before.textHash, "5f99f5ea457fd73ff646c2293b70fbcbe32cf3857f338faf519ddb09ce296183");
  assert.equal(after.baseHash,before.textHash);
  assert.equal(after.visualLines,8);
  assert.equal(after.text.slice(0,start),before.text.slice(0,start));
  assert.equal(after.text.slice(-suffix.length),suffix);
  const quote = after.text.slice(start,after.text.length-suffix.length);
  assert.equal(quote.split("\n").length,8);
  assert.match(quote,/مُوحِلـة/u);
  assert.match(quote,/فشـاهدتُ/u);
  assert.match(quote,/خضـراءُ/u);
  assert.match(quote,/1674م/u);
  assert.equal((after.text.match(/\p{M}/gu)??[]).length,69);
  assert.doesNotMatch(after.text,/(?:^|\s)\p{M}/u);
  assert.deepEqual(Array.from(String(after.text)).filter(c=>!/\s/u.test(c)).sort(),Array.from(String(before.text)).filter(c=>!/\s/u.test(c)).sort());
  const clusters = (text: string, ids: number[]) => {
    const result: number[][]=[];
    Array.from(text).forEach((c,i)=>{
      if (/\s/u.test(c)) return;
      if (/\p{M}/u.test(c)) result[result.length-1].push(ids[i]);
      else result.push([ids[i]]);
    });
    return result.sort((a,b)=>a[0]-b[0]);
  };
  assert.deepEqual(clusters(after.text,after.sourceIndices),clusters(before.text,before.sourceIndices));
  assert.ok(candidate.reconstructedText.includes(quote));
  assert.ok(candidate.issues.includes("NEEDS_LAYOUT_REVIEW"));
});
test("page 8 final target layers preserve both verified blocks and every owned cluster", () => {
  const reviewBefore = reviewSnapshot();
  const repo = textbookRepository();
  const load = (block: string) => JSON.parse(readFileSync(`${dir}/reconstructed/page8-${block}-layout.json`, "utf8"));
  const initial = load("quotation");
  assert.equal(initial.textHash, "6a5a958003fe6edfa1f0abe7f00709039adbfbdab9ea7e7763cdd5120d0ad0c7");
  let parent = initial;
  const ownedClusters = (text: string, indices: number[]) => {
    const groups: number[][] = [];
    Array.from(text).forEach((c, i) => {
      if (/\s/u.test(c)) return;
      if (/\p{M}/u.test(c)) groups[groups.length - 1].push(indices[i]);
      else groups.push([indices[i]]);
    });
    return groups.sort((a, b) => a[0] - b[0]);
  };
  for (const block of ["question1", "question2", "activity", "number"]) {
    const next = load(block), [start, end] = next.scope;
    assert.equal(next.baseHash, parent.textHash);
    assert.equal(next.visualLines, 1);
    assert.equal(next.text.slice(0, start), parent.text.slice(0, start));
    const suffix = parent.text.slice(end);
    assert.equal(next.text.slice(next.text.length - suffix.length), suffix);
    assert.deepEqual(ownedClusters(next.text, next.sourceIndices), ownedClusters(initial.text, initial.sourceIndices));
    assert.equal((next.text.match(/\p{M}/gu) ?? []).length, 69);
    assert.doesNotMatch(next.text, /(?:^|\s)\p{M}/u);
    assert.deepEqual(Array.from(String(next.text)).filter(c => !/\s/u.test(c)).sort(),
      Array.from(String(initial.text)).filter(c => !/\s/u.test(c)).sort());
    parent = next;
  }
  for (const block of ["intro", "quotation"]) {
    const layer = load(block), prior = block === "intro" ?
      JSON.parse(readFileSync(`${dir}/reconstructed/page8-graphemes.json`, "utf8")) : load("intro");
    const suffix = prior.text.slice(layer.scope[1]);
    const protectedText = layer.text.slice(layer.scope[0], layer.text.length - suffix.length);
    assert.ok(parent.text.includes(protectedText));
  }
  const result = readReconstruction(edition, repo.audited[7])!;
  assert.equal(result.reconstructedTextHash, parent.textHash);
  assert.ok(result.issues.includes("NEEDS_LAYOUT_REVIEW"));
  // A genuine later human approval must survive diagnostic/read-only loading.
  assert.deepEqual(reviewSnapshot(), reviewBefore);
  assert.equal(repo.approvals["lesson-01-01"].textApproved, true);
});

test("page 8 questions and activity heading have PDF order, intact words and bracketed numerals", () => {
  const text = readReconstruction(edition, textbookRepository().audited[7])!.reconstructedText;
  assert.match(text, /١- لم يكن \(ليفينهوك\) عالِماً مختصّاً/u);
  assert.match(text, /نشاط \(1\) اكتشاف/u);
  assert.match(text, /الكائنات الحيّة الدقيقة في عيّنة الماء؟/u);
  assert.doesNotMatch(text, /الح يّة|ع يّنة/u);
  assert.equal(text.split("\n")[1].trim(), "(1)");
});

test("geometry ordering keeps numeric parentheses atomic and joins mark-segmented word fragments", () => {
  const run = spawnSync("python3", ["-c", `
import sys;sys.path.insert(0,'scripts')
from pdf_layout_order import logical_units,printed_space_between
def unit(text,x,identity):return dict(text=text,indices=[identity],glyph=dict(x=x,y=10,dx=5,font=1))
# Source extraction ordering is unrelated to geometric reading order.
units=[unit(')',5,3),unit('1',10,2),unit('(',15,1),unit('س',25,0)]
ordered=logical_units(units)
assert ''.join(u['text'] for u in ordered)=='س(1)'
assert [u['indices'] for u in ordered]==[[0],[1],[2],[3]]
# A nonnumeric parenthesis sequence is not treated as an LTR number token.
assert ''.join(u['text'] for u in logical_units([unit('(',20,0),unit('ب',15,1),unit(')',10,2)]))=='(ب)'
base=unit('يّة',10,1);left=unit('ح',15,0)
assert not printed_space_between(left['glyph'],base['glyph'],[],10)
assert left['text']+base['text']=='حيّة'
assert printed_space_between(left['glyph'],base['glyph'],[dict(x=12,y=10)],10)
`], { encoding: "utf8", env: { ...process.env, PYTHONDONTWRITEBYTECODE: "1" } });
  assert.equal(run.status, 0, run.stderr);
});
test("page 8 intro reorders source-owned clusters into four lines without changing other content", () => {
  const repo = textbookRepository();
  const before = JSON.parse(readFileSync(`${dir}/reconstructed/page8-graphemes.json`, "utf8"));
  const layout = JSON.parse(readFileSync(`${dir}/reconstructed/page8-intro-layout.json`, "utf8"));
  const candidate = readReconstruction(edition, repo.audited[7])!;
  const [start,end] = layout.scope;
  assert.equal(layout.baseHash, before.textHash);
  assert.equal(layout.visualLines, 4);
  assert.equal(layout.text.slice(0,start), before.text.slice(0,start));
  const suffix = before.text.slice(end);
  assert.equal(layout.text.slice(-suffix.length), suffix);
  const intro = layout.text.slice(start,layout.text.length-suffix.length);
  assert.equal(intro.split("\n").length,4);
  assert.match(intro, /\(250\)/);
  assert.match(intro, /نـصّ الرسـالة/);
  assert.match(intro, /أجـبْ/);
  assert.doesNotMatch(candidate.reconstructedText, /(?:^|\s)\p{M}/u);
  assert.deepEqual(Array.from(String(layout.text)).filter(c=>!/\s/u.test(c)).sort(), Array.from(String(before.text)).filter(c=>!/\s/u.test(c)).sort());
  const clusters = (text: string, indices: number[]) => {
    const result: number[][] = [];
    Array.from(text).forEach((c,i) => {
      if (/\s/u.test(c)) return;
      if (/\p{M}/u.test(c)) result[result.length-1].push(indices[i]);
      else result.push([indices[i]]);
    });
    return result.sort((a,b)=>a[0]-b[0]);
  };
  assert.deepEqual(clusters(layout.text,layout.sourceIndices),clusters(before.text,before.sourceIndices));
  assert.ok(candidate.issues.includes("NEEDS_LAYOUT_REVIEW"));
});
test("fatha ink bounds reject alternatives and preserve all verified owners", () => {
  const result = spawnSync("python3", ["-c", `
import json,runpy,copy
from pathlib import Path
m=runpy.run_path('scripts/pilot-graphemes.py');f=Path('${dir}')
def g(i,font,x,y,text,box,region=1):return dict(id=i,font=font,x=x,y=y,dx=0,text=text,ink=dict(box=box,region=region))
mark=g(1,6481,2.5,6.403,'َ',[2,0,4,1])
owner=g(2,6481,0,0,'ي',[0,2,9,10])
bad=g(3,6481,8,0,'م',[8,0,12,5])
assert m['attach']([mark,owner,bad])[1][0]['baseId']==2
for alternatives in ([bad],[dict(owner,font=6875)],[dict(owner,ink=dict(box=[0,2,9,10],region=2))]):
 try:m['attach']([mark,*alternatives])
 except ValueError:pass
 else:raise AssertionError('False owner accepted')
try:m['attach']([mark,owner,dict(owner,id=4)])
except ValueError as e:assert 'Ambiguous' in str(e)
else:raise AssertionError('Equal owners accepted')
pages=json.loads((f/'reconstructed/grapheme-diagnostic.json').read_text())
evidence=json.loads((f/'font-recovery/page13-fatha-geometry.json').read_text())
for page in (8,9,10,11,12,14):
 glyphs=copy.deepcopy(next(r['glyphs'] for r in pages if r['page']==page))
 for sample in evidence['verifiedSameFontFatha']:
  if sample['page']!=page:continue
  for glyph in glyphs:
   for part in ('mark','base'):
    if glyph['id']==sample[part]['id']:glyph['ink']=sample[part]
 actual=[(a['mark']['id'],a['baseId']) for a in m['attach'](glyphs)[1]]
 saved=json.loads((f/('reconstructed/page14-layout.json' if page==14 else f'reconstructed/page{page}-graphemes.json')).read_text())
 assert actual==[(a['mark']['id'],a['baseId']) for a in saved['markAttachments']]
`], { encoding: "utf8", env: { ...process.env, PYTHONDONTWRITEBYTECODE: "1" } });
  assert.equal(result.status, 0, result.stderr);
  const repo = textbookRepository();
  const base = JSON.parse(readFileSync(`${dir}/reconstructed/pages.jsonl`, "utf8").split("\n")[12]) as Reconstruction;
  const candidate = readReconstruction(edition, repo.audited[12])!;
  const audit = JSON.parse(readFileSync(`${dir}/reconstructed/page13-graphemes.json`, "utf8"));
  assert.equal(audit.combiningBefore, 46);
  assert.equal(audit.combiningAfter, 46);
  assert.equal(audit.identityFailures, 0);
  assert.equal(audit.detachedAfter, 0);
  assert.equal(audit.markAttachments.find((a: { mark: { id: number } }) => a.mark.id === 14455).baseId, 14456);
  assert.equal(candidate.reconstructedText.replace(/[\p{M}\s]/gu, ""),base.reconstructedText.replace(/[\p{M}\s]/gu, ""));
  assert.deepEqual(Array.from(candidate.reconstructedText).filter(c=>!/\s/u.test(c)).sort(),Array.from(base.reconstructedText).filter(c=>!/\s/u.test(c)).sort());
  assert.ok(candidate.issues.includes("NEEDS_LAYOUT_REVIEW"));
});
test("page 13 rejects the fatha outside the verified vertical bound without changing its candidate", () => {
  const repo = textbookRepository();
  const diagnostic = JSON.parse(readFileSync(`${dir}/reconstructed/page13-grapheme-blocker.json`, "utf8"));
  const base = JSON.parse(readFileSync(`${dir}/reconstructed/pages.jsonl`, "utf8").split("\n")[12]) as Reconstruction;
  assert.equal((base.reconstructedText.match(/(?:^|\s)\p{M}/gu) ?? []).length, 36);
  assert.equal(diagnostic.mark.id, 14455);
  assert.equal(diagnostic.mark.text, "َ");
  assert.equal(diagnostic.candidateCreated, false);
  assert.equal(diagnostic.status, "UNRESOLVED_MARK_ATTACHMENT");
  assert.notEqual(readReconstruction(edition, repo.audited[12])!.reconstructedTextHash, base.reconstructedTextHash);
  assert.ok(base.issues.includes("NEEDS_LAYOUT_REVIEW"));
  const result = spawnSync("python3", ["-c", `
import runpy
m=runpy.run_path('scripts/pilot-graphemes.py')
glyphs=[dict(id=14455,font=6481,x=447.255,y=107.993,dx=0,text='َ'),dict(id=14456,font=6481,x=444.765,y=101.590,dx=8.721,text='ي')]
try:m['attach'](glyphs)
except ValueError as e:assert str(e)=='Unresolved mark 14455'
else:raise AssertionError('Out-of-bound attachment accepted')
`], { encoding: "utf8", env: { ...process.env, PYTHONDONTWRITEBYTECODE: "1" } });
  assert.equal(result.status, 0, result.stderr);
});
test("page 10 fails closed when its marked base cannot be transferred without a layout guess", () => {
  const repo = textbookRepository();
  const base = JSON.parse(readFileSync(`${dir}/reconstructed/pages.jsonl`, "utf8").split("\n")[9]) as Reconstruction;
  const diagnostic = JSON.parse(readFileSync(`${dir}/reconstructed/page10-grapheme-blocker.json`, "utf8"));
  assert.equal((base.reconstructedText.match(/(?:^|\s)\p{M}/gu) ?? []).length, 72);
  assert.equal(diagnostic.candidateCreated, false);
  assert.match(diagnostic.error, /AMBIGUOUS_MARK_ATTACHMENT/);
  assert.deepEqual(diagnostic.candidateMatches, []);
  assert.equal(diagnostic.geometryBaseIndex, 809);
  assert.equal(diagnostic.baseHash, base.reconstructedTextHash);
  // Historical blocker remains auditable; the later identity candidate supersedes it.
  assert.notEqual(readReconstruction(edition, repo.audited[9])!.reconstructedTextHash, base.reconstructedTextHash);
  assert.ok(base.issues.includes("NEEDS_NOTATION_REVIEW"));
  const result = spawnSync("python3", ["-c", `
import runpy
m=runpy.run_path('scripts/repair-page8-graphemes.py')
try: m['transfer']('أضِف إلى', 'فإلىأض')
except ValueError as e: assert 'AMBIGUOUS_MARK_ATTACHMENT' in str(e)
else: raise AssertionError('Unverifiable owner accepted')
`], { encoding: "utf8", env: { ...process.env, PYTHONDONTWRITEBYTECODE: "1" } });
  assert.equal(result.status, 0, result.stderr);
});
test("grapheme layout keeps marks on bases and preserves mixed LTR runs", () => {
  const result = spawnSync("python3", ["-c", `
import runpy, unicodedata as u
m=runpy.run_path('scripts/pilot-graphemes.py')
for mark in ['َ','ِ','ُ','ْ','ً','ٍ','ٌ','ٰ','َّ','ُّ','ِّ']:
 text=u.normalize('NFC','ب'+mark)
 assert m['clusters'](text)==[text]
 assert m['visual_to_logical']('تِ'+text)==text+'تِ'
assert m['visual_to_logical']('123 بَ')=='بَ 123'
assert m['visual_to_logical']('H2O بُ')=='بُ H2O'
def g(i,x,text):return dict(id=i,font=1,x=x,y=20,dx=5,text=text)
b,d=m['attach']([g(1,10,'ب'),g(2,10.2,'ُّ'),g(3,20,'ت')])
assert b[0]['marks']==['ُّ'] and b[1]['marks']==[]
assert d[0]['baseId']==1
`], { encoding: "utf8", env: { ...process.env, PYTHONDONTWRITEBYTECODE: "1" } });
  assert.equal(result.status, 0, result.stderr);
  const repo = textbookRepository();
  const text = readReconstruction(edition, repo.audited[13])!.reconstructedText;
  assert.match(text, /صمّمْ/u);
  assert.match(text, /التعـرُّف/u);
  assert.doesNotMatch(text, /(?:^|\s)\p{M}/u);
});
test("page-specific visual grouping preserves LTR runs and separates nearby semantic blocks", () => {
  const result = spawnSync("python3", ["-c", `
import runpy
m=runpy.run_path('scripts/page14-layout.py')
assert m['rtl_visual']('123 مولع') == 'علوم 123'
assert m['rtl_visual']('H2O مولع') == 'علوم H2O'
def w(x,y,t,b): return dict(x=x,y=y,right=x+10,text=t,block=b)
lines=m['group']([w(10,40,'سرد','body'),w(10,10,'ةروص','caption'),w(40,40,'ناونع','body'),w(10,11,'لودج','table')])
assert len(lines)==3
assert lines[-1]['text']=='عنوان درس'
assert {l['block'] for l in lines}=={'body','caption','table'}
`], { encoding: "utf8", env: { ...process.env, PYTHONDONTWRITEBYTECODE: "1" } });
  assert.equal(result.status, 0, result.stderr);
});
test("page 14 layout groups visual lines while retaining every source character and review flags", () => {
  const repo = textbookRepository();

  const result = readReconstruction(edition, repo.audited[13])!;
  assert.equal(result.reconstructedText.split("\n").length, 11);
  assert.match(result.reconstructedText.split("\n")[1], /^خـلال/);
  assert.match(result.reconstructedText.split("\n").at(-1)!, /^كيف/);
  assert.doesNotMatch(result.reconstructedText, /\uFFFD/u);
  assert.equal(result.reconstructedTextHash, sourceHash(result.reconstructedText));
  assert.ok(result.issues.includes("NEEDS_LAYOUT_REVIEW"));
  assert.equal(repo.audited[13].reviewStatus, "HUMAN_REVIEWED");
});
test("page 12 transfers 37 marks by source identity while preserving notation and layout flags", () => {
  const repo = textbookRepository();
  const base = JSON.parse(readFileSync(`${dir}/reconstructed/pages.jsonl`, "utf8").split("\n")[11]) as Reconstruction;
  const audit = JSON.parse(readFileSync(`${dir}/reconstructed/page12-graphemes.json`, "utf8"));
  const candidate = readReconstruction(edition, repo.audited[11])!;
  assert.equal((base.reconstructedText.match(/(?:^|\s)\p{M}/gu) ?? []).length, 31);
  assert.equal(audit.detachedBefore, 31);
  assert.equal(audit.detachedAfter, 0);
  assert.equal(audit.combiningBefore, 37);
  assert.equal(audit.combiningAfter, 37);
  assert.equal(audit.identityFailures, 0);
  assert.equal(audit.identities.length, 37);
  assert.equal(audit.markAttachments.length, 37);
  for (const identity of audit.identities) {
    assert.equal(base.reconstructedText[identity.fontCandidateSourceIndex], identity.unicode);
    const target = audit.sourceIndices.indexOf(identity.fontCandidateSourceIndex);
    assert.ok(target >= 0);
    assert.equal(audit.text[target], identity.unicode);
  }
  assert.equal(candidate.reconstructedText.replace(/[\p{M}\s]/gu, ""), base.reconstructedText.replace(/[\p{M}\s]/gu, ""));
  assert.deepEqual(Array.from(candidate.reconstructedText).filter(c => !/\s/u.test(c)).sort(), Array.from(base.reconstructedText).filter(c => !/\s/u.test(c)).sort());
  assert.deepEqual(candidate.reconstructedText.match(/[0-9]+|[A-Za-z]+|[×÷=+−⁰-⁹₀-₉]/gu),base.reconstructedText.match(/[0-9]+|[A-Za-z]+|[×÷=+−⁰-⁹₀-₉]/gu));
  assert.doesNotMatch(candidate.reconstructedText, /(?:^|\s)\p{M}/u);
  assert.ok(candidate.issues.includes("NEEDS_LAYOUT_REVIEW"));
  assert.ok(candidate.issues.includes("NEEDS_NOTATION_REVIEW"));
  assert.equal(candidate.pdfPage, 12);
});
test("page 11 transfers all 46 marks by stable glyph identity and retains layout review", () => {
  const repo = textbookRepository();
  const base = JSON.parse(readFileSync(`${dir}/reconstructed/pages.jsonl`, "utf8").split("\n")[10]) as Reconstruction;
  const audit = JSON.parse(readFileSync(`${dir}/reconstructed/page11-graphemes.json`, "utf8"));
  const candidate = readReconstruction(edition, repo.audited[10])!;
  assert.equal((base.reconstructedText.match(/(?:^|\s)\p{M}/gu) ?? []).length, 36);
  assert.equal(audit.detachedBefore, 36);
  assert.equal(audit.detachedAfter, 0);
  assert.equal(audit.combiningBefore, 46);
  assert.equal(audit.combiningAfter, 46);
  assert.equal(audit.identityFailures, 0);
  assert.equal(audit.identities.length, 45);
  assert.equal(audit.markAttachments.length, 45);
  for (const identity of audit.identities) {
    assert.equal(base.reconstructedText[identity.fontCandidateSourceIndex], identity.unicode);
    const target = audit.sourceIndices.indexOf(identity.fontCandidateSourceIndex);
    assert.ok(target >= 0);
    assert.equal(audit.text[target], identity.unicode);
  }
  assert.equal(candidate.reconstructedText.replace(/[\p{M}\s]/gu, ""), base.reconstructedText.replace(/[\p{M}\s]/gu, ""));
  assert.deepEqual(Array.from(candidate.reconstructedText).filter(c => !/\s/u.test(c)).sort(), Array.from(base.reconstructedText).filter(c => !/\s/u.test(c)).sort());
  assert.doesNotMatch(candidate.reconstructedText, /(?:^|\s)\p{M}/u);
  assert.ok(candidate.issues.includes("NEEDS_LAYOUT_REVIEW"));
  assert.equal(candidate.pdfPage, 11);
});
test("stable glyph identity survives reordered candidate positions and repairs all page-10 marks", () => {
  const result = spawnSync("python3", ["-c", `
import runpy
m=runpy.run_path('scripts/pilot-graphemes.py')
attachments=[dict(baseId=11962,mark=dict(id=11961,text='ِ'))]
assert m['place_marks_by_identity']('CِDAB',[2,4,3,0,1],{11962:1},attachments)=='CDABِ'
try:m['place_marks_by_identity']('BB',[1,1],{11962:1},attachments)
except ValueError:pass
else:raise AssertionError('Duplicate source identity accepted')
`], { encoding: "utf8", env: { ...process.env, PYTHONDONTWRITEBYTECODE: "1" } });
  assert.equal(result.status, 0, result.stderr);
  const repo = textbookRepository();
  const base = JSON.parse(readFileSync(`${dir}/reconstructed/pages.jsonl`, "utf8").split("\n")[9]) as Reconstruction;
  const audit = JSON.parse(readFileSync(`${dir}/reconstructed/page10-graphemes.json`, "utf8"));
  const candidate = readReconstruction(edition, repo.audited[9])!;
  const identity = audit.identities.find((x: { glyphId: number }) => x.glyphId === 11962);
  assert.ok(identity);
  assert.equal(base.reconstructedText[identity.fontCandidateSourceIndex], "ض");
  const target = audit.sourceIndices.indexOf(identity.fontCandidateSourceIndex);
  assert.equal(audit.text[target], "ض");
  assert.equal(audit.text[target + 1], "ِ");
  assert.equal(audit.markAttachments.find((x: { mark: { id: number } }) => x.mark.id === 11961).baseId, 11962);
  assert.equal(audit.identityFailures, 0);
  assert.equal(audit.combiningBefore, 86);
  assert.equal(audit.combiningAfter, 86);
  assert.equal(audit.detachedAfter, 0);
  assert.equal(candidate.reconstructedText.replace(/[\p{M}\s]/gu, ""), base.reconstructedText.replace(/[\p{M}\s]/gu, ""));
  assert.deepEqual(Array.from(candidate.reconstructedText).filter(c => !/\s/u.test(c)).sort(), Array.from(base.reconstructedText).filter(c => !/\s/u.test(c)).sort());
  assert.doesNotMatch(candidate.reconstructedText, /(?:^|\s)\p{M}/u);
  assert.ok(candidate.issues.includes("NEEDS_NOTATION_REVIEW"));
});
test("page 9 keeps notation review while preserving all 75 marks and base order", () => {
  const repo = textbookRepository();
  const base = JSON.parse(readFileSync(`${dir}/reconstructed/pages.jsonl`, "utf8").split("\n")[8]) as Reconstruction;
  const candidate = readReconstruction(edition, repo.audited[8])!;
  const audit = JSON.parse(readFileSync(`${dir}/reconstructed/page9-graphemes.json`, "utf8"));
  assert.equal((base.reconstructedText.match(/(?:^|\s)\p{M}/gu) ?? []).length, 58);
  assert.equal(audit.detachedBefore, 58);
  assert.equal(audit.detachedAfter, 0);
  assert.equal(audit.combiningBefore, 75);
  assert.equal(audit.combiningAfter, 75);
  assert.equal(audit.ambiguous + audit.unresolved, 0);
  assert.equal(audit.markAttachments.length, 71);
  assert.equal(audit.identityTransfer.length, 75);
  assert.equal(candidate.reconstructedText.replace(/[\p{M}\s]/gu, ""), base.reconstructedText.replace(/[\p{M}\s]/gu, ""));
  assert.deepEqual(Array.from(candidate.reconstructedText).filter(c => !/\s/u.test(c)).sort(),
    Array.from(base.reconstructedText).filter(c => !/\s/u.test(c)).sort());
  assert.doesNotMatch(candidate.reconstructedText, /(?:^|\s)\p{M}/u);
  assert.ok(candidate.issues.includes("NEEDS_NOTATION_REVIEW"));
  assert.equal(candidate.pdfPage, 9);
});
test("page 8 preserves all marks and base order while transferring geometry-backed ownership", () => {
  const rows = readFileSync(`${dir}/reconstructed/pages.jsonl`, "utf8").trimEnd().split("\n").map((s) => JSON.parse(s) as Reconstruction);
  const prior = JSON.parse(readFileSync(`${dir}/reconstructed/page8-graphemes.json`, "utf8"));
  const candidate = { ...rows[7], reconstructedText: prior.text };
  const artifact = JSON.parse(readFileSync(`${dir}/reconstructed/page8-graphemes.json`, "utf8")) as {
    detachedBefore: number; detachedAfter: number; combiningBefore: number; combiningAfter: number;
    ambiguous: number; unresolved: number; identityTransfer: unknown[]; markAttachments: { mark: { text: string }; baseId: number }[];
  };
  const marks = (s: string) => Array.from(s).filter((c) => /\p{M}/u.test(c));
  const bare = (s: string) => s.replace(/[\p{M}\s]/gu, "");
  assert.equal((rows[7].reconstructedText.match(/(?:^|\s)\p{M}/gu) ?? []).length, 51);
  assert.equal(artifact.detachedBefore, 51);
  assert.equal(artifact.detachedAfter, 0);
  assert.equal(artifact.combiningBefore, 69);
  assert.equal(artifact.combiningAfter, 69);
  assert.equal(artifact.ambiguous + artifact.unresolved, 0);
  assert.equal(artifact.identityTransfer.length, 69);
  assert.equal(artifact.markAttachments.length, 69);
  assert.deepEqual(marks(candidate.reconstructedText).sort(), marks(rows[7].reconstructedText).sort());
  assert.equal(bare(candidate.reconstructedText), bare(rows[7].reconstructedText));
  assert.doesNotMatch(candidate.reconstructedText, /(?:^|\s)\p{M}/u);
  assert.match(candidate.reconstructedText, /الدّرس/u);
  assert.ok(candidate.issues.includes("NEEDS_LAYOUT_REVIEW"));
  assert.equal(candidate.pdfPage, 8);
});
test("microscope pilot reconstructs all placeholders without approving source or changing boundaries", () => {
  const reviewBefore = reviewSnapshot();
  const repo = textbookRepository();
  const rows = readFileSync(`${dir}/reconstructed/pages.jsonl`, "utf8").trimEnd().split("\n")
    .map((line) => JSON.parse(line) as Reconstruction);
  const counts = [24, 24, 17, 12, 15, 26, 8];
  for (let i = 7; i < 14; i++) {
    const raw = repo.audited[i];
    const candidate = rows[i];
    assert.equal(candidate.pdfPage, i + 1);
    assert.equal(raw.printedPage, i - 3);
    assert.equal(candidate.fontRepairsApplied, counts[i - 7]);
    assert.ok(validateReconstruction(raw, candidate));
    assert.doesNotMatch(candidate.reconstructedText, /[\uFFFD\p{Co}]/u);
    assert.equal(candidate.replacementsAfter, 0);
    // Validate against source text without assuming a human has not reviewed it.
  }
  const lesson = repo.lessons.find((l) => l.id === "lesson-01-01")!;
  assert.deepEqual([lesson.startPdfPage, lesson.endPdfPage], [8, 14]);
  assert.equal(repo.lessons.find((l) => l.id === "lesson-01-02")!.startPdfPage, 15);
  assert.equal(repo.approvals[lesson.id].textApproved, true);
  assert.equal(repo.approvals[lesson.id].boundaryApproved, true);
  assert.equal(repo.activationReady(), false);
  assert.deepEqual(reviewSnapshot(), reviewBefore);
});
test("experimental layer and notation projections cannot override normalized or reviewed grounding", {
  skip: !existsSync(`${dir}/reconstructed/pages.jsonl`),
}, () => {
  const repo = textbookRepository();
  const rows = readFileSync(`${dir}/reconstructed/pages.jsonl`, "utf8").trimEnd().split("\n")
    .map((line) => JSON.parse(line) as Reconstruction);
  assert.equal(rows.length, 108);
  assert.ok(rows.every((row, i) => validateReconstruction(repo.audited[i], row)));
  const reaction = repo.audited[25];
  const reconstructed = rows[25];
  assert.ok(reconstructed.fontRepairsApplied > 0);
  assert.notEqual(reconstructed.reconstructedText, reaction.normalizedText);
  assert.match(projectProposals(reaction, reconstructed, repo.proposals), /H₂O₂ → H₂O \+ O₂/);
  assert.equal(reaction.reviewedText === null ? effectivePageText(reaction) : reaction.normalizedText, reaction.normalizedText);
  assert.equal(repo.getLessonPages("lesson-01-02").at(-1)?.text, effectivePageText(reaction));
  const approvedText = "نص راجعه المعلم";
  const approved: AuditedPage = { ...reaction, reviewedText: approvedText, reviewedTextHash: sourceHash(approvedText),
    reviewedAgainst: reaction.normalizedTextHash, notationVerified: true, visualContextResolved: true,
    reviewStatus: "HUMAN_REVIEWED", reviewer: "test fixture", reviewedAt: "2026-11-25", reviewVersion: "test" };
  assert.equal(effectivePageText(approved), approvedText);
  assert.equal(validateReconstruction(reaction, { ...reconstructed, reconstructedText: "changed" }), false);
  assert.equal(repo.lessons.find((lesson) => lesson.id === "lesson-04-01")?.titleAr, "الكتل والجبهات الهوائية");
  assert.deepEqual(repo.lessons.map(({ startPdfPage, endPdfPage }) => [startPdfPage, endPdfPage]), [
    [8,14], [15,26], [27,33], [34,43], [50,52], [53,56], [57,60], [66,68], [69,75], [76,81], [86,92], [93,95], [96,100],
  ]);
  const pinned = JSON.parse(readFileSync(`${dir}/font-recovery/PROTECTED-HASHES.json`, "utf8")) as Record<string, string>;
  for (const file of ["pages.jsonl", "lessons.json", "reviewed/repair-proposals.json"])
    assert.equal(sourceHash(readFileSync(`${dir}/${file}`, "utf8")), pinned[file]);
});
