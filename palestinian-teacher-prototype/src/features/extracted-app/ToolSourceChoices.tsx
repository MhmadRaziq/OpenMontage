import { createElement, useState, type HTMLAttributes, type ReactNode } from 'react';
import { BookOpen } from 'lucide-react';
import { findNode } from './Sections';
import { Source, type SourceNode } from './Source';
import { toolCopy } from './tool-flow-copy';
import './tool-source-choices.css';

export type FlowChoice = {
  id: string;
  label: string;
  visualLabel?: string;
  secondary?: string;
  unit?: { id: string; label: string };
  selected: boolean;
  choose: () => void;
  disabled?: boolean;
};

const groupLabels = {
  grade: 'الصف / المسار',
  subject: 'المادة',
  book: 'الكتاب',
  lesson: 'الدروس والوحدات',
};

export type FlowGroup = keyof typeof groupLabels;
export type FlowGroups = Record<FlowGroup, FlowChoice[]>;

export function sourceChoicePlaceholder(group: FlowGroup, groups: FlowGroups) {
  if (groups[group].length) return;
  const hasGrade = groups.grade.some(item => item.selected);
  if (group === 'subject') return hasGrade ? 'لا توجد مواد متاحة لهذا الصف.' : 'اختر الصف أو المسار أولًا.';
  if (group === 'book') {
    if (groups.subject.some(item => item.selected)) return 'لا يوجد كتاب متاح لهذه المادة.';
    return hasGrade ? 'اختر المادة أولًا.' : 'اختر الصف أو المسار أولًا.';
  }
  if (group === 'lesson') {
    return groups.book.some(item => item.selected) ? 'لا توجد دروس متاحة في الكتاب المحدد.' : 'اختر الكتاب أولًا.';
  }
}


function SourceChoice({ node, item, group, useBookIcon }: { node: SourceNode; item: FlowChoice; group: FlowGroup; useBookIcon?: boolean }) {
  const [cover, bookText, badge] = group === 'book' && typeof node !== 'string' ? node.children : [];
  const bookMetadata = bookText && typeof bookText !== 'string' ? findNode(bookText, n => n.tag === 'p') : undefined;
  const title = typeof node === 'string' ? undefined :
    findNode(node, n => n.tag === 'h3' || n.tag === 'h4') ??
    findNode(node, n => n.tag === 'span' && n.children.some(c => typeof c === 'string' && c.trim() && c !== '✓')) ??
    node;
  let secondaryUsed = false;

  return <Source node={node} translate={toolCopy} render={(n, children, props) => {
    if (n === cover) {
      props['data-book-card-part'] = 'cover';
      if (useBookIcon) {
        return <div key={props.key} className="tool-source-cover-icon" data-book-card-part="cover" aria-hidden="true"><BookOpen size={22}/></div>;
      }
    }
    if (n === bookText) props['data-book-card-part'] = 'text';
    if (n === badge) {
      props['data-book-card-part'] = 'badge';
      props['aria-hidden'] = true;
    }
    if (n === bookMetadata) {
      return item.secondary ? createElement(n.tag, props, item.secondary) : null;
    }
    if (n === node) {
      props['aria-pressed'] = item.selected;
      props['aria-label'] = item.label;
      props['aria-disabled'] = item.disabled || undefined;
      props['data-choice-id'] = item.id;
      props['data-tool-choice'] = item.id;
      props.title = item.label;
      props.onClick = item.disabled ? undefined : item.choose;
      if (n.tag === 'button') {
        props.disabled = item.disabled;
      } else {
        props.role = 'button';
        props.tabIndex = item.disabled ? -1 : 0;
        props.onKeyDown = (event: React.KeyboardEvent) => {
          if (!item.disabled && (event.key === 'Enter' || event.key === ' ')) {
            event.preventDefault();
            item.choose();
          }
        };
      }
    }
    if (n === title) {
      return createElement(n.tag, props, ...children().filter(c => typeof c !== 'string'), item.visualLabel ?? item.label);
    }
    if (n.children.some(c => typeof c === 'string' && c.trim() && c !== '✓')) {
      const label = secondaryUsed ? '' : item.secondary ?? '';
      secondaryUsed = true;
      return createElement(n.tag, props, ...children().filter(c => typeof c !== 'string'), label);
    }
    return createElement(n.tag, props, ...children());
  }}/>;
}

export function ToolSourceChoices({ group, items, templates, gridProps, useBookIcon, worksheetUnits }: {
  group: FlowGroup;
  items: FlowChoice[];
  templates: { selected: SourceNode; idle: SourceNode };
  gridProps: HTMLAttributes<HTMLDivElement>;
  useBookIcon?: boolean;
  worksheetUnits?: string;
}) {
  const renderChoices = (choices: FlowChoice[]): ReactNode =>
    choices.map(item => <SourceChoice key={item.id} item={item} group={group} useBookIcon={useBookIcon} node={templates[item.selected ? 'selected' : 'idle']}/>);

  if (group !== 'lesson' || !items.some(item => item.unit)) {
    return <div {...gridProps} data-source-choices={group} role="group" aria-label={groupLabels[group]}>
      {renderChoices(items)}
    </div>;
  }

  const units = new Map<string | undefined, { label?: string; choices: FlowChoice[] }>();
  for (const item of items) {
    const key = item.unit?.id;
    const unit = units.get(key) ?? { label: item.unit?.label, choices: [] };
    unit.choices.push(item);
    units.set(key, unit);
  }

  if (worksheetUnits) {
    return <WorksheetLessons key={worksheetUnits} units={units} gridProps={gridProps} renderChoices={renderChoices} />;
  }

  return <div data-source-choices="lesson" role="group" aria-label={groupLabels.lesson}>
    {[...units].map(([id, { label, choices }]) => (
      <div key={id ?? 'ungrouped'} className="source-lesson-unit" role="group" aria-label={label}>
        {label && <h4>{label}</h4>}
        <div {...gridProps}>{renderChoices(choices)}</div>
      </div>
    ))}
  </div>;
}

function WorksheetLessons({units, gridProps, renderChoices}: {
  units: Map<string | undefined, {label?: string; choices: FlowChoice[]}>;
  gridProps: HTMLAttributes<HTMLDivElement>;
  renderChoices: (items: FlowChoice[]) => ReactNode;
}) {
  const [unitId, setUnitId] = useState('');
  const visibleUnits = unitId && units.has(unitId) ? [[unitId, units.get(unitId)!] as const] : [...units];
  return <div data-source-choices="lesson" role="group" aria-label={groupLabels.lesson}>
    {units.size > 1 && <label className="worksheet-unit-filter">
      الوحدة
      <select value={unitId} onChange={event => setUnitId(event.target.value)}>
        <option value="">كل الوحدات</option>
        {[...units].map(([id, unit]) => id && <option key={id} value={id}>{unit.label}</option>)}
      </select>
    </label>}
    <div className="worksheet-unit-list" tabIndex={0} role="region" aria-label="قائمة الدروس">
      {visibleUnits.map(([id, {label, choices}]) => (
        <div key={id ?? 'ungrouped'} className="source-lesson-unit" role="group" aria-label={label}>
          {label && <h4>{label}</h4>}
          <div {...gridProps}>{renderChoices(choices)}</div>
        </div>
      ))}
    </div>
  </div>;
}
