"use client";
import Link from "next/link";

import { useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import type { ApplicationDraft, CareerWorkspace } from "../../lib/career";
import type { Lead } from "../../lib/job-data";
import { CareerDocumentPreview } from "../../components/career-requirements";
import { addTailoringEvidence } from "../../lib/career-review";
import { compareSkills, comparisonHighlights, customSkillTerms } from "../../lib/skill-overlap";
import { SkillHighlights } from "../../components/skill-highlights";
import { SkillOverlapReview } from "../../components/skill-overlap-review";
import { ResumeCoach } from "../../components/resume-coach";
import { AtsOptimizer } from "../../components/ats-optimizer";
import { confirmManualResumeBasis, patchApplication, resumePostingBasisStatus } from "../../lib/career-workflow";
import {WorkflowNav,DotRequest,draftRequest,ReviewStates,ReviewProvenance} from "../../components/studio-workflow";
import { DocumentHistory } from "../../components/document-history";
import { ApplicationPlan } from "../../components/application-plan";
import { ApplicationKit } from "../../components/application-kit";
import { parseDraftRecovery, recoveryHasChanges, type DraftRecovery } from "../../lib/draft-recovery";

export default function ReviewPage() {
  const [workspace, setWorkspace] = useState<CareerWorkspace | null>(null);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [revision, setRevision] = useState(0);
  const [draftId, setDraftId] = useState("");
  const [leadId, setLeadId] = useState("");
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [saveError, setSaveError] = useState("");
  const [notice, setNotice] = useState("");
  const [feedback, setFeedback] = useState("");
  const [mobilePane, setMobilePane] = useState<"resume" | "posting">("resume");
  const [editResume, setEditResume] = useState(false);
  const [editJD, setEditJD] = useState(false);
  const [importing, setImporting] = useState(false);
  const [evidenceTitle,setEvidenceTitle]=useState("");
  const [evidenceBody,setEvidenceBody]=useState("");
  const [evidenceCategory,setEvidenceCategory]=useState<"Skills"|"Project portfolio"|"Experience">("Skills");
  const [highlightSkills, setHighlightSkills] = useState(false);
  const [customTerms, setCustomTerms] = useState<string[]>([]);
  const [recovery,setRecovery]=useState<DraftRecovery|null>(null);
  const [recoveryKey,setRecoveryKey]=useState("");
  const savingLock = useRef(false);
  const evidenceTitleInput = useRef<HTMLInputElement>(null);
  const evidenceSection = useRef<HTMLElement>(null);
  const draft = workspace?.drafts.find(d => d.id === draftId);
  const skillComparison = useMemo(() => compareSkills(draft?.resume || "", draft?.jobDescription || "", customTerms, workspace?.gapTerms), [draft?.resume, draft?.jobDescription, customTerms, workspace?.gapTerms]);
  const postingHighlights = useMemo(() => highlightSkills ? comparisonHighlights(skillComparison, "posting") : [], [highlightSkills, skillComparison]);
  const lead = leads.find(l => l.id === leadId || l.id === draft?.leadId);
  const resumeBasisStatus = draft ? resumePostingBasisStatus(draft) : "missing-posting";

  useEffect(() => {
    try { const savedTheme = localStorage.getItem("job-studio-theme"); if (savedTheme === "dark" || savedTheme === "light") { document.documentElement.dataset.theme = savedTheme; document.documentElement.style.colorScheme = savedTheme; } } catch { /* Retain the layout's device-based theme when storage is unavailable. */ }
    const highlightFrame=requestAnimationFrame(()=>{try { setHighlightSkills(localStorage.getItem("job-studio-highlight-skills") === "true"); } catch { /* The toggle works without browser storage. */ }});
    Promise.all([fetch("/api/career", {cache:"no-store"}), fetch("/api/leads", {cache:"no-store"}).catch(() => null)])
      .then(async ([a,b]) => {
        if (!a.ok) throw new Error("Could not load your review workspace. Reload to try again.");
        const career = await a.json() as {workspace:CareerWorkspace; revision:number}; const jobs = b?.ok ? await b.json() as {leads:Lead[]} : {leads:[]};
        if (!b?.ok) setNotice("Your resume workspace is available. The job board could not load; reload to retry it.");
        setWorkspace(career.workspace); setRevision(career.revision); setLeads(jobs.leads);
        const query = new URLSearchParams(window.location.search);
        const requestedLead = query.get("lead") || "";
        const requestedDraft = query.get("draft") || "";
        const selected = career.workspace.drafts.find((d: ApplicationDraft) => requestedDraft ? d.id === requestedDraft : requestedLead ? d.leadId === requestedLead : Boolean(d.leadId));
        setLeadId(requestedLead || selected?.leadId || ""); setDraftId(selected?.id || "");
        if ((requestedDraft && !selected) || (requestedLead && !jobs.leads.some((l: Lead) => l.id === requestedLead))) setError("This saved job or draft could not be found. Choose another below.");
      }).catch(e => setError(e.message));
    return()=>cancelAnimationFrame(highlightFrame);
  }, []);
  useEffect(() => {
    const guard = (e: BeforeUnloadEvent) => { if (dirty || feedback.trim() || evidenceTitle.trim() || evidenceBody.trim()) { e.preventDefault(); e.returnValue = ""; } };
    window.addEventListener("beforeunload", guard); return () => window.removeEventListener("beforeunload", guard);
  }, [dirty, feedback, evidenceTitle, evidenceBody]);

  const hydrateCustomTerms=useEffectEvent(() => {
    if (!draftId) return;
    try {
      const saved = draft?.customTerms ?? JSON.parse(localStorage.getItem(`job-studio-skill-terms:${draftId}`) || "[]");
      const labels=Array.isArray(saved) ? customSkillTerms(saved).map(term => term.label) : [];
      setCustomTerms(labels);
      if(draft && !draft.customTerms && labels.length)update({customTerms:labels});
    } catch { setCustomTerms([]); }
  });
  useEffect(()=>{const frame=requestAnimationFrame(()=>hydrateCustomTerms());return()=>cancelAnimationFrame(frame);},[draftId]);
  const hydrateRecovery=useEffectEvent(()=>{
    if(!draft)return;
    const key=`job-studio-recovery:${draft.id}`;
    try{const cached=parseDraftRecovery(localStorage.getItem(key),draft.id);setRecovery(cached && recoveryHasChanges(cached,draft)?cached:null);}
    catch{setRecovery(null);}
    setRecoveryKey(key);
  });
  useEffect(()=>{const frame=requestAnimationFrame(()=>hydrateRecovery());return()=>cancelAnimationFrame(frame);},[draftId]);
  useEffect(()=>{
    if(!draft || recovery || recoveryKey!==`job-studio-recovery:${draft.id}`)return;
    const timer=setTimeout(()=>{
      try{
        if(!dirty && !feedback.trim() && !evidenceTitle.trim() && !evidenceBody.trim()){localStorage.removeItem(recoveryKey);return;}
        const snapshot:DraftRecovery={draftId:draft.id,baseRevision:revision,capturedAt:new Date().toISOString(),resume:draft.resume,letter:draft.letter,jobDescription:draft.jobDescription || "",feedback,evidenceTitle,evidenceBody,evidenceCategory};
        localStorage.setItem(recoveryKey,JSON.stringify(snapshot));
      }catch{/* Saved workspace and manual backup remain available when browser storage is full. */}
    },600);
    return()=>clearTimeout(timer);
  },[draft,dirty,feedback,evidenceTitle,evidenceBody,evidenceCategory,revision,recovery,recoveryKey]);
  function restoreRecovery(){if(!recovery)return;update({resume:recovery.resume,letter:recovery.letter,jobDescription:recovery.jobDescription,status:"In review"});setFeedback(recovery.feedback);setEvidenceTitle(recovery.evidenceTitle);setEvidenceBody(recovery.evidenceBody);setEvidenceCategory(recovery.evidenceCategory);setRecovery(null);setNotice("Browser recovery restored for review. Review the current posting and save changes to retain it across devices.");}
  function discardRecovery(){try{localStorage.removeItem(recoveryKey);}catch{}setRecovery(null);}
  function toggleSkillHighlights(enabled: boolean) {
    setHighlightSkills(enabled);
    try { localStorage.setItem("job-studio-highlight-skills", String(enabled)); } catch { /* View preference remains usable. */ }
  }
  function changeCustomTerms(terms: string[]) {
    const labels = customSkillTerms(terms).map(term => term.label);
    setCustomTerms(labels);
    update({customTerms:labels});
    try { localStorage.setItem(`job-studio-skill-terms:${draftId}`, JSON.stringify(labels)); } catch { /* Comparison still works for this session. */ }
  }
  function addSkillEvidence(title: string) {
    if (evidenceTitle.trim() || evidenceBody.trim()) { setError("Save or clear your current career detail before adding another. Your text has been retained."); evidenceTitleInput.current?.focus(); return; }
    setEvidenceTitle(title.slice(0,180)); setEvidenceCategory("Skills");
    evidenceSection.current?.scrollIntoView({block:"start",behavior:"auto"});
    evidenceTitleInput.current?.focus({preventScroll:true});
  }
  function locateSkill(id: string) {
    const term = skillComparison.find(row => row.id === id);
    const isMobile = window.matchMedia("(max-width: 760px)").matches;
    if (isMobile) setMobilePane(term?.resumeHits.length ? "resume" : "posting");
    requestAnimationFrame(() => {
      for (const pane of document.querySelectorAll<HTMLElement>(".review-scroll")) {
        if (!pane.getClientRects().length) continue;
        const hit = pane.querySelector<HTMLElement>(`[data-skill-id="${CSS.escape(id)}"]`);
        if (!hit) continue;
        if (isMobile) {
          const top = window.scrollY + hit.getBoundingClientRect().top - 85;
          window.scrollTo({top, behavior:"auto"});
        } else pane.scrollTo({top:pane.scrollTop + hit.getBoundingClientRect().top - pane.getBoundingClientRect().top - 90,behavior:"auto"});
      }
    });
    if (editResume || editJD) setNotice("Open both reading previews to locate highlighted terms in both documents.");
  }
  function chooseMobilePane(pane: "resume" | "posting") {
    setMobilePane(pane);
    requestAnimationFrame(() => document.getElementById("review-documents")?.scrollIntoView({block:"start",behavior:"auto"}));
  }

  function prepareRevisionRequest(text: string) {
    if ((draft?.editRequests?.length || 0)>=30) {setError("This application has 30 revision requests. Review existing requests before adding more.");return;}
    if (feedback.trim()) { setError("Save or clear your current edit request first. Your text has been retained."); return; }
    setFeedback(text);
    document.getElementById("review-feedback")?.focus();
    document.getElementById("review-feedback")?.scrollIntoView({block:"center"});
    setNotice("Revision request prepared below. Review it, then choose Save edit request.");
  }

  function update(values: Partial<ApplicationDraft>) {
    if (!workspace || !draft) return;
    setWorkspace({...workspace, drafts: workspace.drafts.map(d => d.id === draft.id ? patchApplication(d,values) : d)});
    setDirty(true); setNotice("");
  }
  function confirmResumeBasis() {
    if (!draft) return;
    try {
      update(confirmManualResumeBasis(draft));
      setError("");
      setNotice("Current posting recorded as the basis for this manually reviewed resume. Save changes to retain the confirmation.");
    } catch (e) { setError(e instanceof Error ? e.message : "Could not confirm this resume's posting basis."); }
  }
  async function save(next = workspace, scope: "draft" | "workspace" = "draft"): Promise<boolean> {
    if (!next || savingLock.current) return false;
    const nextDraft = next.drafts.find(item => item.id === draftId);
    if (scope === "draft" && !nextDraft) { setError("Choose an application before saving."); return false; }
    savingLock.current=true;
    setSaving(true); setError(""); setSaveError(""); setNotice("");
    try {
      const response = await fetch("/api/career", {method:scope === "draft" ? "PATCH" : "PUT", headers:{"Content-Type":"application/json"}, body:JSON.stringify(scope === "draft" ? {draft:nextDraft, revision} : {workspace:next, revision})});
      const result = await response.json() as {error?:string;revision:number;workspace?:CareerWorkspace;draft?:ApplicationDraft};
      if (!response.ok) throw new Error(result.error || "Save failed. Your edits remain on this page.");
      const savedWorkspace=result.workspace || (result.draft ? {...next,drafts:next.drafts.map(item=>item.id===result.draft?.id?result.draft:item)} : next);
      setWorkspace(savedWorkspace); setRevision(result.revision); setDirty(false); try{localStorage.removeItem(`job-studio-recovery:${draftId}`);}catch{} setNotice(result.draft?.submissionSnapshots?.at(-1)?.workspaceRevision===result.revision?"Saved with an exact submitted-resume fingerprint.":"Saved to your career workspace."); return true;
    } catch (e) { const message=e instanceof Error ? e.message : "Could not save."; setError(message); setSaveError(message); return false; }
    finally { savingLock.current=false; setSaving(false); }
  }
  function select(value: string) {
    if (!workspace) return;
    if ((dirty || feedback.trim() || evidenceTitle.trim() || evidenceBody.trim()) && !window.confirm("Leave these unsaved edits? Save first to keep them.")) return;
    const isDraft = value.startsWith("draft:"); const id = value.slice(value.indexOf(":") + 1);
    const selected = workspace.drafts.find(d => isDraft ? d.id === id : d.leadId === id);
    // Reload rather than reusing unsaved state when changing jobs.
    window.location.assign(`/review?${isDraft ? "draft" : "lead"}=${encodeURIComponent(isDraft ? id : selected?.leadId || id)}`);
  }
  async function create() {
    if (!workspace || !lead) return;
    if(workspace.drafts.length>=100){setError("Application limit reached. Reuse an existing workspace.");return;}
    const d: ApplicationDraft = {id:crypto.randomUUID(),name:`${lead.company} · ${lead.title}`.slice(0,200),company:lead.company,role:lead.title,leadId:lead.id,url:lead.url,status:"Working draft",resume:"",letter:"",notes:lead.notes || "",jobDescription:"",editRequests:[]};
    if (await save({...workspace,drafts:[...workspace.drafts,d]}, "workspace")) setDraftId(d.id);
  }
  async function importPosting() {
    if (!draft || !draft.url || importing) return;
    setImporting(true); setError(""); setNotice("");
    try {
      const response = await fetch("/api/job-posting", {method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({url:draft.url})});
      const result = await response.json() as {error?:string;text:string;posting:NonNullable<ApplicationDraft["jobPosting"]>};
      if (!response.ok) throw new Error(result.error || "Could not retrieve the complete employer posting.");
      update({jobDescription:result.text,jobDescriptionKind:"Full posting",jobPosting:result.posting,checkedOn:new Date().toLocaleDateString("en-CA",{timeZone:"America/Los_Angeles"}),status:"In review"});
      setNotice(`Imported the complete posting (${result.posting.wordCount.toLocaleString()} words). Save changes to retain it. Review the resume again if the posting has changed.`);
    } catch (e) { setError(e instanceof Error ? e.message : "Import failed. Your saved posting is retained."); }
    finally {setImporting(false);}
  }
  async function confirmFullPaste() {
    if (!draft?.jobDescription?.trim()) return;
    if (!/^https:\/\//.test(draft.url)) {setError("Add the employer’s https posting URL in the application workspace before confirming pasted text.");return;}
    const hash=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(draft.jobDescription)))).map(v=>v.toString(16).padStart(2,"0")).join("");
    update({jobDescriptionKind:"Full posting",jobPosting:{title:draft.role,sourceUrl:draft.url,location:"",datePosted:"",payRange:"",payBasis:"",retrievedAt:new Date().toISOString(),method:"Full text pasted and confirmed by owner",wordCount:draft.jobDescription.trim().split(/\s+/).length,hash,status:"full"}});
  }
  async function requestEdit() {
    if (!workspace || !draft || !feedback.trim()) return;
    if((draft.editRequests?.length || 0)>=30){setError("This application has reached its 30-request limit.");return;}
    const next = {...workspace,drafts:workspace.drafts.map(d => d.id === draft.id ? {...d,status:"In review" as const,editRequests:[...(d.editRequests || []),{id:crypto.randomUUID(),text:feedback.trim(),status:"Open" as const,createdAt:new Date().toISOString()}]} : d)};
    if (await save(next)) { setFeedback(""); setNotice("Edit request saved. Tell dot in your chat to revise this job’s draft using your saved requests."); }
  }
  async function saveEvidence() {
    if(!workspace || !draft)return;
    try {
      const next=addTailoringEvidence(workspace,draft.id,{title:evidenceTitle,body:evidenceBody,category:evidenceCategory});
      if(await save(next, "workspace")) {setEvidenceTitle("");setEvidenceBody("");setNotice("Saved to your career wiki and linked to a resume revision request. Ask me to incorporate the new evidence into this draft where it fits the full posting.");}
    } catch(e) {setError(e instanceof Error ? e.message : "Could not save this career detail.");}
  }
  async function copyRequest() {
    if (!draft) return;
    try {
      await navigator.clipboard.writeText(`Update the saved resume for ${draft.company} — ${draft.role} in Job Search Studio. Draft ID: ${draft.id}. Read its FULL saved employer posting, career wiki, and open edit requests. Save new skills, credentials or project details I provide into the wiki with provenance, and use relevant confirmed facts in this resume. Tailor using confirmed evidence; preserve my confirmed titles, dates and credentials, and write natural, specific copy that I can explain in an interview. Provide clean text for Google Docs; do not create PDFs. Save the revised resume back to this draft and mark only completed requests addressed. Leave it In review for my comparison. Do not apply.\n\n${(draft.editRequests || []).filter(r=>r.status === "Open").map(r=>r.text).join("\n\n")}`);
      setNotice("Revision request copied. Paste it into your chat with dot so I can update the saved draft.");
    } catch { setError("Clipboard unavailable. Ask dot in your chat to revise this job using the saved edit requests."); }
  }
  async function copyResume() {
    if(!draft?.resume)return;
    try {await navigator.clipboard.writeText(draft.resume);setNotice("Resume text copied. Paste it into Google Docs, format it, and review it alongside the full posting.");}
    catch {setError("Clipboard unavailable. Open Edit resume to select and copy the text.");}
  }
  function backup() {
    const blob = new Blob([JSON.stringify({workspace, revision, unsavedFeedback:feedback, unsavedEvidence:{title:evidenceTitle,body:evidenceBody,category:evidenceCategory}}, null, 2)], {type:"application/json"});
    const url = URL.createObjectURL(blob); const a = document.createElement("a"); a.href=url; a.download="application-review-backup.json"; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return <><WorkflowNav active="review"/><main className="career-app review-app">
    <header className="review-header"><div><Link href="/">← Job board</Link><span> / </span><a href="/career">Career wiki</a><span> / </span><a href="/applications">Planner</a><span> / </span><a href="/skills">Skills gaps</a><p className="eyebrow">APPLICATION REVIEW</p><h1>Compare. Refine. Make it yours.</h1><p>Read the full posting alongside your resume. Copy the text into Google Docs for your final formatting.</p></div><button className="button dark" disabled={!dirty || saving || importing} onClick={()=>void save()}>{saving ? "Saving…" : dirty ? "Save changes" : workspace ? "Saved workspace" : "Loading…"}</button></header>
    {error && <div className="career-message error" role="alert">{error} {workspace && <button onClick={backup}>Download backup</button>}</div>}
    {notice && <div className="career-message" role="status">{notice}</div>}
    {recovery && <section className="browser-recovery" role="status"><h2>Unsaved text recovered from this browser</h2><p>Captured {new Date(recovery.capturedAt).toLocaleString()} from workspace revision {recovery.baseRevision}. Restoring merges document text and pending notes into this application for review; newer career evidence stays intact.</p><button className="button dark" onClick={restoreRecovery} disabled={saving}>Restore for review</button><button className="button outline" onClick={discardRecovery} disabled={saving}>Discard browser recovery</button></section>}
    {!workspace ? <p>{error ? "Your existing data has not changed." : "Loading your jobs and resumes…"}</p> : <>
    <label className="review-picker">Job or application<select disabled={saving} value={draft ? `draft:${draft.id}` : leadId ? `lead:${leadId}` : ""} onChange={e=>select(e.target.value)}><option value="" disabled>Choose a job</option><optgroup label="Saved applications">{workspace.drafts.map(d=><option key={d.id} value={`draft:${d.id}`}>{d.company || "General"} · {d.role || d.name}</option>)}</optgroup><optgroup label="Other jobs">{leads.filter(l=>!workspace.drafts.some(d=>d.leadId===l.id)).map(l=><option key={l.id} value={`lead:${l.id}`}>{l.company} · {l.title}</option>)}</optgroup></select></label>
    {!draft ? <section className="review-empty"><h2>{lead ? `${lead.company} · ${lead.title}` : "Choose an application to begin"}</h2><p>{lead ? "This job has no resume workspace yet. Create one to add the posting and prepare a tailored draft." : "Your saved applications and job leads are available above."}</p>{lead && <button className="button dark" disabled={saving} onClick={()=>void create()}>Create review workspace</button>}</section> : <>
    <div className="review-job"><div><h2>{draft.role || draft.name}</h2><p>{draft.company}{lead?.location ? ` · ${lead.location}` : ""}</p>{lead?.pay_range && <p>{lead.pay_range}</p>}</div><div><span className="review-status">{draft.status}</span>{/^https?:\/\//i.test(draft.url) && <a href={draft.url} target="_blank" rel="noopener noreferrer">Open employer posting ↗</a>}</div></div>
    <ReviewStates draft={draft}/><DotRequest compact title={draft.resume.trim()?"A second look, before your final say.":"Build this application with dot."} description={dirty?"Save your edits first so dot can read your latest changes. Copying a request does not save them.":"Ask for a revision or an independent review in your existing chat. Your final review stays separate."} request={draftRequest(draft,draft.resume.trim()?"review":"prepare")}/><nav className="review-mobile-nav" aria-label="Mobile application workspace"><button type="button" aria-pressed={mobilePane==="resume"} onClick={()=>chooseMobilePane("resume")}>Resume</button><button type="button" aria-pressed={mobilePane==="posting"} onClick={()=>chooseMobilePane("posting")}>Job posting</button><button type="button" onClick={()=>document.getElementById("review-tools")?.scrollIntoView({block:"start",behavior:"auto"})}>ATS tools ↓</button></nav>
    <fieldset disabled={saving || importing} className="review-fieldset"><SkillOverlapReview enabled={highlightSkills} onToggle={toggleSkillHighlights} comparison={skillComparison} customTerms={customTerms} onCustomTerms={changeCustomTerms} onAddEvidence={addSkillEvidence} onLocate={locateSkill} requirements={draft.requirements || []} editing={editResume || editJD} hasDocuments={Boolean(draft.resume.trim() && draft.jobDescription?.trim())}/><div id="review-documents" className={`review-columns mobile-pane-${mobilePane}`}>
      <section className="review-panel review-posting-panel"><header><div><span className="eyebrow">01 · THE OPPORTUNITY</span><h2>Job description</h2></div><button className="button outline" onClick={()=>setEditJD(!editJD)}>{editJD ? "Read posting" : "Edit posting"}</button></header><div className="review-meta">{draft.jobDescriptionKind || "Saved summary / unverified"}{draft.jobPosting ? ` · ${draft.jobPosting.wordCount.toLocaleString()} words · Retrieved ${new Date(draft.jobPosting.retrievedAt).toLocaleDateString()}` : " · Full text needed"}</div><div className="posting-import"><button className="button outline" disabled={!draft.url || importing} onClick={()=>void importPosting()}>{importing ? "Reading employer posting…" : "Pull full employer posting"}</button>{draft.jobPosting && <details><summary>Posting source &amp; details</summary><p>{draft.jobPosting.title} · {draft.jobPosting.location}</p><p>Posted: {draft.jobPosting.datePosted || "Not supplied by employer"}</p><p>Pay: {draft.jobPosting.payRange || "Not posted"}{draft.jobPosting.payBasis ? ` · ${draft.jobPosting.payBasis}` : ""}</p><a href={draft.jobPosting.sourceUrl} target="_blank" rel="noopener noreferrer">Captured source ↗</a><p>{draft.jobPosting.method}</p></details>}</div><div className="review-scroll" tabIndex={0} role="region" aria-label="Complete job posting">{editJD ? <div className="review-editor"><p>Paste every section of the employer posting, including requirements, preferred qualifications and logistics.</p><label>Job description<textarea maxLength={60000} value={draft.jobDescription || ""} onChange={e=>update({jobDescription:e.target.value,jobDescriptionKind:"Saved summary / unverified",jobPosting:undefined,status:"In review"})} placeholder="Paste the employer’s full job description here."/></label><button className="button outline" disabled={!draft.jobDescription?.trim()} onClick={()=>void confirmFullPaste()}>Confirm this is the full pasted posting</button></div> : draft.jobDescription ? <div className="review-posting"><SkillHighlights text={draft.jobDescription} ranges={postingHighlights}/></div> : <div className="review-empty"><p>No job description has been saved yet.</p><button className="button outline" onClick={()=>setEditJD(true)}>Paste job description</button></div>}</div></section>
      <section className="review-panel review-resume-panel">
        <header><div><span className="eyebrow">02 · YOUR EXPERIENCE</span><h2>Resume</h2></div><div className="review-resume-tools">{draft.resume && <button className="button outline" onClick={()=>void copyResume()}>Copy for Google Docs</button>}<button className="button outline" onClick={()=>setEditResume(!editResume)}>{editResume ? "Preview resume" : "Edit resume"}</button></div></header>
        <div className="review-meta">{dirty ? "Unsaved changes" : `Saved workspace revision ${revision}`} · {draft.resumeUpdatedAt ? `Resume updated ${new Date(draft.resumeUpdatedAt).toLocaleDateString()}` : draft.resume ? "Draft for your review" : "No draft yet"}</div>
        {draft.url && resumeBasisStatus !== "current" && <div className="posting-basis-note">
          <span>{resumeBasisStatus === "missing-posting" ? "Import and confirm the full posting before recording this resume's basis." : resumeBasisStatus === "stale" ? "This resume was reviewed against a different posting version. Review it against the current posting before confirming again." : "This resume has not been confirmed as reviewed against the current posting."}</span>
          {draft.resume.trim() && resumeBasisStatus !== "missing-posting" && <button type="button" className="button outline" onClick={confirmResumeBasis}>Confirm I reviewed this resume against the current posting</button>}
          <small>This records the posting version only. It does not claim an AI or model review.</small>
        </div>}
        <div className="review-scroll review-paper" tabIndex={0} role="region" aria-label="Resume reading pane">{editResume ? <div className="review-editor"><label>Resume text<textarea maxLength={20000} value={draft.resume} onChange={e=>update({resume:e.target.value,status:"In review"})} placeholder="Add the tailored resume for this role."/></label></div> : draft.resume ? <CareerDocumentPreview candidateName={workspace.profile.name} text={draft.resume} skillComparison={highlightSkills ? skillComparison : []}/> : <div className="review-empty"><p>No tailored resume has been saved for this role. Ask me to prepare it from the job description and your career wiki.</p><button className="button outline" onClick={()=>setEditResume(true)}>Add resume text</button></div>}</div>
      </section>
    </div>
    <div id="review-tools" className="review-tools-anchor"/>
    <ReviewProvenance draft={draft}/>
    <AtsOptimizer key={`ats:${draft.id}`} draft={draft} workspace={workspace} comparison={skillComparison} onResume={resume=>update({resume,status:"In review"})} onEvidence={addSkillEvidence} onRequest={prepareRevisionRequest} onUpdate={update}/>
    <ResumeCoach key={draft.id} draft={draft} entries={workspace.entries} comparison={skillComparison} onResume={resume=>update({resume,status:"In review"})} onEvidence={addSkillEvidence} onRequest={prepareRevisionRequest}/>
    <ApplicationKit key={`kit:${draft.id}`} draft={draft} entries={workspace.entries} onUpdate={update} onRequest={prepareRevisionRequest}/>
    <DocumentHistory key={`history:${draft.id}`} draft={draft} entries={workspace.entries} onUpdate={update}/>
    <ApplicationPlan draft={draft} onUpdate={update}/>
    {Boolean(draft.requirements?.length) && <details className="review-fit"><summary>Full posting fit review · {draft.requirements?.length} requirements</summary><p>Supported and partial matches reference the career wiki. Gaps identify skills or logistics that need your review.</p><div className="review-fit-list">{draft.requirements?.map(r=><article key={r.id}><div><strong>{r.importance}</strong><span className={`match-label match-${r.match.toLowerCase()}`}>{r.match}</span></div><h3>{r.text}</h3><p>{r.note}</p><small>{r.evidenceIds.map(id=>workspace.entries.find(e=>e.id===id)?.title).filter(Boolean).join(" · ")}</small></article>)}</div></details>}
    <section className="review-career-additions" ref={evidenceSection}><span className="eyebrow">GROW YOUR CAREER WIKI</span><h2>Add a skill, project or experience.</h2><p>Record details from your own work as you tailor this application. They become reusable career evidence and a linked request to update this resume.</p><div className="career-form-pair"><label>Type<select value={evidenceCategory} onChange={e=>setEvidenceCategory(e.target.value as typeof evidenceCategory)}><option value="Skills">Skill or certification</option><option value="Project portfolio">Project highlight</option><option value="Experience">Work experience</option></select></label><label>Title<input ref={evidenceTitleInput} maxLength={180} value={evidenceTitle} onChange={e=>setEvidenceTitle(e.target.value)} placeholder="For example: Q-SYS Lua control scripting"/></label></div><label>What did you personally do?<textarea maxLength={3000} rows={5} value={evidenceBody} onChange={e=>setEvidenceBody(e.target.value)} placeholder="Describe the skill, employer or project, your role, and any confirmed scale or outcome. For a certification, include its exact name."/></label><button className="button dark" disabled={!evidenceTitle.trim() || !evidenceBody.trim()} onClick={()=>void saveEvidence()}>Save to wiki &amp; request resume update</button><p className="career-help">Saving retains your words as user-confirmed evidence. The resume changes after you ask me to revise it using the saved request.</p></section>
    <section className="review-feedback"><div><span className="eyebrow">03 · YOUR EDITS</span><h2>What should change?</h2><p>Save your requests here, then ask dot in your existing chat to revise this job’s resume. Requests remain open until addressed; saving a request does not rewrite the resume automatically.</p><label htmlFor="review-feedback">Requested edits</label><textarea id="review-feedback" maxLength={4000} rows={4} value={feedback} onChange={e=>setFeedback(e.target.value)} placeholder="For example: Prioritize my most relevant project, keep the scope accurate, and shorten the summary."/><div className="review-actions"><button className="button dark" disabled={!feedback.trim() || (draft.editRequests || []).length>=30} onClick={()=>void requestEdit()}>Save edit request</button><button className="button outline" disabled={!(draft.editRequests || []).some(r=>r.status==="Open")} onClick={()=>void copyRequest()}>Copy revision request</button></div>{(draft.editRequests || []).length>=30 && <p>Request limit reached. Continue the review with your existing requests in your chat with dot.</p>}</div><div className="review-requests"><h3>Revision requests <span>{(draft.editRequests || []).filter(r=>r.status==="Open").length} open</span></h3>{!(draft.editRequests || []).length && <p>No requests yet. Your notes will stay attached to this application.</p>}{[...(draft.editRequests || [])].reverse().map(r=><article key={r.id}><div><strong>{r.status === "Open" ? "Awaiting revision" : "Addressed"}</strong><time>{new Date(r.createdAt).toLocaleDateString()}</time></div><p>{r.text}</p><button className="text-button" onClick={()=>update({editRequests:draft.editRequests?.map(x=>x.id===r.id ? {...x,status:x.status==="Open" ? "Addressed" : "Open"} : x)})}>{r.status === "Open" ? "Mark addressed after reviewing changes" : "Reopen request"}</button></article>)}</div></section></fieldset>
    <footer className="review-footer"><span>{saveError ? `Save failed: ${saveError}` : "Review changes here, format the copied text in Google Docs, then submit the application yourself."}</span><button className="button dark" disabled={!dirty || saving || importing} onClick={()=>void save()}>{saving ? "Saving…" : "Save changes"}</button></footer>
    <div className="review-mobile-savebar"><span role={saveError ? "alert" : "status"}>{saveError ? `Save failed: ${saveError}` : saving ? "Saving…" : dirty ? "Unsaved changes" : "Saved workspace"}</span><button type="button" className="button dark" disabled={!dirty || saving || importing} onClick={()=>void save()}>{saving ? "Saving…" : "Save changes"}</button></div>
    </> }</>}
  </main></>;
}
