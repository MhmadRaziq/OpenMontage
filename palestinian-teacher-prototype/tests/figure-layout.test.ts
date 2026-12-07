import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
const setup = `
import sys;sys.path.insert(0,'scripts')
from figure_layout import classify_figure_text,separate_figures
figure=[20,20,80,80]
def line(id,text,bbox,ids,size=10):return dict(id=id,text=text,bbox=bbox,sourceIndices=ids,size=size)
`;
function check(code:string){const r=spawnSync('python3',['-c',setup+code],{encoding:'utf8',env:{...process.env,PYTHONDONTWRITEBYTECODE:'1'}});assert.equal(r.status,0,r.stderr);}
test('geometry classifies figure labels, adjacent labels, prose and captions independently',()=>check(`
f=[figure]
assert classify_figure_text(line('a','a',[30,30,45,40],[1]),f,150)[0]=='figure_label'
assert classify_figure_text(line('b','b',[81,40,88,50],[2]),f,150)[0]=='figure_label'
assert classify_figure_text(line('c','c',[90,40,150,50],[3]),f,150)[0]=='prose'
assert classify_figure_text(line('d','d',[35,82,60,90],[4]),f,150)[0]=='caption'
`));
test('multiple labels between prose lines do not interrupt prose and retain identities',()=>check(`
lines=[line('p1','first',[90,30,150,40],[1]),line('a','label1',[30,42,45,52],[2]),line('b','label2',[55,50,70,60],[3]),line('p2','second',[90,62,150,72],[4])]
r=separate_figures(dict(lines=lines,text='unchanged'),[figure]);assert r['proseText']=='first\\nsecond';assert len(r['figures'][0]['labels'])==2;assert sorted(r['sourceIds'])==[1,2,3,4]
assert separate_figures(dict(lines=lines,text='unchanged'),[])['proseText']=='unchanged'
`));
test('partially overlapping unaligned figure text fails closed',()=>check(`
kind,_=classify_figure_text(line('a','a',[10,25,30,35],[1]),[figure],150)
assert kind=='AMBIGUOUS_FIGURE_TEXT'
`));
test('a lower-edge caption remains a figure label while a distant section heading remains prose',()=>check(`
f=[figure]
assert classify_figure_text(line('caption','x',[30,77,60,88],[1]),f,150)[0]=='figure_label'
assert classify_figure_text(line('heading','x',[30,120,60,130],[2]),f,150)[0]=='prose'
`));
test('page ten retains five labels while step four remains contiguous, and pages eight and nine are unchanged',()=>check(`
import json,os
paths=[f'.ai-cache/figure-layout/page{i}-figure-layout.json' for i in (8,9,10)]
if all(os.path.exists(x) for x in paths):
 for number in (8,9):
  original=json.load(open(f'.ai-cache/block-layout/page{number}-block-layout.json'))
  result=json.load(open(f'.ai-cache/figure-layout/page{number}-figure-layout.json'))
  assert result['proseText']==original['text']
  assert result['sourceIds']==[x for x in original['sourceIndices'] if x is not None]
  assert not result['figures'] and not result['ambiguous']
 r=json.load(open(paths[2])); labels=[x for f in r['figures'] for x in f['labels']]
 assert len(labels)==5 and not r['ambiguous'] and r['marks']==86
 assert 'غطاء شريحة' not in r['proseText']
 ids=[line['id'] for line in r['prose']]; assert ids.index('line-20')==ids.index('line-18')+1
 assert any('غطاء شريحة' in x['text'] for x in labels)
`));
test('page eleven separates the three lower-edge image labels and retains its ordered RTL prose',()=>check(`
import json,os
path='.ai-cache/figure-layout/page11-figure-layout.json'
if os.path.exists(path):
 r=json.load(open(path));labels=[x for f in r['figures'] for x in f['labels']]
 assert len(labels)==3 and not r['ambiguous'] and r['marks']==46
 assert [x['id'] for x in labels]==['line-8','line-10','line-9']
 assert [x['id'] for x in r['prose']][:7]==['line-1','line-2','line-3','line-4','line-5','line-6','line-7']
 assert all(x['id'] not in [p['id'] for p in r['prose']] for x in labels)
`));
