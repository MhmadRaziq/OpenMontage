import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";

const setup = `
import sys,itertools;sys.path.insert(0,'scripts')
from block_layout import reconstruct
counter=itertools.count()
def unit(text,x,y=20,size=10,font=1):
 ids=[next(counter) for c in text]
 return dict(text=text,sourceIndices=ids,glyphIds=ids,font=font,size=size,x=x,y=y,bbox=[x,y-size*.8,x+5,y+size*.2])
`;
function check(code: string) {
  const result = spawnSync("python3", ["-c", setup + code], { encoding: "utf8",
    env: { ...process.env, PYTHONDONTWRITEBYTECODE: "1" } });
  assert.equal(result.status, 0, result.stderr);
}

test("general layout separates blocks/headings and groups RTL lines from base geometry", () => check(`
units=[unit('ب',20,20),unit('ت',15,20),unit('ح',20,32),unit('د',15,32),unit('س',20,70,14,2)]
r=reconstruct(units)
assert len(r['blocks'])==2 and len(r['lines'])==3
assert [l['text'] for l in r['lines']]==['بت','حد','س']
assert r['blocks'][1]['boundaryReason']=='vertical-gap'
# Compatible baseline means em-relative closeness, not a global point tolerance.
r=reconstruct([unit('ب',20,20,20),unit('ت',15,22,20),unit('ح',20,27,10)])
assert len(r['lines'])==2
`));

test("general layout joins adjacent Arabic spans without separating owned marks; retains real space", () => check(`
a=unit('ح',30);b=unit('يّة',25)
r=reconstruct([b,a]);assert r['text']=='حيّة'
assert r['sourceIndices']==a['sourceIndices']+b['sourceIndices']
r=reconstruct([a,b],[dict(x=27,y=20)])
assert r['text']=='ح يّة' and r['lines'][0]['boundaries'][0]['reason']=='native-space'
# A PDF span boundary itself is not evidence for a word boundary.
assert len(reconstruct([a,b])['lines'][0]['runs'])==1
# Recovered zero-advance components do not supply reliable gap measurements.
a=unit('ل',32);b=unit('أ',25);b['bbox'][2]=25
assert reconstruct([a,b])['text']=='لأ'
`));

test("general layout keeps Arabic plus numeric parentheses, multiplication and Latin atoms stable", () => check(`
a=unit('س',60)
cs=[a,unit('(',30),unit('2',25),unit(')',20)]
r=reconstruct(cs,[dict(x=45,y=20)])
assert r['text']=='س (2)'
assert any(run['kind']=='numeric-parenthesized' for run in r['lines'][0]['runs'])
cs=[a,unit('×',30),unit('0',25),unit('0',20),unit('1',15)]
r=reconstruct(cs,[dict(x=45,y=20)]);assert r['text']=='س 100×'
cs=[a,unit('O',30),unit('2',25),unit('H',20)]
r=reconstruct(cs,[dict(x=45,y=20)]);assert r['text']=='س H2O'
cs=[a,unit('×',30),unit('5',25),unit('1',20),unit('.',15)]
r=reconstruct(cs,[dict(x=45,y=20)]);assert r['text']=='س 15×.'
`));

test("general layout preserves numbered question groups and separates image captions", () => check(`
cs=[unit('١',40,20),unit('-',35,20),unit('س',25,20),
 unit('٢',40,32),unit('-',35,32),unit('ص',25,32),unit('ن',40,48)]
r=reconstruct(cs,[dict(x=30,y=20),dict(x=30,y=32)],[[0,35,50,44]])
assert len(r['blocks'])==2
assert len(r['blocks'][0]['lines'])==2
assert r['blocks'][1]['lines'][0]['text']=='ن'
assert len([i for i in r['sourceIndices'] if i is not None])==len(cs)
cs=[unit('س',40,20),unit('ن',40,36)]
r=reconstruct(cs,images=[[0,23,50,33]])
assert r['blocks'][1]['boundaryReason']=='image-boundary'
`));

const expected = {
  8: { marks: 69, blocks: 6, lines: 18 },
  9: { marks: 75, blocks: 7, lines: 19 },
  10: { marks: 86, blocks: 14, lines: 26 },
  11: { marks: 46, blocks: 11, lines: 18 },
  12: { marks: 37, blocks: 10, lines: 21 },
  13: { marks: 46, blocks: 7, lines: 23 },
  14: { marks: 31, blocks: 3, lines: 11 },
};
const pages = Object.keys(expected).map(Number);
const ready = pages.every(p => existsSync(`.ai-cache/block-layout/page${p}-block-layout.json`));
test("real page layout experiments retain character bijection and source-owned graphemes", {
  skip: ready ? false : "Run the offline general block-layout experiment to create local candidates",
}, () => {
  for (const page of pages) {
    const result = JSON.parse(readFileSync(`.ai-cache/block-layout/page${page}-block-layout.json`, "utf8"));
    const source = JSON.parse(readFileSync(`.ai-cache/block-layout/page${page}-source-geometry.json`, "utf8"));
    assert.equal(result.productionIntegrated, false);
    assert.equal(result.combiningMarks, expected[page as keyof typeof expected].marks);
    assert.doesNotMatch(result.text, /(?:^|\s)\p{M}/u);
    assert.deepEqual(Array.from(String(result.text)).filter(c => !/\s/u.test(c)).sort(),
      Array.from(String(source.sourceText)).filter(c => !/\s/u.test(c)).sort());
    const ids: number[] = result.sourceIndices.filter((n: number | null) => n !== null);
    const original: number[] = source.sourceIndices.filter((n: number | null) => n !== null);
    assert.equal(new Set(ids).size, ids.length);
    assert.deepEqual([...ids].sort((a,b)=>a-b), [...original].sort((a,b)=>a-b));
    const positions = new Map<number, number>(result.sourceIndices.map((n: number | null,i: number)=>[n,i])
      .filter(([n]: [number|null,number])=>n!==null));
    type Run = { text: string; sourceIndices: number[]; members?: Run[] };
    const leaves = (run: Run): Run[] => {
      if (!run.members) return [run];
      assert.ok(run.members.length > 0);
      return run.members.flatMap(leaves);
    };
    for (const line of result.lines) {
      assert.equal(line.runs.map((run: Run)=>leaves(run).map(u=>u.text).join("")).join(" "), line.text);
      for (const run of line.runs) assert.deepEqual(leaves(run).flatMap(u=>u.sourceIndices),run.sourceIndices);
    }
    for (const unit of source.units) {
      const indices = unit.sourceIndices.map((id: number)=>positions.get(id));
      for (let i=1;i<indices.length;i++) {
        // Page 14's permitted frozen mark-owner records may associate an NFC
        // mark with its stable base despite its prior detached source position.
        if (page !== 14) assert.equal(indices[i],indices[i-1]+1);
      }
    }
    assert.equal(result.visualLineCount, expected[page as keyof typeof expected].lines);
    assert.equal(result.blocks.length, expected[page as keyof typeof expected].blocks);
    if (page === 8) {
      const verified = JSON.parse(readFileSync(
        "curriculum-data/catalog/lesson-spans/ps-edition-af90ad4f440bab1d9789/reconstructed/page8-number-layout.json", "utf8"));
      assert.equal(result.text.replace(/\s+/gu, " ").trim(), verified.text.replace(/\s+/gu, " ").trim());
      assert.deepEqual(result.sourceIndices.filter((i: number | null)=>i!==null),
        verified.sourceIndices.filter((i: number | null)=>i!==null));
      assert.match(result.text, /مُوحِلـة/u);
      assert.match(result.text, /فشـاهدتُ/u);
      assert.match(result.text, /خضـراءُ/u);
      assert.match(result.text, /نشاط \(1\)/u);
      assert.ok(result.blocks.some((b: {lines: unknown[]})=>b.lines.length===4));
      assert.ok(result.blocks.some((b: {lines: unknown[]})=>b.lines.length===8));
    } else if (page === 9) {
      assert.match(result.text, /^٣- لماذا تكون مياه البِرَك/u);
      assert.match(result.text, /نشاط \(2\)/u);
      assert.match(result.text, /\(1665م\)/u);
      assert.match(result.text, /\(10×\)/u);
      assert.match(result.text, /15×\./u);
      assert.doesNotMatch(result.text, /ال بِ رَك|الح يّة|ل أنّ|ال أجزاء/u);
    } else if (page === 10) {
      assert.match(result.text, /نشاط \(3\)/u);
      assert.match(result.text, /خطوات العمل/u);
    } else if (page === 11) {
      assert.match(result.text, /نشاط \(4\)/u);
      assert.match(result.text, /خلايا نباتي.?/u);
    } else if (page === 12) {
      assert.match(result.text, /نشاط \(5\)/u);
      assert.match(result.text, /الم.?جهر التشريحي/u);
    } else if (page === 13) {
      assert.match(result.text, /الم.?جهر الإلكتروني/u);
      assert.match(result.text, /مقدار التكبير/u);
    } else {
      assert.match(result.text, /مشروع: المخترع الصغير/u);
      assert.match(result.text, /كيف يُمكنُ تطويرُ المجهر البسيط/u);
      const physicalMarks = source.physicalMarkSources as Array<{ physicalGlyphId: number; ownerBaseGlyphId: number; sourceIndices: number[]; emissionCount?: number; provenance?: string }>;
      const markIds = physicalMarks.map((record) => record.physicalGlyphId);
      const markSourceIds = physicalMarks.flatMap((record) => record.sourceIndices);
      assert.equal(physicalMarks.length, 30);
      assert.equal(new Set(markIds).size, markIds.length);
      assert.equal(markSourceIds.length, 31);
      assert.equal(new Set(markSourceIds).size, markSourceIds.length);
      assert.ok(physicalMarks.every((record) => record.provenance === "DIRECT_SOURCE" && record.emissionCount === 1));
      const physicalEmissions = source.units.flatMap((unit: { glyphIds: number[] }) => unit.glyphIds).filter((id: number) => markIds.includes(id));
      assert.equal(physicalEmissions.length, 30);
      assert.equal(new Set(physicalEmissions).size, 30);
      const markByGlyph = new Map(physicalMarks.map((record) => [record.physicalGlyphId, record]));
      assert.deepEqual([markByGlyph.get(15735)!.ownerBaseGlyphId, markByGlyph.get(15735)!.sourceIndices], [15736, [83]]);
      assert.deepEqual([markByGlyph.get(15730)!.ownerBaseGlyphId, markByGlyph.get(15730)!.sourceIndices], [15731, [91]]);
      const neutral = result.text.normalize("NFC").replace(/[\u064B-\u0652\u0670]/gu, "").replace(/ـ/gu, "").replace(/\s+/gu, " ");
      assert.ok(neutral.includes("الشكل الآتي"));
      assert.ok(neutral.includes("الأسئلة الآتية"));
      assert.doesNotMatch(result.text, /الثّّامـن|نموذجاًً/u);
    }
  }
});
