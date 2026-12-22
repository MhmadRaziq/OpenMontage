export type BookDetailsData={pageCount:number;units:{id:string;title:string;lessons:{id:string;title:string;page?:number;endPage?:number;groundingReady:boolean}[]}[]};
export type SourceBookChapter={id:string;title:string;chapter_title:string;number:number;source_id:string;unitId:string;page?:number;endPage?:number;groundingReady:boolean};
/** Page coordinates come exclusively from the owned source outline, never from titles. */
export function bookChapters(details:BookDetailsData|null|undefined):SourceBookChapter[]{
 const chapters=(details?.units??[]).flatMap(unit=>unit.lessons.map(lesson=>({...lesson,source_id:lesson.id,chapter_title:lesson.title,unitId:unit.id,number:0})));
 return chapters.map((chapter,index)=>{
  const start=chapter.page;
  const valid=Number.isInteger(start)&&Number(start)>0&&Number(start)<=Number(details?.pageCount);
  const end=valid&&Number.isInteger(chapter.endPage)&&Number(chapter.endPage)>=Number(start)&&Number(chapter.endPage)<=Number(details?.pageCount)?chapter.endPage:undefined;
  return {...chapter,page:valid?start:undefined,endPage:end,number:index+1};
 });
}
export function bookTool(path:string):'worksheet'|'lesson_plan'|'exam'|null{
 return path==='/dashboard/worksheets/new'?'worksheet':path==='/dashboard/lesson-plans/new'?'lesson_plan':path==='/dashboard/notes-generator'?'exam':null;
}
export function readerScope(chapters:SourceBookChapter[],pageCount:number,id:unknown){
 if(id==='__book__')return {startPage:1,pageCount};
 const chapter=chapters.find(c=>c.id===id);
 return chapter?.page&&chapter.endPage?{startPage:chapter.page,pageCount:chapter.endPage-chapter.page+1}:null;
}
