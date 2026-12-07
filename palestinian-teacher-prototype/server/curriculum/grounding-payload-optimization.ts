import { execFile } from 'node:child_process';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { imagePatchUpperBound, readLocalImageDimensions, REQUEST_OVERHEAD_TOKEN_ALLOWANCE } from '../local/vision-cost-profile.ts';
import { hash, validateBundle, type GroundingSourceBundle } from './grounding-source.ts';
const exec = promisify(execFile);
export const AUTHORITY_INSTRUCTION = 'The rendered textbook page images are authoritative. OCR text is supporting transcription only and may contain omissions, incorrect diacritics, notation errors, or formatting errors. When OCR conflicts with the visible page, use the visible page. Do not infer or invent textbook content that is not visible.';
export function compactOcr(text: string) { return text.normalize('NFC').replace(/\r\n?/g,'\n').split('\n').map(line => line.replace(/[\t ]+$/g,'')).join('\n').replace(/\n{3,}/g,'\n\n'); }
export type ImageRepresentation = { data: string; width: number; height: number; bytes: number; sha256: string; cache: 'hit' | 'miss' };
export async function optimizedImage(source: string, pdfSha: string, page: number, edge: number, cacheDir: string): Promise<ImageRepresentation> {
  if (![1024,1280,1536,1792,2048].includes(edge)) throw Error('INVALID_IMAGE_EDGE');
  const original = await readFile(source); const key = hash(JSON.stringify([pdfSha,page,hash(original),'visual-pilot-2400-v1',edge,'webp-q90-v1']));
  await mkdir(cacheDir,{recursive:true,mode:0o700}); const file=join(cacheDir,key+'.webp'); const meta=join(cacheDir,key+'.json');
  const load = async (cache:'hit'|'miss') => { const record=JSON.parse(await readFile(meta,'utf8')) as {key:string;sha256:string}; const data=await readFile(file); if(record.key!==key || hash(data)!==record.sha256) throw Error('INVALID_IMAGE_CACHE'); const size=await readLocalImageDimensions(file); if(Math.max(size.width,size.height)!==edge) throw Error('INVALID_IMAGE_DIMENSIONS'); return {data:data.toString('base64'),...size,bytes:data.length,sha256:record.sha256,cache}; };
  try { return await load('hit'); } catch { /* rebuild damaged or missing cache */ }
  const temp=join(cacheDir,key+'.'+crypto.randomUUID());
  try { await exec('dwebp',[source,'-o',temp+'.png'],{timeout:20000}); await exec('cwebp',['-quiet','-q','90','-resize','0',String(edge),temp+'.png','-o',temp+'.webp'],{timeout:20000}); const data=await readFile(temp+'.webp'); await writeFile(temp+'.json',JSON.stringify({key,sha256:hash(data)}),{mode:0o600}); await rename(temp+'.webp',file); await rename(temp+'.json',meta); return await load('miss'); } finally { await Promise.all(['.png','.webp','.json'].map(ext=>rm(temp+ext,{force:true}))); }
}
export type Payload = { instruction:string; pages:{physicalPage:number; image:{mimeType:'image/webp';data:string}; supportingTranscription:string}[] };
export function makePayload(bundle: GroundingSourceBundle, images: ImageRepresentation[]) {
  validateBundle(bundle); if(images.length!==7 || images.some(i=>!i.data)) throw Error('INVALID_IMAGE_SET');
  const payload:Payload={instruction:AUTHORITY_INSTRUCTION,pages:bundle.pages.map((page,i)=>({physicalPage:page.physicalPage,image:{mimeType:'image/webp',data:images[i].data},supportingTranscription:compactOcr(page.ocr.text)}))};
  const imageTokens=images.reduce((n,i)=>n+imagePatchUpperBound(i.width,i.height).tokenUpperBound,0);
  const ocrTokens=payload.pages.reduce((n,p)=>n+Math.ceil(p.supportingTranscription.length/2),0);
  const instructionTokens=Math.ceil(payload.instruction.length/2); const metadataTokens=REQUEST_OVERHEAD_TOKEN_ALLOWANCE;
  return {payload,estimate:{imageTokens,ocrTokens,instructionTokens,metadataTokens,total:imageTokens+ocrTokens+instructionTokens+metadataTokens}};
}
