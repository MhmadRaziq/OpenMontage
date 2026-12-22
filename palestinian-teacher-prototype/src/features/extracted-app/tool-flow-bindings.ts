import type {SourceNode} from './Source';
import type {Config,QuestionType} from '../../types';
export const questionContract:Record<string,QuestionType|undefined>={mcq:'mcq',true_false:'true_false',short_answer:'short',application_based_questions:'problem'};
export function sourceNodes(node:SourceNode):Exclude<SourceNode,string>[] {return typeof node==='string'?[]:[node,...node.children.flatMap(sourceNodes)];}
const title=(n:SourceNode):string=>typeof n==='string'?n:n.children.map(title).join('');
/** Use the source's expanded/collapsed row DOM, rather than recreating its counters. */
export function bindQuestionLayouts(root:SourceNode,config:Config):SourceNode {
 const rows=sourceNodes(root).filter(n=>n.props['data-question-row']);
 const active=rows.find(n=>n.tag==='div'),idle=rows.find(n=>n.tag==='button');
 if(!active||!idle)return root;
 function bind(node:SourceNode):SourceNode{
  if(typeof node==='string')return node;
  const choice=node.props['data-question-row'];
  if(choice){const type=questionContract[choice],enabled=config.rows.some(r=>r.type===type&&r.enabled);const template=enabled?active!:idle!;const templateToggle=sourceNodes(template).find(n=>n.props['data-tool-action']==='question_type_toggle')!;
   const ownToggle=sourceNodes(node).find(n=>n.props['data-tool-action']==='question_type_toggle')!;
   const oldLabel=title(templateToggle).replace('✓','').trim(),label=title(ownToggle).replace('✓','').trim();
   function clone(n:SourceNode):SourceNode{if(typeof n==='string')return n.trim()===oldLabel?n.replace(oldLabel,label):n;const props={...n.props};if(props['data-question-row'])props['data-question-row']=choice;if(props['data-question-choice'])props['data-question-choice']=choice;if(props['data-tool-action']==='question_type_toggle')props['data-tool-choice']=choice;return {...n,props,children:n.children.map(clone)};}
   return clone(template);
  }
  return {...node,children:node.children.map(bind)};
 }
 return bind(root);
}
