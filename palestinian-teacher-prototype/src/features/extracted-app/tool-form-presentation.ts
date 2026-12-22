import type { SourceNode } from './Source';
import { toolCopy } from './tool-flow-copy';

const fieldLabels: Record<string, string> = {
  topic_change: 'موضوع الدرس',
  language_change: 'اللغة',
  learning_objective_change: 'نواتج التعلم',
};

export function toolFormPresentation(node: Exclude<SourceNode, string>) {
  const { props, tag, children } = node;
  const action = String(props['data-tool-action'] ?? '');
  const classes = String(props.class ?? '').split(' ');

  if (tag === 'div' && classes.includes('rounded-2xl') && classes.includes('border') && !action) {
    return { 'data-tool-form-part': 'card' };
  }
  if (tag === 'div' && classes.includes('border-t') && classes.includes('pt-6') && classes.includes('justify-between')) {
    return { 'data-tool-form-part': 'actions' };
  }
  if (tag === 'div' && children.some(child => typeof child !== 'string' && child.props['data-tool-action'] === 'count_input')) {
    return { 'data-tool-form-part': 'counter' };
  }
  if (tag === 'span' && children.length === 1 && children[0] === '*') {
    return { 'data-tool-form-part': 'required', 'aria-hidden': true };
  }
  if (tag === 'input' || tag === 'textarea' || tag === 'select') {
    if (action !== 'count_input') return { 'data-tool-form-part': 'field', 'aria-label': fieldLabels[action] };
  }
  if (action === 'count_increase' || action === 'count_decrease') {
    const direction = action === 'count_increase' ? 'زيادة' : 'تقليل';
    const field = props['data-count-field'] === 'marks' ? 'علامات' : 'عدد أسئلة';
    return { 'aria-label': `${direction} ${field} ${toolCopy(String(props['data-question-choice']))}` };
  }
  return {};
}
