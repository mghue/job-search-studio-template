"use client";
import Link from "next/link";
import {WorkflowNav} from "../../components/studio-workflow";
import { useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import { ArrowLeft, ArrowUpRight, BookOpen, Check, Plus, RefreshCw, Search, Target } from "lucide-react";
import type { ApplicationDraft, CareerWorkspace } from "../../lib/career";
import type { Lead } from "../../lib/job-data";
import { applySkillToResumes, buildSkillGaps, saveGapEvidence, skillResumePreview } from "../../lib/skill-gaps";
import { customSkillTerms, skillTerms } from "../../lib/skill-overlap";
import { patchApplication, todayPacific } from "../../lib/career-workflow";

type Filter = "Missing from wiki" | "Missing from resumes" | "Documented" | "All skills";
async function json<T>(response: Response): Promise<T> { const data = await response.json() as T & {error?:string}; if (!response.ok) throw new Error(data.error || "Request failed. Try again."); return data as T; }

export default function SkillsPage() {
  const [workspace, setWorkspace] = useState<CareerWorkspace | null>(null);
  const [analysisWorkspace, setAnalysisWorkspace] = useState<CareerWorkspace | null>(null);
  const [revision, setRevision] = useState(0);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [filter, setFilter] = useState<Filter>("Missing from wiki");
  const [query, setQuery] = useState("");
  const [company, setCompany] = useState("");
  const [includeClosed, setIncludeClosed] = useState(false);
  const [activeId, setActiveId] = useState("");
  const [body, setBody] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [evidenceId, setEvidenceId] = useState("");
  const [selectedDrafts, setSelectedDrafts] = useState<string[]>([]);
  const [term, setTerm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [importErrors, setImportErrors] = useState<Record<string,string>>({});
  const lock = useRef(false);
  const panel = useRef<HTMLElement>(null);
  const unsaved = Boolean(body.trim());
  const rows = useMemo(() => analysisWorkspace ? buildSkillGaps(analysisWorkspace, leads, includeClosed) : [], [analysisWorkspace, leads, includeClosed]);
  const active = rows.find(r => r.term.id === activeId);
  const evidence = active?.evidence.find(e => e.id === evidenceId) || active?.evidence[0];
  const visible = rows.filter(r => (filter === "All skills" || r.status === filter) && (!company || r.occurrences.some(o => o.company === company)) && `${r.term.label} ${r.occurrences.map(o=>o.company).join(" ")}`.toLowerCase().includes(query.toLowerCase()));
  const considered = leads.filter(l => includeClosed || l.stage !== "Closed");
  const missingPostings = considered.filter(l => !workspace?.drafts.some(d => d.leadId === l.id && d.jobDescriptionKind === "Full posting" && d.jobDescription?.trim()));
  const previews = useMemo(() => !workspace || !active || !evidence ? [] : active.occurrences.filter(o => !o.inResume).map(o => {
    const draft = workspace.drafts.find(d => d.id === o.draftId)!;
    try { return { draft, ...skillResumePreview(draft, active.term, evidence), error: "" }; }
    catch (e) { return { draft, resume: "", addition: "", error: e instanceof Error ? e.message : "Review this application first." }; }
  }), [workspace, active, evidence]);

  async function load() {
    if (lock.current) return;
    if (unsaved && !window.confirm("Discard your unsaved explanation and reload?")) return;
    lock.current = true; setBusy(true); setError("");
    try {
      const [career, board] = await Promise.all([fetch("/api/career", {cache:"no-store"}).then(r=>json<{workspace:CareerWorkspace;revision:number}>(r)), fetch("/api/leads", {cache:"no-store"}).then(r=>json<{leads:Lead[]}>(r))]);
      setWorkspace(career.workspace); setAnalysisWorkspace(career.workspace); setRevision(career.revision); setLeads(board.leads); setBody(""); setConfirmed(false); setSelectedDrafts([]);
    } catch(e) { setError(e instanceof Error ? e.message : "Could not load your skills."); }
    finally { lock.current=false; setBusy(false); }
  }
  const loadInitially=useEffectEvent(()=>{void load();});
  useEffect(()=>{const frame=requestAnimationFrame(()=>loadInitially());return()=>cancelAnimationFrame(frame);},[]);
  useEffect(()=>{if(!unsaved && !busy)return;const guard=(e:BeforeUnloadEvent)=>{e.preventDefault();e.returnValue="";};window.addEventListener("beforeunload",guard);return()=>window.removeEventListener("beforeunload",guard);},[unsaved,busy]);
  async function persist(next: CareerWorkspace, baseRevision=revision, refreshAnalysis=true) {
    const saved = await json<{revision:number}>(await fetch("/api/career", {method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify({workspace:next,revision:baseRevision})}));
    setWorkspace(next); if(refreshAnalysis)setAnalysisWorkspace(next); setRevision(saved.revision); return saved.revision;
  }
  async function action(run:()=>Promise<void>) {
    if(lock.current)return;
    lock.current=true;setBusy(true);setError("");setNotice("");
    try {await run();}catch(e){setError(e instanceof Error?e.message:"Could not save. Your explanation remains here.");}
    finally{lock.current=false;setBusy(false);}
  }
  function select(id:string) {
    if(unsaved && !window.confirm("Discard your unsaved explanation and select another skill?"))return;
    setActiveId(id);setBody("");setConfirmed(false);setEvidenceId("");setSelectedDrafts([]);
    requestAnimationFrame(()=>{if(window.matchMedia("(max-width:900px)").matches)panel.current?.scrollIntoView({block:"start",behavior:"auto"});});
  }
  async function saveEvidence() {
    if(!workspace || !active)return;
    await action(async()=>{
      const next=saveGapEvidence(workspace,active,body,confirmed);
      await persist(next,revision,false);setBody("");setConfirmed(false);
      setNotice("Saved to your career wiki. Keep adding skills; ask ChatGPT to recalculate when you’re ready.");
    });
  }
  async function apply() {
    if(!workspace || !active || !evidence)return;
    await action(async()=>{await persist(applySkillToResumes(workspace,active,evidence.id,selectedDrafts));setSelectedDrafts([]);setNotice("Selected resumes updated with the previewed wording and marked In review. Open Application Review to check the full document and recalculated ATS match.");});
  }
  async function addTerm() {
    if(!workspace)return;
    await action(async()=>{
      const value=term.trim();
      if(!customSkillTerms([value]).length || skillTerms.some(t=>t.label.toLowerCase()===value.toLowerCase()))throw new Error("Enter a new skill or software name (2–60 characters). Known terms are already scanned.");
      if((workspace.gapTerms || []).some(t=>t.toLowerCase()===value.toLowerCase()))throw new Error("That term is already tracked.");
      if((workspace.gapTerms?.length || 0)>=100)throw new Error("The 100 custom-term limit has been reached.");
      await persist({...workspace,gapTerms:[...(workspace.gapTerms || []),value]});setTerm("");setQuery(value);setFilter("All skills");setNotice("Term saved. It appears below when found in a saved job description; tracking a term does not claim it as your skill.");
    });
  }
  async function importPostings(ids:string[]) {
    if(!workspace)return;
    await action(async()=>{
      let current=workspace, rev=revision, count=0;
      const errors={...importErrors};
      for(const [index,id] of ids.entries()) {
        const lead=leads.find(l=>l.id===id)!;
        setNotice(`Importing ${index+1} of ${ids.length}: ${lead.company} · ${lead.title}`);
        let imported:{text:string;posting:NonNullable<ApplicationDraft["jobPosting"]>};
        try { imported=await json(await fetch("/api/job-posting",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({url:lead.url})})); }
        catch(e){errors[id]=e instanceof Error?e.message:"Import failed. Paste the full posting in Application Review.";continue;}
        const existing=current.drafts.find(d=>d.leadId===lead.id && d.jobDescriptionKind!=="Full posting") || current.drafts.find(d=>d.leadId===lead.id);
        if(existing?.status === "Submitted"){errors[id]="Submitted applications are preserved. Create a separate working draft to import a new posting.";continue;}
        if(!existing && current.drafts.length>=100){errors[id]="Application limit reached. Reuse an existing workspace.";continue;}
        const draft:ApplicationDraft=existing || {id:crypto.randomUUID(),name:`${lead.company} · ${lead.title}`.slice(0,200),company:lead.company,role:lead.title,leadId:lead.id,url:lead.url,status:"Working draft",resume:"",letter:"",notes:lead.notes};
        const updated=patchApplication(draft,{jobDescription:imported.text,jobPosting:imported.posting,jobDescriptionKind:"Full posting",checkedOn:todayPacific()});
        const next={...current,drafts:existing?current.drafts.map(d=>d.id===draft.id?updated:d):[...current.drafts,updated]};
        // Save each import against the latest revision; stop on conflict rather than overwrite another tab.
        setImportErrors({...errors});
        rev=await persist(next,rev);current=next;delete errors[id];count++;
      }
      setImportErrors(errors);setNotice(`${count} full postings imported and analyzed. ${ids.length-count} could not be imported; use the source links to paste full text in Application Review.`);
    });
  }
  function guardNavigation(e:React.MouseEvent<HTMLAnchorElement>){if((unsaved || busy) && !window.confirm("Leave this page? Save your explanation first; an import may still be running."))e.preventDefault();}
  const companies=[...new Set(rows.flatMap(r=>r.occurrences.map(o=>o.company)))].sort();

  return <><WorkflowNav active="evidence"/><main className="career-app gaps-app">
    <header className="gaps-header"><nav aria-label="Workspace"><Link href="/" onClick={guardNavigation}><ArrowLeft size={16}/> Job board</Link><a href="/career" onClick={guardNavigation}><BookOpen size={16}/> Career wiki</a><a href="/review" onClick={guardNavigation}>Application review <ArrowUpRight size={16}/></a></nav><button className="button outline" disabled={busy} onClick={()=>void load()}><RefreshCw size={15}/> Refresh</button></header>
    <div className="gaps-title"><span className="eyebrow">YOUR EXPERIENCE, CONNECTED</span><h1>Close the skills gaps.</h1><p>See what your target jobs mention, capture experience you already have, and bring the right details into each resume.</p></div>
    {error && <div className="career-message error" role="alert">{error}</div>}
    {notice && <div className="career-message" role="status">{notice}</div>}
    {!workspace?<div className="career-empty"><h2>{error?"Your saved data is unchanged.":"Comparing your career wiki with your leads…"}</h2>{error && <button className="button outline" onClick={()=>void load()}>Retry</button>}</div>:<>
    <div className="gaps-stats"><div><strong>{considered.length-missingPostings.length}<small> / {considered.length}</small></strong><span>leads with full postings</span></div><div><strong>{rows.filter(r=>r.status==="Missing from wiki").length}</strong><span>skills to clarify</span></div><div><strong>{rows.filter(r=>r.status==="Missing from resumes").length}</strong><span>documented skills to include</span></div><div><strong>{rows.filter(r=>r.status==="Documented").length}</strong><span>documented &amp; in resumes</span></div></div>
    <details className="gaps-coverage"><summary>Posting coverage <span>{missingPostings.length?`${missingPostings.length} leads need a full description`:"Full descriptions captured for all listed leads"}</span></summary><p>Analysis uses saved job descriptions, including clearly labeled summaries. Import full postings for better coverage. Employer access restrictions may require pasting text in Application Review.</p><button className="button outline" disabled={busy || !missingPostings.length} onClick={()=>void importPostings(missingPostings.slice(0,10).map(l=>l.id))}>Import {Math.min(10,missingPostings.length)} missing postings</button><div className="gaps-coverage-list">{missingPostings.map(l=><div key={l.id}><div><strong>{l.company} · {l.title}</strong><small>{importErrors[l.id] || (workspace.drafts.some(d=>d.leadId===l.id && d.jobDescription?.trim())?"Saved summary only":"No saved job description")}</small></div><button className="button outline" disabled={busy} onClick={()=>void importPostings([l.id])}>Import</button><a href={`/review?lead=${encodeURIComponent(l.id)}`} onClick={guardNavigation}>Open review ↗</a></div>)}</div></details>
    {workspace.entries.some(e=>e.pendingRecalculation) && <div className="career-message" role="status">{workspace.entries.filter(e=>e.pendingRecalculation).length} skill entries saved for your next recalculation. Ask ChatGPT when you’re ready to update matches and resumes.</div>}
    <p className="gaps-note">“Missing” reflects the last calculation against your confirmed wiki evidence. It may be experience you haven’t documented yet. Only career experience, projects, skills and achievements count as evidence. Historical lists, questions and venue specifications are excluded. AI-assisted code work does not establish language fluency; keyword overlap does not satisfy a full requirement.</p>
    <div className="gaps-tabs" role="group" aria-label="Skill status">{(["Missing from wiki","Missing from resumes","Documented","All skills"] as Filter[]).map(f=><button key={f} aria-pressed={filter===f} onClick={()=>setFilter(f)}>{f}<span>{f==="All skills"?rows.length:rows.filter(r=>r.status===f).length}</span></button>)}</div>
    <div className="gaps-filters"><label className="career-search"><Search size={17}/><input aria-label="Search skills or employers" placeholder="Search a skill, software, or employer" value={query} onChange={e=>setQuery(e.target.value)}/></label><select aria-label="Filter skills by employer" value={company} onChange={e=>setCompany(e.target.value)}><option value="">All employers</option>{companies.map(c=><option key={c}>{c}</option>)}</select><label className="gaps-check"><input type="checkbox" checked={includeClosed} onChange={e=>setIncludeClosed(e.target.checked)}/> Include closed leads</label></div>
    <div className="gaps-layout"><section className="gaps-list" aria-label="Skills to review"><div className="gaps-list-heading"><span>{visible.length} skills</span><span>Most requested first</span></div>{visible.map(row=><button className={`gap-row ${activeId===row.term.id?"selected":""}`} key={row.term.id} onClick={()=>select(row.term.id)} aria-pressed={activeId===row.term.id} disabled={busy}><span className="gap-symbol">{row.evidence.length?<Check size={19}/>:<Plus size={19}/>}</span><span className="gap-row-text"><strong>{row.term.label}</strong>{workspace.entries.some(e=>e.pendingRecalculation && e.tags.includes(row.term.label)) && <small>✓ Saved to wiki · awaiting recalculation</small>}<small>{[...new Set(row.occurrences.map(o=>o.company))].slice(0,3).join(" · ")}{new Set(row.occurrences.map(o=>o.company)).size>3?" + more":""}</small></span><span className="gap-frequency"><strong>{new Set(row.occurrences.map(o=>o.leadId || o.draftId)).size}</strong><small>jobs</small></span><ArrowUpRight size={16}/></button>)}{!visible.length && <div className="career-empty"><Target size={28}/><h2>No skills in this view</h2><p>Try another filter, import missing descriptions, or track a custom term below.</p></div>}</section>
    <aside className="gap-detail" ref={panel} aria-label="Selected skill">{!active?<div className="gap-intro"><Target size={32}/><h2>One skill. Every relevant job.</h2><p>Select a skill to see where it appears and add a short explanation of your experience.</p><ol><li>Check the employer’s wording.</li><li>Save what you personally know or have done.</li><li>Ask ChatGPT to recalculate when you’re ready.</li></ol></div>:<><span className="eyebrow">{active.status.toUpperCase()}</span><h2>{active.term.label}</h2><details className="gap-context" open><summary>Where employers mention it · {active.occurrences.length}</summary>{active.occurrences.map(o=><article key={o.draftId}><strong>{o.company} · {o.role}</strong><div className="gap-badges"><span>{o.importance}</span><span>{o.full?"Full posting":"Summary · verify"}</span><span>{o.inResume?"In resume":"Not in resume"}</span></div><blockquote>{o.context}</blockquote><a href={`/review?draft=${encodeURIComponent(o.draftId)}`} onClick={guardNavigation}>Review this application ↗</a></article>)}</details>
    {active.evidence.length>0 && <details className="gap-evidence"><summary>Already in your career wiki · {active.evidence.length}</summary>{active.evidence.map(e=><article key={e.id}><strong>{e.title}</strong><p>{e.body}</p><small>{e.status}</small></article>)}</details>}
    <form className="gap-evidence-form" onSubmit={e=>{e.preventDefault();void saveEvidence();}}><h3>{active.evidence.length?"Add a more specific example":"I have this experience"}</h3><label htmlFor="gap-explanation">What have you used it for?<textarea id="gap-explanation" value={body} onChange={e=>setBody(e.target.value)} rows={4} minLength={10} maxLength={2000} required disabled={busy} placeholder="Where you used it, what you did, and your level of experience. A few clear sentences are enough."/></label><label className="gaps-check"><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)} required disabled={busy}/> This accurately describes my own experience.</label><button className="button dark" disabled={busy || !confirmed || body.trim().length<10}><Plus size={16}/> Save to wiki</button></form>
    {active.evidence.length>0 && <section className="gap-resumes"><h3>Update relevant resumes</h3><p>Preview the exact wording to add to each Skills section. New skill entries will be included after you ask ChatGPT to recalculate.</p><label>Career evidence<select value={evidence?.id || ""} onChange={e=>{setEvidenceId(e.target.value);setSelectedDrafts([]);}} disabled={busy}>{active.evidence.map(e=><option key={e.id} value={e.id}>{e.title} · {e.status}</option>)}</select></label>{previews.find(p=>!p.error) && <div className="gap-preview"><span className="eyebrow">WORDING TO ADD</span><p>{previews.find(p=>!p.error)?.addition}</p></div>}{previews.map(p=><div key={p.draft.id} className="gap-resume-target"><label className="gaps-check"><input type="checkbox" disabled={busy || Boolean(p.error)} checked={selectedDrafts.includes(p.draft.id)} onChange={e=>setSelectedDrafts(ids=>e.target.checked?[...ids,p.draft.id]:ids.filter(id=>id!==p.draft.id))}/><span>{p.draft.company} · {p.draft.role}</span></label>{p.error?<small>{p.error} <a href={`/review?draft=${encodeURIComponent(p.draft.id)}`} onClick={guardNavigation}>Open review ↗</a></small>:<details><summary>Preview updated resume</summary><pre>{p.resume}</pre></details>}</div>)}{!previews.length?<p>All matching resumes already mention this skill.</p>:<button className="button dark" disabled={busy || !selectedDrafts.length} onClick={()=>void apply()}>Update {selectedDrafts.length} selected {selectedDrafts.length===1?"resume":"resumes"}</button>}</section>}
    </>}</aside></div>
    <details className="gaps-custom"><summary>Missing a software name or skill from this list?</summary><p>Track any additional phrase across your saved descriptions. Technical vocabulary is not exhaustive; review full requirements in each application too.</p><form onSubmit={e=>{e.preventDefault();void addTerm();}}><label>Skill or software<input value={term} onChange={e=>setTerm(e.target.value)} minLength={2} maxLength={60} placeholder="For example: ServiceNow" required disabled={busy}/></label><button className="button outline" disabled={busy}>Track term</button></form><div className="career-tags">{workspace.gapTerms?.map(t=><span key={t}>{t}</span>)}</div></details>
    <details className="gaps-custom"><summary>Review broader requirements</summary><p>Experience levels, education, clearances, and complex requirements need your judgment beyond a skill-name match.</p>{workspace.drafts.filter(d=>(includeClosed || !leads.some(l=>l.id===d.leadId && l.stage==="Closed")) && d.requirements?.some(r=>r.match!=="Supported")).map(d=><article key={d.id}><a href={`/review?draft=${encodeURIComponent(d.id)}`} onClick={guardNavigation}><strong>{d.company} · {d.role} ↗</strong></a><ul>{d.requirements?.filter(r=>r.match!=="Supported").map(r=><li key={r.id}>{r.text} <small>({r.importance} · {r.match})</small></li>)}</ul></article>)}</details>
    <footer className="gaps-footer">Saved workspace revision {revision}. Skill submissions save to the wiki only. Recalculation waits for your instruction.</footer>
    </>}
  </main></>;
}
