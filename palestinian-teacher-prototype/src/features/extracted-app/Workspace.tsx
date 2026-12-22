import {createContext,useContext,useState,type ReactNode} from 'react';
import * as jsx from 'react/jsx-runtime';
import {BookPreviewPane} from '../BooksLibrary';
import {OriginalWorkspaceHeader} from './original-workspace-header.js';
import './workspace-header-original.css';
const Context=createContext({canSave:false,canPrint:false,canOpenBook:false});
const copy:Record<string,string>={'Workspace views':'مساحة المستند','NCERT Textbook':'كتاب المنهاج','Close workspace':'العودة للإعدادات','Save':'حفظ كمسودة','Save to library':'حفظ كمسودة','Saved':'محفوظ','Saved to your library':'محفوظ في أعمالك','Saving…':'جار الحفظ…','Export PDF':'تنزيل PDF','Preparing…':'جار التحضير…','Exit full screen':'الخروج من ملء الشاشة','Full screen':'ملء الشاشة','Collapse':'تصغير','Expand':'تكبير'};
function translate(value:ReactNode):ReactNode{return typeof value==='string'?copy[value]??value:Array.isArray(value)?value.map(translate):value;}
function Control(props:Record<string,any>){const state=useContext(Context),action=props['data-elif-action'];return <button {...props} disabled={action==='document_save'?!state.canSave||props.disabled:action==='document_pdf'?!state.canPrint||props.disabled:action==='textbook_tab'?!state.canOpenBook:props.disabled}/>;}
function element(type:any,props:Record<string,any>,key?:string,multiple=false){const p={...props};if(typeof type==='string'){p['data-source-node']=true;for(const attr of ['title','aria-label'])if(typeof p[attr]==='string')p[attr]=copy[p[attr]]??(p[attr].startsWith('Download ')?'تنزيل المستند بصيغة PDF':p[attr]);if(type==='button')type=Control;}if('children'in p)p.children=translate(p.children);return(multiple?jsx.jsxs:jsx.jsx)(type,p,key);}
export const workspaceJsx={jsx:element,jsxs:(type:any,props:Record<string,any>,key?:string)=>element(type,props,key,true),Fragment:jsx.Fragment};
export function SourceWorkspace({title,label,back,save,pdf,openBook,bookId,lessonId,busy,canSave,canPrint,hideHeader,view:controlledView,changeView,children}:{title:string;label:string;back:()=>void;save:()=>void;pdf:()=>void;openBook?:()=>void;bookId?:string;lessonId?:string;busy:boolean;canSave:boolean;canPrint:boolean;hideHeader?:boolean;view?:string;changeView?:(tab:string)=>void;children:ReactNode}){
 const [localView,setLocalView]=useState('doc'),[expanded,setExpanded]=useState(false);
 const view=controlledView??localView;
 return <Context.Provider value={{canSave,canPrint,canOpenBook:!!bookId||!!openBook}}><div className="source-document-workspace workspace-root jsx-86c2aed31d74b662 screen-only" dir="rtl">
 {!hideHeader&&<OriginalWorkspaceHeader title={title} label={label} back={back} save={save} pdf={pdf} openBook={openBook} saving={busy} canSave={canSave} canPrint={canPrint} activeView={view} changeView={tab=>{if(tab==='textbook'&&!bookId){openBook?.();return;}setLocalView(tab);changeView?.(tab);}} expanded={expanded} toggleExpand={()=>setExpanded(v=>!v)}/>}
 <div data-source-node className="jsx-86c2aed31d74b662 workspace-body-container"><div data-source-node className={view==='doc'?"jsx-86c2aed31d74b662 workspace-scroll elif-print-target":"jsx-86c2aed31d74b662 workspace-textbook-wrapper"}>{view==='doc'?children:bookId?<BookPreviewPane id={bookId} lessonId={lessonId} expanded={expanded} toggleExpand={()=>setExpanded(v=>!v)} close={()=>{setLocalView('doc');changeView?.('doc');}}/>:null}</div></div>
 </div></Context.Provider>;
}
