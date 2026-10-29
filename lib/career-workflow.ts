import type { ApplicationDraft, CareerWorkspace } from "./career";

/** Posting edits invalidate prior fit assessments, preserving links for review. */
export function patchApplication(draft: ApplicationDraft, patch: Partial<ApplicationDraft>, now = new Date().toISOString()): ApplicationDraft {
  const next = {...draft,...patch};
  if (patch.jobDescription !== undefined && patch.jobDescription !== draft.jobDescription) {
    next.requirements = (patch.requirements ?? draft.requirements ?? []).map(r=>({...r,match:"Unreviewed"}));
    if (!Object.hasOwn(patch,"jobPosting")) next.jobPosting=undefined;
    if (!Object.hasOwn(patch,"jobDescriptionKind")) next.jobDescriptionKind="Saved summary / unverified";
    next.status="In review";
  }
  if (patch.url !== undefined && patch.url !== draft.url) {
    if (!Object.hasOwn(patch,"jobPosting")) next.jobPosting=undefined;
    if (!Object.hasOwn(patch,"jobDescriptionKind")) next.jobDescriptionKind="Saved summary / unverified";
    next.requirements=(next.requirements || []).map(r=>({...r,match:"Unreviewed"}));
    next.status="In review";
  }
  if (patch.resume !== undefined && patch.resume !== draft.resume) {
    next.resumeUpdatedAt=now;
    // A manual edit may replace the whole document. Keep provenance only when
    // the caller explicitly supplies provenance for the new resume (for
    // example, when accepting a model proposal or restoring a prior version).
    if (!Object.hasOwn(patch,"resumeBasisHash")) next.resumeBasisHash=undefined;
    if (!Object.hasOwn(patch,"claudeReview")) next.claudeReview=undefined;
  }
  return next;
}

export type ResumePostingBasisStatus = "missing-posting" | "unconfirmed" | "stale" | "current";

/** Describes whether the saved resume is tied to this exact full posting. */
export function resumePostingBasisStatus(draft: ApplicationDraft): ResumePostingBasisStatus {
  if (draft.jobDescriptionKind !== "Full posting" || !draft.jobPosting?.hash) return "missing-posting";
  if (!draft.resumeBasisHash) return "unconfirmed";
  return draft.resumeBasisHash === draft.jobPosting.hash ? "current" : "stale";
}

/**
 * Records a user's explicit manual review against the current posting.
 * This intentionally returns no model-review metadata.
 */
export function confirmManualResumeBasis(draft: ApplicationDraft): Pick<ApplicationDraft,"resumeBasisHash"|"status"> {
  if (!draft.resume.trim()) throw new Error("Add resume text before confirming its posting basis.");
  if (resumePostingBasisStatus(draft) === "missing-posting") throw new Error("Confirm the full posting before confirming this resume's basis.");
  return {resumeBasisHash:draft.jobPosting!.hash,status:"In review"};
}
export function reconcileEvidence(workspace: CareerWorkspace): CareerWorkspace {
  const usable = new Set(workspace.entries.filter(e=>!e.pendingRecalculation && ["Profile","Experience","Client portfolio","Project portfolio","Skills","Achievements"].includes(e.category) && ["User confirmed","Resume supported"].includes(e.status)).map(e=>e.id));
  return {...workspace,drafts:workspace.drafts.map(d=>({...d,requirements:d.requirements?.map(r=>r.match==="Supported" && !r.evidenceIds.some(id=>usable.has(id)) ? {...r,match:"Unreviewed"} : r)}))};
}
export function applicationReadiness(draft: ApplicationDraft) {
  const required=(draft.requirements || []).filter(r=>r.importance==="Required");
  const checks=[
    {label:"Full posting captured",passed:draft.jobDescriptionKind==="Full posting" && Boolean(draft.jobDescription?.trim())},
    {label:"Resume drafted",passed:Boolean(draft.resume.trim())},
    {label:"Requirement review started",passed:Boolean(draft.requirements?.length)},
    {label:"Required qualifications reviewed",passed:required.length>0 && required.every(r=>r.match!=="Unreviewed")},
    {label:"Open revision requests resolved",passed:!(draft.editRequests || []).some(r=>r.status==="Open")},
  ];
  return {checks,complete:checks.filter(c=>c.passed).length,total:checks.length,gaps:required.filter(r=>r.match==="Gap" || r.match==="Partial").length};
}
export function todayPacific(date = new Date()) {return new Intl.DateTimeFormat("en-CA",{timeZone:"America/Los_Angeles",year:"numeric",month:"2-digit",day:"2-digit"}).format(date);}
export function applicationPriorities(drafts: ApplicationDraft[], today = todayPacific()) {
  return drafts.flatMap(d=>{
    const plan=d.applicationPlan;
    const rows:{draft:ApplicationDraft;kind:string;date:string;text:string;overdue:boolean}[]=[];
    if(plan?.dueDate) rows.push({draft:d,kind:"Next action",date:plan.dueDate,text:plan.nextAction || "Review this application's next step",overdue:plan.dueDate<today});
    if(plan?.followUpDate) rows.push({draft:d,kind:"Follow-up",date:plan.followUpDate,text:"Review whether a follow-up is appropriate",overdue:plan.followUpDate<today});
    if(plan?.interviewDate) rows.push({draft:d,kind:"Interview",date:plan.interviewDate,text:"Prepare your examples and questions",overdue:plan.interviewDate<today});
    return rows;
  }).sort((a,b)=>a.date.localeCompare(b.date) || a.draft.company.localeCompare(b.draft.company));
}
