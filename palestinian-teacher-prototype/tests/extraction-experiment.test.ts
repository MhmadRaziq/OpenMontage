import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";

function python(code: string) {
  const run = spawnSync("python3", ["-c", "import sys;sys.path.insert(0,'scripts')\n" + code],
    { encoding: "utf8", env: { ...process.env, PYTHONDONTWRITEBYTECODE: "1" } });
  assert.equal(run.status, 0, run.stderr);
}

test("diagnostic tashkeel stripping preserves Arabic letters, hamza and non-vocalization marks", () => {
  python(`
from extraction_experiment import strip_tashkeel
for original,expected in [('مُوحلة','موحلة'),('فشاهدت','فشاهدت'),('عيّنة','عينة'),('الحيّة','الحية')]:
 assert strip_tashkeel(original)==expected
letters='أ إ آ ؤ ئ ة ى ا\\u0654 ا\\u0655 ا\\u0653'
assert strip_tashkeel(letters)==letters
assert strip_tashkeel('Latin e\\u0301 / א\\u05B0 / ۖ')=='Latin e\\u0301 / א\\u05B0 / ۖ'
`);
});

test("diagnostic semantic layer preserves numbers, punctuation and scientific tokens", () => {
  python(`
from extraction_experiment import strip_tashkeel
text='5 - (-2); 3/4 + 1/4; x² ≤ 7 ≥ 2 × 4 ÷ 2 = 4; ١٢٣ 1674م (250)؟ «نصّ»'
assert strip_tashkeel(text)==text.replace('ّ','')
`);
});

test("diagnostic native-line reconstruction preserves clusters and excludes vowels before semantic ordering", () => {
  python(`
from extraction_experiment import rebuild_line
cs=[dict(id='a',text='ح',origin=(20,10)),dict(id='b',text='ي',origin=(15,10)),
 dict(id='m',text='ّ',origin=(500,99)),dict(id='c',text='ة',origin=(10,10))]
b=rebuild_line(cs);c=rebuild_line(cs,semantic=True)
assert b['text']=='حيّة' and b['sourceIds']==['a','b','m','c']
assert c['text']=='حية' and c['sourceIds']==['a','b','c']
assert not b['orphanMarks'] and not c['orphanMarks']
# Digit runs remain LTR within RTL text; no hard-coded word replacements.
cs=[dict(id=str(i),text=ch,origin=(x,10)) for i,(ch,x) in enumerate([('(',30),('2',25),('1',20),(')',15)])]
assert rebuild_line(cs)['text']=='(12)'
`);
});

const experimentPython = process.env.EXTRACTION_EXPERIMENT_PYTHON ?? "tmp/pdf-geometry-env/bin/python";
test("local PyMuPDF page-8 experiment preserves source identities and changes no production/review files", {
  skip: !existsSync(experimentPython) ? "Install the documented local diagnostic requirements first" : false,
}, () => {
  const result = spawnSync(experimentPython, ["scripts/compare-page8-extractors.py", "--output",
    ".ai-cache/extraction-experiment/unit-test-page8"],
    { encoding: "utf8", env: { ...process.env, PYTHONDONTWRITEBYTECODE: "1" } });
  assert.equal(result.status, 0, result.stderr);
  const metrics = JSON.parse(readFileSync(".ai-cache/extraction-experiment/unit-test-page8/metrics.json", "utf8"));
  assert.equal(metrics.productionUnchanged, true);
  assert.equal(metrics.physicalPage, 8);
  assert.deepEqual(metrics.rawModes, ["text", "words", "dict", "rawdict"]);
  assert.equal(metrics.B.combiningMarks, 69);
  assert.equal(metrics.C.combiningMarks, 0);
  for (const name of ["B", "C"]) {
    assert.equal(metrics[name].sourceCharactersLost, 0);
    assert.equal(metrics[name].sourceCharactersDuplicated, 0);
    assert.equal(metrics[name].baseCharactersLost, 0);
    assert.equal(metrics[name].numbersLost, 0);
    assert.equal(metrics[name].punctuationLost, 0);
  }
  // Do not silently classify retained encoding errors as a successful text repair.
  assert.equal(metrics.B.replacementCharacters, 21);
  assert.equal(metrics.C.replacementCharacters, 21);
  assert.equal(metrics.B.falseInternalSpaces, 1);
  assert.equal(metrics.C.falseInternalSpaces, 1);
  for (const [region, count] of Object.entries({ introduction: 4, quotation: 8, question1: 1,
    question2: 1, activity: 1, number: 1 })) {
    assert.equal(metrics.regions[region].pdfLines, count);
    for (const name of ["A", "B", "C"]) {
      assert.equal(metrics.regions[region].assessment[name].lineCount, count);
      assert.equal(metrics.regions[region].assessment[name].layoutSequence, "MATCH");
    }
  }
  assert.match(metrics.regions.quotation.B, /مُوحِلـة/u);
  assert.match(metrics.regions.quotation.B, /فشـاهدتُ/u);
  assert.match(metrics.regions.quotation.B, /خضـراءُ/u);
  assert.match(metrics.regions.question2.B, /الحيّة/u);
  assert.match(metrics.regions.question2.B, /عيّنة/u);
  assert.equal(metrics.regions.number.B, "(1)");
});
