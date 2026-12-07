import {initialState} from '../../src/lib/storage.ts';
import {appendVersion,createHistory} from '../../src/lib/document-history.ts';
import type {Artifact} from '../../src/types.ts';
import type {HistoryExample} from '../../src/lib/teacher-preferences.ts';

export function preferenceExample(index:number,edit:(a:Artifact)=>void=(a)=>{a.difficulty='سهل';}):HistoryExample{
 const a=structuredClone(initialState().artifacts[0]);
 a.id=crypto.randomUUID();a.target=a.questions.reduce((n,q)=>n+q.marks,0);
 a.scope.lessonIds=[`lesson-${index%3}`];a.scope.lessonLabels=[`درس ${index%3}`];
 a.generationMeta={...a.generationMeta!,mode:'real',provider:'offline-fixture',model:'offline-fixture',sourceLessonIds:a.scope.lessonIds};
 const current=structuredClone(a);edit(current);
 const history=appendVersion(createHistory(a),current,'FINAL');
 history.versions.at(-1)!.createdAt=`2026-11-${20+index%2}T10:00:00.000Z`;
 return{history,current};
}
export const preferenceExamples=(count=3,edit?:(a:Artifact)=>void)=>Array.from({length:count},(_,i)=>preferenceExample(i,edit));
