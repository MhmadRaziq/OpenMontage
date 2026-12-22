import type {QuickCommand,PrintApproval} from '../lib/quick-edit';
import type { Artifact } from '../types';
import type { DocumentHistory } from '../lib/document-history';
export async function fetchDocumentHistory(id: string, send: typeof fetch): Promise<DocumentHistory> {
  const response=await send(`/api/grounding/artifacts/${encodeURIComponent(id)}/history`);
  if(!response.ok) throw Error('history_unavailable');
  return response.json();
}
export async function changeDocumentHistory(id: string, input: {
  action:'save'|'finalize'|'restore'|'duplicate';expectedVersion:number;artifact?:Artifact;version?:number;quick?:QuickCommand;printApproval?:PrintApproval;approval?:{version:number;fingerprint:string};
}, send: typeof fetch): Promise<{artifact:Artifact;history:DocumentHistory}> {
  const response=await send(`/api/grounding/artifacts/${encodeURIComponent(id)}/history`,{
    method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(input),
  });
  if(!response.ok){const body=await response.json().catch(()=>null);throw Error(body?.error==='quick_edit_failed'?body.reason:response.status===409?'history_conflict':'history_save_failed');}
  return response.json();
}
