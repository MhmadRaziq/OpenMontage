import type {Config,Grade,Selection,Unit} from "../../types";
import {ToolFlow} from './ToolFlow';
import type {FlowGroups} from './ToolSourceChoices';
export type SetupTask='lesson_plan'|'worksheet'|'exam';
export type SetupTone='blue'|'emerald';
export type ToolSetupProps = {
  groups?:FlowGroups;
  task: SetupTask;
  tone: SetupTone;
  step: 1 | 2;
  grades: Grade[];
  selection: Selection;
  bookLabel?: string;
  bookEdition?: string;
  units: Unit[];
  lessons: {id: string; label: string}[];
  pick: (field: keyof Selection, value: string) => void;
  config: Config;
  setConfig: (update: (config: Config) => Config) => void;
  onCancel: () => void;
  onNext: () => void;
  onBack: () => void;
  onGenerate: () => void;
  onAssistant: () => void;
  onPickLesson: (lessonId: string) => void;
  busy?: boolean;
  canGenerate?: boolean;
  generateNote?: string | null;
};

export function ToolSetup(props:ToolSetupProps){
 const grade=props.grades.find(g=>g.id===props.selection.gradeId);
 const subject=grade?.subjects.find(s=>s.id===props.selection.subjectId);
 const fixture:FlowGroups={
  grade:props.grades.map(g=>({id:g.id,label:g.label,visualLabel:g.id.match(/\d+/)?.[0]??g.label,selected:g.id===props.selection.gradeId,choose:()=>props.pick('gradeId',g.id)})),
  subject:(grade?.subjects??[]).map(s=>({id:s.id,label:s.label,selected:s.id===props.selection.subjectId,choose:()=>props.pick('subjectId',s.id)})),
  book:props.bookLabel?[{id:props.bookEdition??props.bookLabel,label:props.bookLabel,secondary:[subject?.label,props.bookEdition].filter(Boolean).join(' · '),selected:true,choose:()=>{}}]:[],
  lesson:props.units.flatMap(unit=>unit.lessons.map(lesson=>({id:lesson.id,label:lesson.label,unit:{id:unit.id,label:unit.label},selected:props.task==='lesson_plan'?lesson.id===props.selection.lessonId:props.config.lessonIds.includes(lesson.id),choose:()=>{const allowed=new Set(props.units.flatMap(u=>u.lessons.map(l=>l.id)));const current=props.config.lessonIds.filter(id=>allowed.has(id));const next=props.task==='lesson_plan'?[lesson.id]:current.includes(lesson.id)?current.filter(id=>id!==lesson.id):[...current,lesson.id];props.onPickLesson(next[0]??'');props.setConfig(c=>({...c,lessonIds:next}));}}))),
 };
 return <ToolFlow tool={props.task==='exam'?'worksheet':props.task} step={props.step} groups={props.groups??fixture} config={props.config} setConfig={props.setConfig} back={props.onCancel} next={props.onNext} previous={props.onBack} generate={props.onGenerate} assistant={props.onAssistant} busy={props.busy} canGenerate={props.canGenerate} clearLessons={()=>{props.onPickLesson('');props.setConfig(config=>({...config,lessonIds:[]}));}} note={props.generateNote}/>;
}
