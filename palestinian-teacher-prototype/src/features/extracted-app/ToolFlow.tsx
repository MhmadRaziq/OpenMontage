import {sourceChoicePlaceholder,ToolSourceChoices,type FlowGroup,type FlowGroups} from './ToolSourceChoices';
import {toolFormPresentation} from './tool-form-presentation';
import './tool-form-presentation.css';
import {ToolStepper} from './ToolStepper';
import {toolAccentStyle} from '../tool-identities';
import {Info} from 'lucide-react';
import {createElement,useEffect,useRef,useState,type ReactNode} from 'react';
import {Source,type SourceNode,type SourceMap} from './Source';
import {findNode} from './Sections';
import {ToolAssistantBanner} from './ToolAssistantBanner';
import {toolCopy} from './tool-flow-copy';
import {bindQuestionLayouts,sourceNodes,questionContract} from './tool-flow-bindings';
import type {Config,QuestionType} from '../../types';
import './tool-flow-original.css';
import './tool-flow-localization.css';
import './worksheet-input.css';
const flows=import.meta.glob<SourceMap>('./tool-flows.json',{eager:true,import:'default'})['./tool-flows.json'];
export type FlowTool='lesson_plan'|'worksheet'|'presentation'|'notes'|'activity';
const questionTypes=questionContract;
const componentDefaults=['warmup','direct','activity','assessment','homework'];
const approach:Record<string,string>={interactive:'تفاعلي',activity_based:'أنشطة',lecture_discussion:'شرح ونقاش',inquiry_based:'استقصاء'};
const difficulty:Record<string,string>={Easy:'سهل',Balanced:'متوازن',Hard:'متقدم',easy:'سهل',balanced:'متوازن',challenging:'متقدم'};
const plain=(n:SourceNode):string=>typeof n==='string'?n:n.children.map(plain).join('');
function groupWorksheetSources(node: SourceNode): SourceNode {
 if(typeof node==='string')return node;
 const [heading, sources, options]=node.children;
 if(node.children.length===3&&typeof sources==='object'&&typeof options==='object'&&
    sources.props.class==='grid gap-4 md:grid-cols-3'&&options.props.class==='mt-4 grid gap-4 md:grid-cols-2'){
  return {...node,props:{...node.props,'data-worksheet-source-layout':true},children:[heading,...sources.children,...options.children]};
 }
 return {...node,children:node.children.map(groupWorksheetSources)};
}
const worksheetSourceForm=groupWorksheetSources(flows['worksheet:1']);

export type ToolFlowProps={tool:FlowTool;step:1|2|3;groups:FlowGroups;config:Config;setConfig:(update:(c:Config)=>Config)=>void;back:()=>void;next:()=>void;previous:()=>void;generate?:()=>void;assistant:()=>void;busy?:boolean;canGenerate?:boolean;clearLessons?:()=>void;note?:string|null;retrying?:boolean;extra?:ReactNode;previewAction?:ReactNode;hidden?:boolean};
export function ToolFlow({tool,step,groups,config,setConfig,back,next,previous,generate,assistant,busy=false,canGenerate=true,clearLessons,note,retrying,extra,previewAction,hidden}:ToolFlowProps){
 const [dismissed,setDismissed]=useState(false),[preview,setPreview]=useState<Record<string,string>>({}),[options,setOptions]=useState<Record<string,boolean>>({});
 const ready=groups.lesson.some(c=>c.selected),root=bindQuestionLayouts(tool==='worksheet'&&step===1?worksheetSourceForm:flows[`${tool}:${step}`],config);
 const all=sourceNodes(root);
 const owner=new Map<SourceNode,string>();for(const component of all.filter(n=>n.props['data-tool-action']==='component_toggle'))for(const node of sourceNodes(component))owner.set(node,String(component.props['data-tool-choice']));
 const palette:Record<string,[string,string,string]>={warmup:['border-amber-300','bg-amber-50','text-amber-600'],direct:['border-blue-300','bg-blue-50','text-blue-500'],activity:['border-emerald-300','bg-emerald-50','text-emerald-600'],discussion:['border-violet-300','bg-violet-50','text-violet-500'],assessment:['border-rose-300','bg-rose-50','text-rose-600'],materials:['border-teal-300','bg-teal-50','text-teal-600'],differentiation:['border-indigo-300','bg-indigo-50','text-indigo-500'],teacher_notes:['border-pink-300','bg-pink-50','text-pink-500'],homework:['border-sky-300','bg-cyan-50','text-sky-500'],extension:['border-rose-300','bg-rose-50','text-rose-600']};
 const components=config.components??componentDefaults;
 const themeOwner=new Map<SourceNode,typeof all[number]>();for(const theme of all.filter(n=>n.props['data-tool-action']==='theme_change'))for(const node of sourceNodes(theme))themeOwner.set(node,theme);const themeBadge=all.find(n=>n.tag==='div'&&String(n.props.class).startsWith('absolute top-3 right-3'));
 const optionOwner=new Map<SourceNode,typeof all[number]>();for(const option of all.filter(n=>n.props['data-tool-action']==='option_toggle'))for(const node of sourceNodes(option))optionOwner.set(node,option);
 const checkTemplate=all.find(n=>n.tag==='svg'&&String(n.props.class).includes('lucide-check')&&String(n.props.class).includes('h-3.5'));

 const previewOnly=!generate;
 const worksheet=tool==='worksheet';
 const lessonPlan=tool==='lesson_plan';
 const presentation=tool==='presentation';
 const notes=tool==='notes';
 const activity=tool==='activity';
 const topicLabel=presentation?'موضوع العرض':notes?'موضوع الملخص':activity?'موضوع النشاط':undefined;
 const sharedForm=worksheet||lessonPlan||!!topicLabel;
 const focusStepHeading=lessonPlan||!!topicLabel;
 const previewAvailability=(notes||activity)&&previewOnly&&step===2
  ?all.find(node=>node.tag==='div'&&String(node.props.class).includes('bg-gradient-to-br from-emerald-50'))
  :undefined;
 const stepHeading=useRef<HTMLHeadingElement>(null);
 const previousStep=useRef(step);
 useEffect(()=>{
  if(focusStepHeading&&previousStep.current!==step){
   stepHeading.current?.focus({preventScroll:true});
   window.scrollTo(0,0);
  }
  previousStep.current=step;
 },[focusStepHeading,step]);
 const selectedLessons=groups.lesson.filter(lesson=>lesson.selected);
 const questionTotal=config.rows.reduce((sum,row)=>sum+(row.enabled?row.count:0),0);
 const worksheetReady=ready&&canGenerate&&questionTotal>0;
 const worksheetSummary=selectedLessons.length===1?'درس واحد محدد':selectedLessons.length===2?'درسان محددان':`${selectedLessons.length} دروس محددة`;
 function updateRow(type:QuestionType,field:'count'|'marks',value:number){if(!Number.isInteger(value)||value<1||value>50)return;setConfig(c=>({...c,rows:c.rows.map(r=>r.type===type?{...r,[field]:value}:r)}));}
 const selectedLabel=selectedLessons.map(c=>c.label).join('، ');
 return <div data-source-section={`tool-${tool}`} className="tool-flow" data-shared-tool-form={sharedForm||undefined} data-worksheet-step={worksheet?step:undefined} style={toolAccentStyle(tool)} hidden={hidden} dir="rtl">
 {previewOnly&&<p role="status" data-unavailable-reason="TOOL_NOT_IMPLEMENTED" className="mb-3 rounded-card border border-teachpad-cardBorder bg-teachpad-input px-4 py-3 text-sm text-teachpad-muted">معاينة خطوات الأداة؛ إنشاء هذا النوع غير متاح حاليًا.</p>}
 {previewAction}
 <Source node={root} translate={toolCopy} render={(n,children,p)=>{
  if(n===root)p.inert=busy||undefined;
  if(sharedForm)Object.assign(p,toolFormPresentation(n));
  if(focusStepHeading&&n.tag==='h1'){p.ref=stepHeading;p.tabIndex=-1;}
  if(n===previewAvailability){
   return <div key={p.key} className="tool-preview-availability">
    <Info size={20} aria-hidden="true"/>
    <div>
     <h4>{notes?'إنشاء الملخصات غير متاح حاليًا':'إنشاء الأنشطة غير متاح حاليًا'}</h4>
     <p>{notes?'يمكنك اختيار الدروس وضبط أسلوب الملخص وأقسامه في المعاينة.':'يمكنك تحديد نوع النشاط ومدته وشكل العمل الصفي في المعاينة.'}</p>
    </div>
   </div>;
  }
  if(presentation&&step===3){
   const copy=plain(n).trim();
   if(n.tag==='h1')return createElement(n.tag,p,'المظهر البصري للعرض');
   if(n.tag==='p'&&copy.startsWith('Fine-tune your presentation'))return createElement(n.tag,p,'اختر ألوان الشرائح وطابعها البصري.');
   if(n.tag==='div'&&n.children.some(child=>typeof child!=='string'&&child.tag==='button'&&child.props['data-tool-action']==='theme_change'))p['data-presentation-themes']=true;
   if(n.tag==='h4'&&copy==="Great! You're all set.")return createElement(n.tag,p,'إنشاء العروض غير متاح حاليًا');
   if(n.tag==='p'&&copy.startsWith('Click Generate Presentation'))return createElement(n.tag,p,'يمكنك معاينة إعدادات العرض واختيار مظهره.');
  }
  const stepCount=n.children.filter(child=>typeof child!=='string'&&child.props['data-tool-step']).length;
  if(stepCount)return <ToolStepper key={p.key} current={step} count={stepCount}/>;

  const theme=themeOwner.get(n);if(theme&&n===findNode(theme,c=>c.tag==='div'&&String(c.props.class).startsWith('absolute top-3 right-3'))&&(preview.theme_change??'light')!==theme.props['data-tool-choice'])return null;
  const option=optionOwner.get(n);if(option){const key=String(option.props['data-tool-choice']),enabled=options[key]??option.props['data-tool-pressed']==='true';if(n===option){p.role='checkbox';p.tabIndex=0;p['aria-checked']=enabled;p['data-tool-pressed']=enabled;const toggle=()=>setOptions(c=>({...c,[key]:!(c[key]??option.props['data-tool-pressed']==='true')}));p.onClick=toggle;p.onKeyDown=(e:React.KeyboardEvent)=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();toggle();}};const base='flex cursor-pointer items-start gap-4 rounded-2xl border p-5 transition-all duration-200 ';const selected=key==='include_differentiation'&&tool==='activity'?'border-violet-300 bg-violet-50':String(option.props.class).split('duration-200 ')[1];const idle=tool==='notes'?'border-pink-200 bg-white hover:border-pink-200 hover:bg-pink-50':tool==='activity'?'border-teachpad-sky bg-white hover:border-teachpad-sky hover:bg-cyan-50':'border-teachpad-red bg-white hover:border-teachpad-red hover:bg-rose-50';p.className=base+(enabled?selected:idle);}
   if(n.tag==='svg'&&String(p.className).includes('lucide-check')&&!enabled)return null;
  }

  const component=owner.get(n);if(component){const enabled=components.includes(component),color=palette[component];if(n.props['data-tool-action']==='component_toggle')p.className='flex cursor-pointer items-start gap-4 rounded-2xl border p-5 transition-all duration-200 '+(enabled?color[0]+' '+color[1]:'border-teachpad-cardBorder bg-white hover:border-blue-200 hover:bg-blue-50/30');if(n.tag==='span'&&n.children.some(c=>typeof c==='string'&&c.trim()))p.className='text-sm font-semibold '+(enabled?color[2]:'text-teachpad-ink');if(n.tag==='svg'&&String(p.className).includes('lucide-check')&&!enabled)return null;}
  const action=String(n.props['data-tool-action']??''),choice=String(n.props['data-tool-choice']??'');
  if(worksheet&&n.children.some(child=>typeof child!=='string'&&child.props['data-tool-action']==='chapters_clear')){
   if(!ready)return null;
   p['data-worksheet-selection']=true;
  }
  if(worksheet&&step===1&&p['data-tool-form-part']==='actions'&&note){
   return createElement(n.tag,p,...children(),<p className="worksheet-source-status" role="status">{note}</p>);
  }
  if(worksheet&&step===2){
   if(n.binding==='questionTotal')return createElement(n.tag,{...p,'aria-live':'polite','data-testid':'worksheet-question-total'},`عدد الأسئلة: ${questionTotal}`);
   if(n.tag==='h4'&&plain(n).trim()==="Great! You're all set.")return createElement(n.tag,p,worksheetReady?'الورقة جاهزة للإنشاء':'راجع إعدادات الورقة');
   if(n.tag==='p'&&plain(n).trim().startsWith('Click Generate Worksheet')){
    const status=!questionTotal?'اختر نوع سؤال واحدًا على الأقل.':note??(worksheetReady?'ستُستخدم الدروس وأنواع الأسئلة التي اخترتها.':'أكمل اختيار الدروس قبل الإنشاء.');
    return createElement(n.tag,{...p,role:'status'},status);
   }
  }
  if(lessonPlan&&step===2){
   const lessonPlanReady=ready&&canGenerate&&!previewOnly;
   if(n.tag==='div'&&String(n.props.class).startsWith('rounded-2xl border border-teachpad-cardBorder bg-gradient-to-br from-emerald-50')){
    p['data-lesson-plan-readiness']=lessonPlanReady?'ready':'pending';
   }
   if(n.tag==='h4'&&plain(n).trim()==="Great! You're all set."){
    return createElement(n.tag,p,lessonPlanReady?'الخطة جاهزة للإنشاء':'راجع إعدادات الخطة');
   }
   if(n.tag==='p'&&plain(n).trim().startsWith('Click Generate Lesson Plan')){
    const status=note??(lessonPlanReady?'ستُبنى الخطة على الدرس ونواتج التعلم والمكوّنات المحددة.':'أكمل اختيار الدرس قبل الإنشاء.');
    return createElement(n.tag,{...p,role:'status'},status);
   }
  }
  if(!sharedForm&&n.tag==='h3'&&plain(n)==='What are you teaching?'&&groups.grade.some(c=>c.selected))return createElement(n.tag,p,groups.grade.find(c=>c.selected)!.label);
  if(n.binding?.startsWith('choices:')&&n.choiceTemplates){
   const group=n.binding.slice(8) as FlowGroup;
   const {key,...gridProps}=p;
   const items=groups[group];
   if(lessonPlan&&step===1&&group==='grade'&&items.length===1&&items[0].selected){
    return <p key={key} className="lesson-plan-fixed-source">{items[0].label}</p>;
   }
   if(worksheet&&step===1&&(group==='grade'||group==='subject')&&items.length===1&&items[0].selected){
    return <p key={key} className="worksheet-fixed-source">{items[0].label}</p>;
   }
   const placeholder=sharedForm?sourceChoicePlaceholder(group,groups):undefined;
   if(placeholder)return <p key={key} className="tool-source-placeholder">{placeholder}</p>;
   return <ToolSourceChoices key={key} group={group} items={groups[group]} templates={n.choiceTemplates} gridProps={gridProps} useBookIcon={!!topicLabel} worksheetUnits={worksheet||lessonPlan?groups.book.find(item=>item.selected)?.id:undefined}/>;
  }
  if(n.binding==='selectionCount')return createElement(n.tag,p,worksheet?worksheetSummary:`${selectedLessons.length} دروس محددة`);
  if(n.binding==='selectionSummary')return createElement(n.tag,p,selectedLabel||'اختر الدرس من كتابك');
  if(n.binding==='questionTotal')return createElement(n.tag,p,`عدد الأسئلة: ${config.rows.reduce((sum,r)=>sum+(r.enabled?r.count:0),0)}`);
  if(n.props['data-tool-surface']==='try_in_elif'&&n.props.role==='note'){
   return dismissed?null:<ToolAssistantBanner key={p.key} onOpen={assistant} onDismiss={()=>setDismissed(true)}/>;
  }
  if(action==='back')p.onClick=back;
  if(action==='theme_change'){const selected=(preview[action]??'light')===choice;const original=String(p.className),base=original.split(' ring-4 ')[0].split(' border-teachpad-red/80')[0];p['aria-pressed']=selected;p.className=base+' '+(selected?'ring-4 ring-rose-500/45 border-rose-500 shadow-[0_12px_28px_rgba(235,59,90,0.12)] scale-[1.02] z-10':'border-teachpad-red/80 hover:border-rose-500/50 hover:shadow-[0_8px_20px_rgba(0,0,0,0.03)]');p.onClick=()=>setPreview(c=>({...c,[action]:choice}));return createElement(n.tag,p,...children(),selected&&themeBadge&&!findNode(n,c=>c===themeBadge)?<Source key="theme-check" node={themeBadge}/>:null);}
  if(action==='step_back')p.onClick=previous;
  if(action==='step_next'){p.disabled=(!ready&&(!previewOnly||!!topicLabel))||busy;p.onClick=next;}
  if(action==='generate'){p.disabled=previewOnly||!ready||busy||!canGenerate||(worksheet&&!questionTotal);p.onClick=generate;p['data-unavailable-reason']=previewOnly?'TOOL_NOT_IMPLEMENTED':undefined;if(lessonPlan&&retrying)return createElement(n.tag,p,'إعادة المحاولة');}
  if(action==='objectives_suggest'){p.disabled=true;p.title='الاقتراح التلقائي غير متاح حاليًا';p['data-unavailable-reason']='OFFLINE_ONLY';}
  if(action==='learning_objective_change'){p.value=config.objectives??'';p.onChange=(e:React.ChangeEvent<HTMLTextAreaElement>)=>setConfig(c=>({...c,objectives:e.target.value}));}
  if(action==='topic_change'){
   if(topicLabel){
    p['aria-label']=topicLabel;
    p.placeholder='اكتب موضوعًا محددًا (اختياري)';
    p.value=preview.topic_change??'';
    p.onChange=(event:React.ChangeEvent<HTMLInputElement>)=>setPreview(current=>({...current,topic_change:event.target.value}));
   }else{
    p.value=selectedLabel;p.readOnly=true;p.title='الموضوع مرتبط بالدروس المحددة';
   }
  }
  if(action==='topic_suggestion'){
   if(!topicLabel||!selectedLabel)return null;
   p.onClick=()=>setPreview(current=>({...current,topic_change:selectedLabel}));
   return createElement(n.tag,p,selectedLabel);
  }
  if(presentation&&action==='instructions_change')p['aria-label']='تعليمات العرض';
  if(action==='chapters_clear'){p.onClick=clearLessons;p.disabled=!clearLessons||!ready||busy;}
  if(action==='duration_change'){const value=Number(n.props['data-tool-position']);p['aria-pressed']=config.duration===value;p.onClick=()=>setConfig(c=>({...c,duration:value}));}
  if(action==='language_change'&&n.tag==='button'){if(choice==='urdu')return null;const language=choice==='english'?'ar':'en';p['aria-pressed']=(preview[action]??'ar')===language;if(topicLabel)p['data-tool-form-part']='choice';p.onClick=()=>setPreview(c=>({...c,[action]:language}));return createElement(n.tag,p,...children().filter(c=>typeof c!=='string'),language==='ar'?'العربية':'الإنجليزية');}
  if(action==='language_change'&&n.tag==='select'){p.value=config.language??'ar';p.onChange=(e:React.ChangeEvent<HTMLSelectElement>)=>setConfig(c=>({...c,language:e.target.value}));return createElement(n.tag,p,<option value="ar">العربية</option>,<option value="en">الإنجليزية</option>);}
  if(action==='teaching_style_change'){p['aria-pressed']=config.approach===approach[choice];p.onClick=()=>setConfig(c=>({...c,approach:approach[choice]}));}
  if(action==='component_toggle'){const enabled=components.includes(choice);p.role='checkbox';p.tabIndex=0;p['aria-checked']=enabled;const toggle=()=>setConfig(c=>{const values=c.components??componentDefaults;return {...c,components:values.includes(choice)?values.filter(k=>k!==choice):[...values,choice]};});p.onClick=toggle;p.onKeyDown=(e:React.KeyboardEvent)=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();toggle();}};}
  if(action==='question_type_toggle'){const type=questionTypes[choice],row=config.rows.find(r=>r.type===type);p.disabled=!row;p['aria-pressed']=row?.enabled??false;p['data-unavailable-reason']=!row?'UNSUPPORTED_QUESTION_TYPE':undefined;p.title=!row?'هذا النوع غير مدعوم في مخطط المستند الحالي':undefined;p.onClick=()=>{if(type)setConfig(c=>({...c,rows:c.rows.map(r=>r.type===type?{...r,enabled:!r.enabled}:r)}));};}
  if(action.startsWith('count_')){const type=questionTypes[String(n.props['data-question-choice'])],field=n.props['data-count-field'] as 'count'|'marks',row=config.rows.find(r=>r.type===type);p.disabled=!row||!row.enabled;if(row&&type){if(action==='count_input'){p.value=row[field];p['aria-label']=`${field==='count'?'عدد':'علامات'} ${toolCopy(String(n.props['data-question-choice']))}`;p.onChange=(e:React.ChangeEvent<HTMLInputElement>)=>updateRow(type,field,Number(e.target.value));}else {
   const adjustment=action==='count_increase'?1:-1;
   const nextValue=row[field]+adjustment;
   if(worksheet&&(nextValue<1||nextValue>50))p.disabled=true;
   p.onClick=()=>updateRow(type,field,nextValue);
  }}}
  if(action==='difficulty_preset'){const value=difficulty[plain(n).trim()];p['aria-pressed']=config.difficulty===value;p.onClick=()=>setConfig(c=>({...c,difficulty:value}));}
  if(previewOnly&&action&&!['option_toggle','back','step_next','step_back','generate','topic_change'].includes(action)){
   const value=String(n.props['data-tool-choice']??n.props['data-tool-position']??plain(n).trim());p.onClick=()=>setPreview(c=>({...c,[action]:value}));const initial=all.find(c=>c.props['data-tool-action']===action&&(String(c.props.class).includes('text-white')||/border-(?:blue|emerald|cyan|violet|pink|amber)-300/.test(String(c.props.class))));const initialValue=initial?String(initial.props['data-tool-choice']??initial.props['data-tool-position']??plain(initial).trim()):undefined;p['aria-pressed']=(preview[action]??initialValue)===value;
   if(n.tag==='textarea'||n.tag==='input'){p.value=preview[action]??'';p.readOnly=false;p.onChange=(e:React.ChangeEvent<HTMLInputElement>)=>setPreview(c=>({...c,[action]:e.target.value}));}
   if(n.tag==='select'){p.value=preview[action]??String(findNode(n,c=>c.tag==='option')?.props.value??'');p.onChange=(e:React.ChangeEvent<HTMLSelectElement>)=>setPreview(c=>({...c,[action]:e.target.value}));}
  }
  if((component||option)&&n.tag==='div'&&n.props.class==='flex items-center gap-2'&&checkTemplate&&!findNode(n,c=>c.tag==='svg'&&String(c.props.class).includes('lucide-check'))){
   const enabled=component?components.includes(component):options[String(option!.props['data-tool-choice'])]??option!.props['data-tool-pressed']==='true';
   const color=component?palette[component][2]:String(findNode(option!,c=>c.tag==='div'&&String(c.props.class).includes('h-12'))?.props.class).split(' ').find(c=>c.startsWith('text-'))??'text-violet-500';
   return createElement(n.tag,p,...children(),enabled?<Source node={checkTemplate} render={(node,parts,r)=>createElement(node.tag,{...r,className:node===checkTemplate?'h-3.5 w-3.5 flex-shrink-0 '+color:r.className},...parts())}/>:null);
  }
  if(p['aria-pressed']!==undefined&&action&&action!=='question_type_toggle'){
   const peers=all.filter(c=>c.props['data-tool-action']===action),isActive=(c:typeof n)=>String(c.props.class).includes('text-white')||/border-(?:blue|emerald|cyan|violet|pink|amber)-300/.test(String(c.props.class));
   const selected=peers.find(isActive),idle=peers.find(c=>!isActive(c));if(selected&&idle)p.className=(p['aria-pressed']?selected:idle).props.class;
  }
  if(topicLabel&&n.tag==='button'&&p['aria-pressed']!==undefined)p['data-tool-form-part']='choice';
  return createElement(n.tag,p,...children());
 }}/>
 {extra}{note&&!worksheet&&!(sharedForm&&step===2)&&<p role="status">{note}</p>}
 </div>;
}
