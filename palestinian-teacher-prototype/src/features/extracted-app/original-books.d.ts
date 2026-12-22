import type {ComponentType} from 'react';
import type {BookChapter} from './BookSourceRuntime';
export const OriginalBookDetails:ComponentType<{book:{title:string;subject:string;cover_image_url:string};board:{name:string};classItem:{name:string};chapters:BookChapter[];loadingChapters:boolean;expandedChapterId:string|null;onToggleChapter:(id:string)=>void;onBack:()=>void}>;
export const OriginalBookReader:ComponentType<{sourceId:string;initialPage?:number;inWorkspace?:boolean;chapterTitle?:string;bookTitle?:string;onClose:()=>void;isExpanded?:boolean;onToggleExpand?:()=>void}>;
