"use client";
import {useState} from "react";
import {applicationOutcomeStages,type ApplicationDraft} from "../lib/career";
type Outcome=NonNullable<ApplicationDraft["outcome"]>;

export function ApplicationOutcome({draft,busy,onSave}:{draft:ApplicationDraft;busy:boolean;onSave:(outcome:ApplicationDraft["outcome"]|undefined)=>Promise<boolean>}){
  const [stage,setStage]=useState<Outcome["stage"]|"">(draft.outcome?.stage || "");
  const [note,setNote]=useState(draft.outcome?.note || "");
  const changed=stage!==(draft.outcome?.stage || "") || note!== (draft.outcome?.note || "");
  return <details className="outcome-editor"><summary>Outcome · {draft.outcome?.stage || "Not recorded"}</summary><p>Record only an outcome you know. Studio does not infer one from dates, links or email.</p><label>Outcome stage<select value={stage} onChange={e=>setStage(e.target.value as typeof stage)}><option value="">No outcome recorded</option>{applicationOutcomeStages.map(value=><option key={value}>{value}</option>)}</select></label><label>Outcome note<textarea maxLength={4000} rows={3} value={note} onChange={e=>setNote(e.target.value)} placeholder="Optional context, interview round or reason"/></label><button type="button" className="button outline" disabled={busy || !changed || !stage} onClick={()=>void onSave({stage:stage as Outcome["stage"],note,updatedAt:new Date().toISOString()})}>{busy?"Saving…":"Save outcome"}</button>{draft.outcome && <button type="button" className="text-button" disabled={busy} onClick={()=>void onSave(undefined).then(saved=>{if(saved){setStage("");setNote("");}})}>Clear outcome</button>}</details>;
}
