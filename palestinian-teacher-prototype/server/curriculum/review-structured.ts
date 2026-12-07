import { createHash } from 'node:crypto';
export type ReviewBlockType =
  | 'prose' | 'figure_label' | 'caption' | 'activity_heading' | 'materials_heading'
  | 'materials' | 'work_steps_heading' | 'work_step' | 'ambiguous_figure_text';
export type ReviewBlock = { type: ReviewBlockType; text: string; sourceIds: string[]; bbox?: number[]; figureId?: string };
export type StructuredPage = { version: 'structured_v2'; physicalPage: number; blocks: ReviewBlock[];
  sourceTextHash?: string; sourceIdentityHash?: string };
export function structuredFingerprint(candidate: StructuredPage) {
  const canonical: unknown[] = [candidate.version,candidate.physicalPage,candidate.blocks.map(block => [block.type,block.text,block.sourceIds,block.bbox ?? null,block.figureId ?? null])];
  if(candidate.sourceTextHash || candidate.sourceIdentityHash) canonical.push(candidate.sourceTextHash ?? null, candidate.sourceIdentityHash ?? null);
  return createHash('sha256').update(JSON.stringify(canonical)).digest('hex');
}
export function structuredPlainText(candidate: StructuredPage) { return candidate.blocks.map(block => block.text).join('\n'); }
export function structuredCoverage(candidate: StructuredPage, base: { text: string; sourceIndices: (number | null)[] }) {
  const characters=Array.from(base.text), source=new Map<string,string>();
  if(characters.length!==base.sourceIndices.length) throw Error('STRUCTURED_BASE_INVALID');
  for(const [i,id] of base.sourceIndices.entries()) if(id!==null) { if(source.has(String(id))) throw Error('STRUCTURED_BASE_DUPLICATE'); source.set(String(id),characters[i]); }
  const seen=new Set<string>(); let duplicates=0, unexpected=0;
  for(const block of candidate.blocks) {
    if(!['prose','figure_label','caption','activity_heading','materials_heading','materials','work_steps_heading','work_step','ambiguous_figure_text'].includes(block.type) || !block.text || !block.sourceIds.length ||
      (block.type==='figure_label' && (!block.bbox || block.bbox.length!==4)) || (block.bbox && (block.bbox.length!==4 || block.bbox.some(n=>!Number.isFinite(n))))) throw Error('STRUCTURED_BLOCK_INVALID');
    const chars=Array.from(block.text).filter(c=>!/\s/u.test(c));
    if(chars.length!==block.sourceIds.length) throw Error('STRUCTURED_BLOCK_CHARACTERS');
    for(const [i,id] of block.sourceIds.entries()){if(seen.has(id)) duplicates++; seen.add(id);if(source.get(id)!==chars[i]) unexpected++;}
  }
  const missing=[...source.keys()].filter(id=>!seen.has(id)).length;
  return { missing, duplicates, unexpected, sourceCount:source.size, emitted:seen.size };
}
