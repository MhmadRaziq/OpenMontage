import type {ComponentType} from 'react';
export const OriginalWorkspaceHeader:ComponentType<{title:string;label:string;back:()=>void;save:()=>void;pdf:()=>void;openBook?:()=>void;saving:boolean;canSave:boolean;canPrint:boolean;activeView?:string;changeView?:(tab:string)=>void;expanded?:boolean;toggleExpand?:()=>void}>;
