import type {SourceNode} from "./Source.tsx";

// Source benefits have an icon span followed by a text node. Bind only that
// text node; replacing the span puts the entire label inside its fixed 20px box.
export function bindPlanBenefit(template:SourceNode,label:string):SourceNode{
 if(typeof template==='string')throw new Error('INVALID_BILLING_BENEFIT_TEMPLATE');
 return {...template,children:[...template.children.filter(child=>typeof child!=='string'),label]};
}
