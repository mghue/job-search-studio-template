import type { ApplicationDraft } from "./career";
export type DraftRecovery={draftId:string;baseRevision:number;capturedAt:string;resume:string;letter:string;jobDescription:string;feedback:string;evidenceTitle:string;evidenceBody:string;evidenceCategory:"Skills"|"Project portfolio"|"Experience"};
/** Recover only editable text, never stale evidence mappings or workspace revisions. */
export function parseDraftRecovery(raw:string|null,draftId:string):DraftRecovery|null {
  if(!raw || raw.length>130000)return null;
  try{const data=JSON.parse(raw);if(!data || data.draftId!==draftId || !Number.isSafeInteger(data.baseRevision) || data.baseRevision<0 || !Number.isFinite(Date.parse(data.capturedAt)))return null;
    const limits={resume:20000,letter:12000,jobDescription:60000,feedback:4000,evidenceTitle:180,evidenceBody:3000};
    for(const [key,max] of Object.entries(limits))if(typeof data[key]!=="string" || data[key].length>max)return null;
    if(!["Skills","Project portfolio","Experience"].includes(data.evidenceCategory))return null;
    return data as DraftRecovery;
  }catch{return null;}
}
export function recoveryHasChanges(recovery:DraftRecovery,draft:ApplicationDraft) {
  return recovery.resume!==draft.resume || recovery.letter!==draft.letter || recovery.jobDescription!==(draft.jobDescription || "") || Boolean(recovery.feedback.trim() || recovery.evidenceTitle.trim() || recovery.evidenceBody.trim());
}
