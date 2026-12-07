/** Idempotent owner-scoped teaching assignment only; never seeds or edits documents. */
import {openProfileDb,defaultProfileDb,readTeacherCatalog} from '../server/local/profile-db.ts';
import {demoTeacherCatalog} from '../server/local/demo-catalog.ts';
const catalog=demoTeacherCatalog(readTeacherCatalog()),db=openProfileDb(defaultProfileDb);
try{
 const profile=db.getCurrentTeacherProfile({id:'local-teacher-1'});if(!profile)throw Error('teacher_not_found');
 const setup=profile.account.setup;
 if(!setup.teachingPairs.includes(catalog.practical.pair))db.replaceProfile({id:'local-teacher-1'},{...setup,teachingPairs:[...setup.teachingPairs,catalog.practical.pair]},catalog.tree);
 const updated=db.getCurrentTeacherProfile({id:'local-teacher-1'})!;
 console.log(JSON.stringify({owner:'local-teacher-1',practicalSubjectId:catalog.practical.subjectId,subjects:updated.account.setup.teachingPairs,sharedBookEdition:catalog.row.bookEditionId,documentsChanged:false,providerCalls:0}));
}finally{db.close();}
