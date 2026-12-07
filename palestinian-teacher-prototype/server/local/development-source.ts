import { mkdir,readFile,writeFile } from 'node:fs/promises';
import { join,resolve } from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { demoTeacherCatalog } from './demo-catalog.ts';
import { readTeacherCatalog } from './profile-db.ts';
import { developmentGrounding,digest } from './development-generation.ts';
import { readLocalImageDimensions } from './vision-cost-profile.ts';
import type { Principal } from '../curriculum/teacher-access.ts';
import type { TextbookGenerationRequest } from '../../src/data/textbook-pilot.ts';
const run=promisify(execFile);
export async function prepareDevelopmentSource(request:TextbookGenerationRequest,principal:Principal){
 const scope=developmentGrounding(request,principal,true),demo=demoTeacherCatalog(readTeacherCatalog());
 const pdf=resolve('curriculum-data',demo.book.file.path);
 const root=resolve('.ai-cache/grade11-smartphone-source',scope.provenance.pdfSha256,...(scope.provenance.assignmentId===demo.row.assignmentId?[]:[scope.context.anchor.subject.id]),scope.context.input.selection.lessonId);
 await mkdir(root,{recursive:true,mode:0o700});
 const pages=[];
 for(const page of scope.pages){
  const prefix=join(root,'page-'+page.physicalPage),path=prefix+'.webp';
  let bytes:Buffer;
  try{bytes=await readFile(path);await readLocalImageDimensions(path);}catch{
   await run('pdftoppm',['-f',String(page.physicalPage),'-l',String(page.physicalPage),'-singlefile','-scale-to','1536','-png',pdf,prefix],{timeout:20000});
   await run('cwebp',['-quiet','-q','90',prefix+'.png','-o',path],{timeout:20000});bytes=await readFile(path);
  }
  const dimensions=await readLocalImageDimensions(path);
  if(bytes.length<1000||bytes.length>4*1024*1024||Math.max(dimensions.width,dimensions.height)!==1536)throw Error('SOURCE_IMAGE_INVALID');
  pages.push({physicalPage:page.physicalPage,printedPage:page.printedPage,path,sha256:digest(bytes),...dimensions});
 }
 const source={version:'grade11-image-source-v1',assignmentId:scope.provenance.assignmentId,bookEditionId:scope.provenance.bookEditionId,pdfSha256:scope.provenance.pdfSha256,lessonId:scope.context.input.selection.lessonId,authority:'rendered_pdf_page',profile:'balanced-1536',extractedTextIncluded:false,ocrIncluded:false,rightsStatus:scope.provenance.rightsStatus,currentApplicability:'CURRENT_UNCONFIRMED',humanApproved:false,pages};
 const fingerprint=digest(JSON.stringify(source));
 const path=join(root,'source.json');await writeFile(path,JSON.stringify({source,fingerprint},null,2)+'\n',{mode:0o600});
 return {source,fingerprint,path,scope};
}
export async function verifyDevelopmentSource(prepared:Awaited<ReturnType<typeof prepareDevelopmentSource>>){
 const {source}=prepared,demo=demoTeacherCatalog(readTeacherCatalog());
 if(demo.book.file.sha256!==source.pdfSha256||digest(JSON.stringify(source))!==prepared.fingerprint||JSON.stringify(source.pages.map(p=>p.physicalPage))!==JSON.stringify(prepared.scope.pages.map(p=>p.physicalPage)))throw Error('SOURCE_IDENTITY_MISMATCH');
 for(const p of source.pages)if(digest(await readFile(p.path))!==p.sha256)throw Error('SOURCE_IMAGE_HASH_MISMATCH');
}
