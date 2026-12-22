import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {bindPlanBenefit} from '../src/features/extracted-app/billing-bindings.ts';
import type {SourceNode} from '../src/features/extracted-app/Source.tsx';
const templates=JSON.parse(readFileSync('src/features/extracted-app/sections.json','utf8'));
function children(node:SourceNode){return typeof node==='string'?[]:node.children.filter((n):n is Exclude<SourceNode,string>=>typeof n!=='string');}
test('billing benefit copy stays outside the original fixed-width icon span',()=>{
 const card=children(templates.planCard),included=children(card[5])[1],items=children(included);
 const labels=['تحضير الدروس','أوراق العمل والاختبارات','مصادر من المنهاج الفلسطيني','مراجعة المستندات وتعديلها','الحفظ والطباعة بصيغة PDF'];
 for(const [index,label] of labels.entries()){
  const original=items[index],icon=children(original)[0],result=bindPlanBenefit(original,label);
  assert.notEqual(typeof result,'string');if(typeof result==='string')throw Error();
  assert.equal(result.tag,'li');assert.equal(result.props,original.props);
  assert.equal(result.children[0],icon);assert.equal(result.children[1],label);
  assert.equal(children(icon)[0].tag,'svg');assert.match(icon.props.class,/h-5 w-5 shrink-0/);
  assert.equal(icon.children.some(child=>typeof child==='string'&&child.includes(label)),false);
 }
});
